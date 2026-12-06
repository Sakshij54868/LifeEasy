# Waiting-room display (public /api/display) tests: shape, privacy, updates after call-next
import json
import os

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    for line in open("/app/frontend/.env"):
        if line.startswith("REACT_APP_BACKEND_URL="):
            BASE_URL = line.split("=", 1)[1].strip().rstrip("/")
API = f"{BASE_URL}/api"
TOK = json.load(open("/tmp/demo_tokens.json"))
H = {"Authorization": f"Bearer {TOK['receptionist']['token']}"}
CREATED = []


@pytest.fixture(scope="module", autouse=True)
def cleanup():
    yield
    for tid in CREATED:
        requests.patch(f"{API}/tokens/{tid}/status", headers=H, json={"status": "cancelled", "reason": "TEST cleanup"}, timeout=30)


class TestDisplay:
    def test_public_no_auth(self):
        r = requests.get(f"{API}/display", timeout=30)
        assert r.status_code == 200
        d = r.json()
        assert {"hospital", "date", "boards", "recent_calls"} <= set(d)
        assert len(d["boards"]) >= 1
        for b in d["boards"]:
            assert set(b) == {"doctor", "department", "room", "serving", "next", "waiting", "est_wait_min"}
            assert len(b["next"]) <= 3
            for t in b["serving"] + b["next"]:
                assert set(t) == {"token_no", "status"}
        for c in d["recent_calls"]:
            assert set(c) == {"token_no", "room", "called_at"}
        assert len(d["recent_calls"]) <= 6

    def test_no_pii(self):
        raw = requests.get(f"{API}/display", timeout=30).text
        q = requests.get(f"{API}/queue/doc-priya", headers=H, timeout=30).json()
        for t in q["tokens"]:
            if t.get("patient_name"):
                assert t["patient_name"] not in raw
            if t.get("phone"):
                assert t["phone"] not in raw
            if t.get("reason") and len(t["reason"]) > 4:
                assert t["reason"] not in raw
        for k in ("patient_name", "phone", "reason", "email"):
            assert k not in raw

    def test_waiting_counts_match_queue(self):
        d = requests.get(f"{API}/display", timeout=30).json()
        q = requests.get(f"{API}/queue/doc-priya", headers=H, timeout=30).json()
        board = next(b for b in d["boards"] if b["doctor"] == q.get("doctor", {}).get("name", "Dr. Priya Nair"))
        line = [t for t in q["tokens"] if t["status"] in ("waiting", "near_turn")]
        assert board["waiting"] == len(line)
        assert [n["token_no"] for n in board["next"]] == [t["token_no"] for t in line[:3]]

    def test_call_next_updates_display(self):
        a = requests.post(f"{API}/walkins", headers=H, json={"doctor_id": "doc-amit", "patient_name": "TEST_Display_Walkin"}, timeout=30)
        assert a.status_code == 200, a.text
        a = a.json()
        CREATED.append(a["id"])
        m = requests.post(f"{API}/tokens/{a['id']}/move", headers=H, json={"direction": "front", "reason": "TEST display"}, timeout=30)
        assert m.status_code in (200, 400), m.text
        c = requests.post(f"{API}/queue/doc-amit/call-next", headers=H, timeout=30)
        assert c.status_code == 200 and c.json()["id"] == a["id"], c.text
        d = requests.get(f"{API}/display", timeout=30).json()
        board = next(b for b in d["boards"] if b["doctor"] == "Dr. Amit Kulkarni")
        assert a["token_no"] in [s["token_no"] for s in board["serving"]]
        assert d["recent_calls"][0]["token_no"] == a["token_no"]
        assert d["recent_calls"][0]["room"] == board["room"]
        assert "TEST_Display_Walkin" not in json.dumps(d)
