"""候選搜尋、排序、可行性檢查，以及候選頁「加入其他景點」的搜尋與已選景點天氣（訪客與會員皆可）。

含孩子資料與精確位置的查詢一律 POST body，不放 URL。皆驗 App Check；候選、排序與檢查受付費查詢類入站限流，
景點名稱搜尋（不呼叫 Google）與起訖點選取共用限流，已選景點天氣另有每 IP 每分鐘限流。
完成檢查但行程為 infeasible／unverified 屬業務結果，以 200 回傳。
"""

from __future__ import annotations

from fastapi import APIRouter, Depends

from app.api.deps import app_check, get_state, limit, optional_user
from app.api.v1.models import CandidateResponse, PlanResponse, SpotSearchResponse, SpotWeatherResponse
from app.domain.schemas import CandidateSearchIn, PlanIn, SpotSearchIn, SpotWeatherIn
from app.services import planning
from app.services.users import CurrentUser
from app.state import AppState

router = APIRouter(prefix="/trips", tags=["trips"])
PAID = [Depends(app_check), Depends(limit("paid"))]
SELECT = [Depends(app_check), Depends(limit("endpoint_select"))]
SPOT_WEATHER = [Depends(app_check), Depends(limit("spot_weather"))]


@router.post(
    "/candidates",
    response_model=CandidateResponse,
    dependencies=PAID,
    summary="候選搜尋（起點到終點直線兩側 50 km 內、最多 50 筆，另列終點附近旅宿）",
)
async def candidates(
    body: CandidateSearchIn, user: CurrentUser | None = Depends(optional_user), st: AppState = Depends(get_state)
) -> dict:
    return await planning.candidate_search(st, user, body.query_id, body.conditions)


@router.post("/sort", response_model=PlanResponse, dependencies=PAID, summary="自動排序（枚舉至多 120 種排列）")
async def sort(
    body: PlanIn, user: CurrentUser | None = Depends(optional_user), st: AppState = Depends(get_state)
) -> dict:
    return await planning.plan(st, user, body.query_id, body.conditions, body.stops, "auto", body.expected_revision)


@router.post(
    "/check", response_model=PlanResponse, dependencies=PAID, summary="依使用者順序與停留時間檢查可行性（不重新排序）"
)
async def check(
    body: PlanIn, user: CurrentUser | None = Depends(optional_user), st: AppState = Depends(get_state)
) -> dict:
    return await planning.plan(st, user, body.query_id, body.conditions, body.stops, "manual", body.expected_revision)


@router.post(
    "/spots/search",
    response_model=SpotSearchResponse,
    dependencies=SELECT,
    summary="以名稱搜尋可加入行程的景點（與候選同一批、不限距離，最多 8 筆，不呼叫 Google）",
)
async def spot_search(
    body: SpotSearchIn, user: CurrentUser | None = Depends(optional_user), st: AppState = Depends(get_state)
) -> dict:
    return await planning.spot_search(st, user, body.q, body.children_ages)


@router.post(
    "/spots/weather",
    response_model=SpotWeatherResponse,
    dependencies=SPOT_WEATHER,
    summary="已選景點所在區的天氣（候選搜尋時沒有涵蓋到的景點，每區一次 Google 每日預報）",
)
async def spot_weather(body: SpotWeatherIn, st: AppState = Depends(get_state)) -> dict:
    return await planning.spot_weather(st, body.conditions, body.place_ids)
