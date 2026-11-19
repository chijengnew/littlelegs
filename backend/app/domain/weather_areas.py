"""沿途天氣分區：起點、終點與景點依直線距離分成最多 6 區，每區查一次 Google 每日預報。

- 依呼叫端給的順序放入地點（起點、終點在前，兩者相距 10 km 以上時一定各有自己的一區）；
  與最近一區的第一個地點相距 10 km 內就併入，否則開新區。
- split_districts=True（行程與已選景點）時，不同「縣市＋鄉鎮市區」的地點即使相距 10 km 內也各自成區。
- 已滿 max_areas 區時，其餘地點併入最近的一區，不再多查；這些地點記在 far，不算進區名，畫面也不拿該區天氣當作它的天氣。
- 區名：含起點或終點的區用起終點本身的「縣市＋鄉鎮市區」；其他區取最常見的「縣市＋鄉鎮市區」，
  都沒有才用縣市；認不出時為 None。
"""

from __future__ import annotations

import re
from collections import Counter
from dataclasses import dataclass, field

from app.geo import haversine_m

AREA_RADIUS_M = 10_000
MAX_AREAS = 6

_DISTRICT = re.compile(r"^(\S{2,3}?[市縣])(\S{1,4}?[區鄉鎮市])")


def district_of(address: str | None, city: str | None = None) -> str | None:
    """從地址取出「縣市＋鄉鎮市區」；開頭的郵遞區號與「臺灣」會先去掉，認不出時改用城市欄位。"""
    return full_district(address) or city or None


def full_district(address: str | None) -> str | None:
    """只回傳地址裡完整的「縣市＋鄉鎮市區」；只有縣市或認不出時為 None。"""
    rest = re.sub(r"^\d{3,6}\s*", "", (address or "").strip())
    rest = re.sub(r"^(台灣|臺灣)", "", rest)
    m = _DISTRICT.match(rest)
    return m.group(1) + m.group(2) if m else None


@dataclass
class AreaPoint:
    key: str
    lat: float
    lon: float
    district: str | None = None
    city: str | None = None
    anchor: bool = False


@dataclass
class Area:
    lat: float
    lon: float
    district: str | None = None
    keys: list[str] = field(default_factory=list)
    districts: list[str] = field(default_factory=list)
    cities: list[str] = field(default_factory=list)
    anchors: list[str] = field(default_factory=list)
    far: list[str] = field(default_factory=list)

    @property
    def label(self) -> str | None:
        if self.anchors:
            return self.anchors[0]
        if self.districts:
            return Counter(self.districts).most_common(1)[0][0]
        if self.cities:
            return Counter(self.cities).most_common(1)[0][0]
        return None


def _fits(a: Area, p: AreaPoint, radius_m: float, split_districts: bool) -> bool:
    same = not split_districts or p.district is None or a.district in (None, p.district)
    return same and haversine_m(a.lat, a.lon, p.lat, p.lon) <= radius_m


def group_points(
    points: list[AreaPoint],
    radius_m: float = AREA_RADIUS_M,
    max_areas: int = MAX_AREAS,
    split_districts: bool = False,
) -> list[Area]:
    areas: list[Area] = []
    for p in points:
        by_distance = sorted(areas, key=lambda a: haversine_m(a.lat, a.lon, p.lat, p.lon))
        near = next((a for a in by_distance if _fits(a, p, radius_m, split_districts)), None)
        if near is None and len(areas) < max_areas:
            near = Area(p.lat, p.lon, p.district)
            areas.append(near)
        elif near is None:
            near = min(areas, key=lambda a: haversine_m(a.lat, a.lon, p.lat, p.lon))
            near.far.append(p.key)
            near.keys.append(p.key)
            continue
        near.keys.append(p.key)
        if p.anchor and p.district:
            near.anchors.append(p.district)
        elif p.district:
            near.districts.append(p.district)
        elif p.city:
            near.cities.append(p.city)
    return areas
