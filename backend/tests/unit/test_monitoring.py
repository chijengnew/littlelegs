import json
import re
from datetime import UTC, datetime
from pathlib import Path

import pytest
import yaml

from scripts.alert import build_message, main, send

DEPLOY = Path(__file__).resolve().parents[3] / "deploy"


class FakeSns:
    def __init__(self):
        self.calls = []

    def publish(self, **kwargs):
        self.calls.append(kwargs)


class CfnLoader(yaml.SafeLoader):
    pass


CfnLoader.add_multi_constructor("!", lambda loader, tag, node: {tag: loader.construct_scalar(node)})


def units() -> dict[str, str]:
    text = (DEPLOY / "systemd" / "littlelegs-jobs.units").read_text(encoding="utf-8")
    parts = re.split(r"^# ── (\S+) ──$", text, flags=re.M)
    return dict(zip(parts[1::2], parts[2::2], strict=True))


def template() -> dict:
    return yaml.load((DEPLOY / "cloudformation" / "monitoring.yaml").read_text(encoding="utf-8"), CfnLoader)


def test_alert_names_the_unit_and_taipei_time():
    sns = FakeSns()
    send(
        sns,
        "arn:aws:sns:ap-east-2:000000000000:t",
        "littlelegs-deletion.service",
        datetime(2026, 12, 21, 16, 5, tzinfo=UTC),
    )
    (call,) = sns.calls
    assert call["Subject"] == "[Littlelegs] littlelegs-deletion.service failed"
    assert call["Subject"].isascii() and len(call["Subject"]) <= 100
    assert "2026-12-22 00:05" in call["Message"]


@pytest.mark.parametrize("unit", ["", "a b.service", "x\ny", "a" * 81, "$(id)"])
def test_alert_rejects_unexpected_unit_names(unit):
    with pytest.raises(ValueError):
        build_message(unit, datetime(2026, 1, 1, tzinfo=UTC))


def test_alert_fails_without_topic(monkeypatch, capsys):
    monkeypatch.delenv("ALERT_TOPIC_ARN", raising=False)
    assert main(["littlelegs-deletion.service"]) == 1
    assert main([]) == 2
    assert "ALERT_TOPIC_ARN" in capsys.readouterr().err


def test_every_job_alerts_on_failure_except_the_alert_itself():
    services = {k: v for k, v in units().items() if k.endswith(".service")}
    alert = services.pop("littlelegs-alert@.service")
    assert len(services) == 6
    assert all("OnFailure=littlelegs-alert@%n.service" in v for v in services.values())
    assert "OnFailure" not in alert and "StartLimitBurst=1" in alert and "StartLimitIntervalSec=3600" in alert
    timers = {k.removesuffix(".timer") for k in units() if k.endswith(".timer")}
    assert timers == {k.removesuffix(".service") for k in services}


def test_agent_writes_only_to_log_groups_kept_14_days():
    agent = json.loads((DEPLOY / "cloudwatch" / "amazon-cloudwatch-agent.json").read_text(encoding="utf-8"))
    entries = agent["logs"]["logs_collected"]["journald"]["collect_list"]
    groups = {
        r["Properties"]["LogGroupName"]: r["Properties"]["RetentionInDays"]
        for r in template()["Resources"].values()
        if r["Type"] == "AWS::Logs::LogGroup"
    }
    assert {e["log_group_name"] for e in entries} == set(groups) and set(groups.values()) == {14}
    collected = {u for e in entries for u in e["units"]}
    assert {k.replace("@.service", "@*.service") for k in units() if k.endswith(".service")} <= collected


def test_access_log_lines_are_dropped_unless_server_errors():
    agent = json.loads((DEPLOY / "cloudwatch" / "amazon-cloudwatch-agent.json").read_text(encoding="utf-8"))
    (rule,) = agent["logs"]["logs_collected"]["journald"]["collect_list"][0]["filters"]
    line = 'INFO:     203.0.113.7:0 - "POST /v1/trips/sort HTTP/1.1" {} X'
    assert rule["type"] == "exclude"
    for text in (line, json.dumps({"MESSAGE": line})):
        assert re.search(rule["expression"], text.format(200) if "MESSAGE" not in text else text.replace("{}", "429"))
        assert not re.search(rule["expression"], text.replace("{}", "500"))
    assert not re.search(rule["expression"], "ERROR:    Exception in ASGI application")


def test_alarms_notify_the_topic_and_stay_in_the_free_tier():
    alarms = [r["Properties"] for r in template()["Resources"].values() if r["Type"] == "AWS::CloudWatch::Alarm"]
    assert 0 < len(alarms) <= 10
    assert all(a["AlarmActions"] == [{"Ref": "AlertTopic"}] for a in alarms)
