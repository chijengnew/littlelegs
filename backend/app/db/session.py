"""AsyncEngine 建立（SQLAlchemy 2.0 async + aiomysql）。

- engine 與 session factory 由 app.main 建立，在同一 worker、同一事件迴圈的應用生命週期中共用；lifespan 關閉時 dispose。
- AsyncSession 不跨 task 共用；出站額度准入使用獨立短交易 session（見 app.ratelimit）。
- 連線：utf8mb4、time_zone=+00:00、pool_pre_ping、pool_recycle < wait_timeout、TLS 驗證 RDS CA 與主機名稱。
"""

from __future__ import annotations

import ssl

from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine

from app.config import Settings


def connect_args(ssl_ca: str | None) -> dict:
    """aiomysql 連線參數；提供 CA bundle 時強制 TLS 並驗證 CA 與主機名稱（應用與匯入腳本共用）。"""
    args: dict = {"charset": "utf8mb4", "init_command": "SET time_zone = '+00:00'"}
    if ssl_ca:
        ctx = ssl.create_default_context(cafile=ssl_ca)
        ctx.check_hostname = True
        ctx.verify_mode = ssl.CERT_REQUIRED
        args["ssl"] = ctx
    return args


def build_engine(s: Settings) -> AsyncEngine:
    return create_async_engine(
        s.database_url,
        pool_pre_ping=True,
        pool_recycle=s.db_pool_recycle_s,
        connect_args=connect_args(s.db_ssl_ca),
        hide_parameters=True,
    )
