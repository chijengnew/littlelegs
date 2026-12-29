"""systemd OnFailure 通知：把失敗的服務名稱送到 SNS 主題，由主題寄信給訂閱者。

- 主題由 deploy/cloudformation/monitoring.yaml 建立，ARN 放在環境變數 ALERT_TOPIC_ARN。
- 只送服務名稱與時間，不附日誌內容，避免個資或機密進入信件。
- 同一服務每小時最多通知一次，由 littlelegs-alert@.service 的 StartLimit 控制。

用法：python -m scripts.alert <服務名稱>
"""

from __future__ import annotations

import os
import re
import sys
from datetime import datetime
from typing import Any

from app.timeutil import TPE, system_clock

_UNIT = re.compile(r"[A-Za-z0-9@_.\-]{1,80}")


def build_message(unit: str, now: datetime) -> tuple[str, str]:
    if not _UNIT.fullmatch(unit):
        raise ValueError("服務名稱格式不正確")
    at = now.astimezone(TPE).strftime("%Y-%m-%d %H:%M")
    return (
        f"[Littlelegs] {unit} failed",
        f"正式主機的 {unit} 執行失敗。\n時間：{at}（台北時間）\n\n"
        f"查看日誌：sudo journalctl -u {unit} -n 50 --no-pager\n同一服務每小時最多通知一次。",
    )


def send(client: Any, topic_arn: str, unit: str, now: datetime) -> None:
    subject, body = build_message(unit, now)
    client.publish(TopicArn=topic_arn, Subject=subject, Message=body)


def main(argv: list[str]) -> int:
    if len(argv) != 1:
        print("用法：python -m scripts.alert <服務名稱>", file=sys.stderr)
        return 2
    topic_arn = os.environ.get("ALERT_TOPIC_ARN")
    if not topic_arn:
        print("ALERT_TOPIC_ARN 未設定，無法送出通知", file=sys.stderr)
        return 1
    import boto3

    send(boto3.client("sns"), topic_arn, argv[0], system_clock())
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
