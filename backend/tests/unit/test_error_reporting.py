import json

import pytest
import sentry_sdk
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sentry_sdk.transport import Transport

from app.config import Settings
from app.error_reporting import SERVER_NAME, init_error_reporting, mask_text, sentry_options

SECRETS = ("eyJhbGciOi.eyJzdWIi.c2ln", "parent@example.com", "25.0478123", "121.5170456", "小安", "oobCode", "abc123")


class Capture(Transport):
    def __init__(self, options=None):
        super().__init__(options)
        self.events = []

    def capture_envelope(self, envelope):
        event = envelope.get_event()
        if event:
            self.events.append(event)


@pytest.fixture
def sent():
    cap = Capture()
    options = sentry_options(Settings(), "https://public@sentry.invalid/1")
    sentry_sdk.init(**options, transport=cap)
    yield cap.events
    sentry_sdk.init()


def test_payload_has_no_personal_data(sent):
    token, email, lat, lon, name, param, value = SECRETS
    app = FastAPI()

    @app.post("/v1/trips/candidates")
    async def boom(body: dict):
        child = body["child"]
        raise RuntimeError(f"{token} {email} lat={lat} lon={lon} https://x.test/a?{param}={value} {len(child)}")

    r = TestClient(app, raise_server_exceptions=False).post(
        f"/v1/trips/candidates?key={value}",
        json={"child": name, "lat": float(lat)},
        headers={"Authorization": f"Bearer {token}", "X-Firebase-AppCheck": value, "Cookie": f"a={value}"},
    )
    assert r.status_code == 500 and len(sent) == 1
    event = sent[0]
    text = json.dumps(event, ensure_ascii=False, default=str)
    assert [s for s in SECRETS if s in text] == []
    assert event["request"] == {"method": "POST", "url": "http://testserver/v1/trips/candidates"}
    assert event["server_name"] == SERVER_NAME
    assert not {"user", "breadcrumbs", "extra"} & event.keys()
    assert all("vars" not in f for f in event["exception"]["values"][-1]["stacktrace"]["frames"])


def test_log_errors_are_masked(sent):
    import logging

    logging.getLogger("littlelegs.test").error("failed for %s at %s", SECRETS[1], SECRETS[2])
    assert sent[0]["logentry"] == {"message": "failed for [email] at [number]"}


def test_mask_text_keeps_ordinary_words():
    assert mask_text("OperationalError 1213 after 2.5 s") == "OperationalError 1213 after 2.5 s"
    assert mask_text("Authorization: Bearer abc.def") == "Authorization: [token]"


def test_disabled_without_dsn(monkeypatch):
    monkeypatch.delenv("SENTRY_DSN", raising=False)
    assert init_error_reporting(Settings()) is False
