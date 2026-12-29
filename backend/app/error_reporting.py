"""Sentry 錯誤追蹤：設定 SENTRY_DSN 時才啟用。

- 只收錯誤，不啟用效能追蹤、剖析、日誌與 breadcrumbs。
- 送出前移除請求內容、標頭、網址參數、使用者資料與區域變數；文字中的 Token、Email、
  網址參數與精確座標另行遮蔽。
"""

from __future__ import annotations

import os
import re
from typing import Any

from app.config import Settings

SERVER_NAME = "littlelegs-api"

_MASKS = (
    (re.compile(r"\beyJ[\w-]+\.[\w-]+\.[\w-]*"), "[token]"),
    (re.compile(r"(?i)\bbearer\s+\S+"), "[token]"),
    (re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+"), "[email]"),
    (re.compile(r"\?[^\s\"'<>)]+"), "?[query]"),
    (re.compile(r"-?\b\d{1,3}\.\d{4,}\b"), "[number]"),
)


def mask_text(text: str) -> str:
    for pattern, label in _MASKS:
        text = pattern.sub(label, text)
    return text


def scrub(event: Any, _hint: Any) -> Any:
    request = event.pop("request", None) or {}
    if request:
        event["request"] = {
            "method": request.get("method"),
            "url": str(request.get("url") or "").split("?")[0].split("#")[0],
        }
    for key in ("user", "breadcrumbs", "extra"):
        event.pop(key, None)
    event["server_name"] = SERVER_NAME
    entry = event.get("logentry")
    if entry:
        event["logentry"] = {"message": mask_text(str(entry.get("formatted") or entry.get("message") or ""))}
    if isinstance(event.get("message"), str):
        event["message"] = mask_text(event["message"])
    for ex in (event.get("exception") or {}).get("values") or []:
        if isinstance(ex.get("value"), str):
            ex["value"] = mask_text(ex["value"])
        for frame in (ex.get("stacktrace") or {}).get("frames") or []:
            frame.pop("vars", None)
    return event


def sentry_options(settings: Settings, dsn: str) -> dict[str, Any]:
    return {
        "dsn": dsn,
        "environment": settings.env,
        "server_name": SERVER_NAME,
        "send_default_pii": False,
        "max_request_body_size": "never",
        "include_local_variables": False,
        "max_breadcrumbs": 0,
        "traces_sample_rate": 0.0,
        "profiles_sample_rate": 0.0,
        "auto_session_tracking": False,
        "before_send": scrub,
    }


def init_error_reporting(settings: Settings) -> bool:
    dsn = os.environ.get("SENTRY_DSN")
    if not dsn:
        return False
    import sentry_sdk

    sentry_sdk.init(**sentry_options(settings, dsn))
    return True
