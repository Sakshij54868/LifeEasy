# Life Easy backend regression tests (auth, roles, patient booking, queue ops, consultation, discharges, medicines, admin)
import json
import os
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    for line in open("/app/frontend/.env"):
        if line.startswith("REACT_APP_BACKEND_URL="):
            BASE_URL = line.split("=", 1)[1].strip().rstrip("/")
API = f"{BASE_URL}/api"
TOK = json.load(open("/tmp/demo_tokens.json"))
TODAY = datetime.now(ZoneInfo("Asia/Kolkata")).date()


def h(role):
    return {"Authorization": f"Bearer {TOK[role]['token']}"}


def get(role, path, **kw):
    return requests.get(f"{API}{path}", headers=h(role), timeout=30, **kw)


def post(role, path, **kw):
    return requests.post(f"{API}{path}", headers=h(role), timeout=30, **kw)


CREATED_TOKENS = []  # token ids to cancel at end


@pytest.fixture(scope="module", autouse=True)
def cleanup():
    yield
    for tid in CREATED_TOKENS:
        requests.patch(f"{API}/tokens/{tid}/status", headers=h("receptionist"),
                       json={"status": "cancelled", "reason": "TEST cleanup"}, timeout=30)


# --- Auth ---
class TestAuth:
    def test_no_token_401(self):
        for p in ["/me", "/doctors", "/queue/doc-priya", "/discharges", "/medicines/compare?q=abc"]:
            assert requests.get(f"{API}{p}", timeout=30).status_code == 401, p

    @pytest.mark.parametrize("role,expected", [("patient", "patient"), ("patient2", "patient"), ("receptionist", "receptionist"),
                                               ("doctor", "doctor"), ("doctor2", "doctor"), ("admin", "admin")])
    def test_me_roles(self, role, expected):
        r = get(role, "/me")
        assert r.status_code == 200
        assert r.json()["role"] == expected
        if role == "doctor":
            assert r.json()["doctor_id"] == "doc-priya"
        if role == "doctor2":
            assert r.json()["doctor_id"] == "doc-rajesh"

    def test_patch_me_ignores_role(self):
        r = requests.patch(f"{API}/me", headers=h("patient2"), json={"role": "admin"}, timeout=30)
        assert r.status_code == 200
        assert get("patient2", "/me").json()["role"] == "patient"


# --- Role enforcement ---
class TestRoles:
    def test_patient_queue_403(self):
        assert get("patient", "/queue/doc-priya").status_code == 403
        assert post("patient", "/queue/doc-priya/call-next").status_code == 403

    def test_doctor_other_queue_403(self):
        assert get("doctor", "/queue/doc-rajesh").status_code == 403
        assert get("doctor", "/queue/doc-priya").status_code == 200

    def test_non_admin_audit_users_403(self):
        for role in ["patient", "receptionist", "doctor"]:
            assert get(role, "/audit").status_code == 403
            assert get(role, "/users").status_code == 403

    def test_staff_cannot_book(self):
        r = post("receptionist", "/appointments", json={"doctor_id": "doc-priya", "date": TODAY.isoformat()})
        assert r.status_code == 403

    def test_patient_walkin_403(self):
        assert post("patient", "/walkins", json={"doctor_id": "doc-priya", "patient_name": "TEST_x"}).status_code == 403


# --- Patient booking ---
class TestPatient:
    def test_book_duplicate_cancel_isolation(self):
        date = (TODAY + timedelta(days=3)).isoformat()
        body = {"doctor_id": "doc-rajesh", "date": date, "slot": "10:00", "phone": "+91 90000 00001", "reason": "TEST_checkup"}
        r = post("patient2", "/appointments", json=body)
        assert r.status_code == 200, r.text
        t = r.json()
        CREATED_TOKENS.append(t["id"])
        assert t["token_no"].startswith("CAR") or "-" in t["token_no"]
        assert t["status"] == "waiting"  # not today -> no near-turn
        # duplicate
        assert post("patient2", "/appointments", json=body).status_code == 409
        # visible in my tokens with fields
        mine = get("patient2", "/my/tokens").json()
        m = next(x for x in mine if x["id"] == t["id"])
        for k in ("ahead", "eta_min", "now_serving", "doctor", "position"):
            assert k in m
        # isolation: patient1 cannot see / cancel
        assert all(x["id"] != t["id"] for x in get("patient", "/my/tokens").json())
        assert post("patient", f"/my/tokens/{t['id']}/cancel").status_code == 404
        # notifications token_created sms+whatsapp
        notes = [n for n in get("patient2", "/notifications").json() if n["token_id"] == t["id"]]
        assert {n["channel"] for n in notes if n["event"] == "token_created"} == {"sms", "whatsapp"}
        assert all(n["patient_user_id"] == TOK["patient2"]["id"] for n in get("patient2", "/notifications").json())
        # cancel
        c = post("patient2", f"/my/tokens/{t['id']}/cancel")
        assert c.status_code == 200 and c.json()["status"] == "cancelled"
        notes = [n for n in get("patient2", "/notifications").json() if n["token_id"] == t["id"] and n["event"] == "cancelled"]
        assert len(notes) == 2
        # can rebook after cancel
        r2 = post("patient2", "/appointments", json=body)
        assert r2.status_code == 200
        CREATED_TOKENS.append(r2.json()["id"])
        post("patient2", f"/my/tokens/{r2.json()['id']}/cancel")

    def test_invalid_dates(self):
        for d in [(TODAY - timedelta(days=1)).isoformat(), (TODAY + timedelta(days=8)).isoformat(), "bad"]:
            assert post("patient2", "/appointments", json={"doctor_id": "doc-rajesh", "date": d}).status_code == 400

    def test_patient2_discharges_own_only(self):
        assert all(x["patient_email"] == TOK["patient2"]["email"].lower() for x in get("patient2", "/discharges").json())

    def test_patient1_discharges(self):
        d = get("patient", "/discharges").json()
        assert len(d) >= 2
        assert all(x["patient_email"] == TOK["patient"]["email"].lower() for x in d)
        assert get("patient2", f"/discharges/{d[0]['id']}").status_code == 404


# --- Queue ops (walk-ins on doc-rajesh) ---
class TestQueue:
    def test_walkin_move_override_callnext(self):
        r = post("receptionist", "/walkins", json={"doctor_id": "doc-rajesh", "patient_name": "TEST_Walkin_A",
                                                    "phone": "+91 90000 00002", "age": 40, "gender": "M", "reason": "TEST"})
        assert r.status_code == 200, r.text
        a = r.json()
        CREATED_TOKENS.append(a["id"])
        assert a["source"] == "walkin"
        q = get("receptionist", "/queue/doc-rajesh").json()
        assert any(t["id"] == a["id"] for t in q["tokens"])
        assert {"total", "waiting", "serving", "est_wait_min"} <= set(q["stats"])
        line = [t for t in q["tokens"] if t["status"] in ("waiting", "near_turn")]
        # near-turn: first 2 in line are near_turn
        assert all(t["status"] == "near_turn" for t in line[:2]), [t["status"] for t in line[:3]]
        # move without reason -> 422
        assert post("receptionist", f"/tokens/{a['id']}/move", json={"direction": "front", "reason": ""}).status_code == 422
        if line[0]["id"] != a["id"]:
            # out-of-order called without reason -> 400
            r = requests.patch(f"{API}/tokens/{a['id']}/status", headers=h("receptionist"), json={"status": "called"}, timeout=30)
            assert r.status_code == 400
            m = post("receptionist", f"/tokens/{a['id']}/move", json={"direction": "front", "reason": "TEST urgent"})
            assert m.status_code == 200, m.text
            ov = get("receptionist", "/overrides").json()
            assert any(o["token_id"] == a["id"] and o["action"] == "move_front" and o["reason"] == "TEST urgent" for o in ov)
        q = get("receptionist", "/queue/doc-rajesh").json()
        first = next(t for t in q["tokens"] if t["status"] in ("waiting", "near_turn"))
        assert first["id"] == a["id"]
        assert first["status"] == "near_turn"
        notes = [n for n in get("receptionist", "/notifications").json() if n["token_id"] == a["id"]]
        assert {n["channel"] for n in notes if n["event"] == "near_turn"} == {"sms", "whatsapp"}
        c = post("receptionist", "/queue/doc-rajesh/call-next")
        assert c.status_code == 200 and c.json()["id"] == a["id"] and c.json()["status"] == "called"
        notes = [n for n in get("receptionist", "/notifications").json() if n["token_id"] == a["id"] and n["event"] == "called"]
        assert len(notes) == 2

    def test_override_status_with_reason(self):
        a = post("receptionist", "/walkins", json={"doctor_id": "doc-rajesh", "patient_name": "TEST_Walkin_B"}).json()
        CREATED_TOKENS.append(a["id"])
        q = get("receptionist", "/queue/doc-rajesh").json()
        line = [t for t in q["tokens"] if t["status"] in ("waiting", "near_turn")]
        if line[0]["id"] == a["id"]:
            pytest.skip("token is first")
        r = requests.patch(f"{API}/tokens/{a['id']}/status", headers=h("receptionist"),
                           json={"status": "called", "reason": "TEST emergency"}, timeout=30)
        assert r.status_code == 200 and r.json()["status"] == "called"
        ov = get("receptionist", "/overrides").json()
        assert any(o["token_id"] == a["id"] and o["action"] == "status" and o["reason"] == "TEST emergency" for o in ov)
        # reopen terminal requires reason
        requests.patch(f"{API}/tokens/{a['id']}/status", headers=h("receptionist"), json={"status": "no_show"}, timeout=30)
        r = requests.patch(f"{API}/tokens/{a['id']}/status", headers=h("receptionist"), json={"status": "waiting"}, timeout=30)
        assert r.status_code == 400

    def test_doctor_cannot_touch_other_token(self):
        a = post("receptionist", "/walkins", json={"doctor_id": "doc-rajesh", "patient_name": "TEST_Walkin_C"}).json()
        CREATED_TOKENS.append(a["id"])
        r = requests.patch(f"{API}/tokens/{a['id']}/status", headers=h("doctor"), json={"status": "done"}, timeout=30)
        assert r.status_code == 403
        assert post("doctor", f"/consultations/start/{a['id']}").status_code == 403


# --- Consultation ---
class TestConsultation:
    def test_full_consultation(self):
        a = post("receptionist", "/walkins", json={"doctor_id": "doc-rajesh", "patient_name": "TEST_Consult",
                                                    "reason": "chest pain"}).json()
        CREATED_TOKENS.append(a["id"])
        s = post("doctor2", f"/consultations/start/{a['id']}")
        assert s.status_code == 200, s.text
        c = s.json()
        cid = c["id"]
        assert post("doctor2", f"/consultations/start/{a['id']}").json()["id"] == cid  # idempotent
        # doctor1 cannot read
        assert get("doctor", f"/consultations/{cid}").status_code == 404
        assert get("patient", f"/consultations/{cid}").status_code == 403
        # recording blocked without consent
        assert post("doctor2", f"/consultations/{cid}/recording", data={"source": "demo"}).status_code == 400
        assert post("doctor2", f"/consultations/{cid}/draft").status_code == 400
        assert post("doctor2", f"/consultations/{cid}/consent", json={"given": True, "method": "verbal"}).json()["consent"]["given"]
        r = post("doctor2", f"/consultations/{cid}/recording", data={"source": "demo", "duration_sec": "30"})
        assert r.status_code == 200 and r.json()["transcript"]["en"]
        for lang in ("hi", "mr"):
            t = post("doctor2", f"/consultations/{cid}/translate/{lang}").json()["transcript"]
            assert t.get(lang)
        assert post("doctor2", f"/consultations/{cid}/translate/fr").status_code == 422
        d = post("doctor2", f"/consultations/{cid}/draft").json()
        assert d["notes_status"] == "draft" and d["notes"]["diagnosis"]
        notes = {**d["notes"], "plan": "TEST plan edited"}
        sv = requests.put(f"{API}/consultations/{cid}/notes", headers=h("doctor2"), json=notes, timeout=30)
        assert sv.status_code == 200 and sv.json()["notes"]["plan"] == "TEST plan edited"
        assert post("doctor2", f"/consultations/{cid}/approve", json={"diagnosis": "", "plan": ""}).status_code == 400
        ap = post("doctor2", f"/consultations/{cid}/approve", json=notes)
        assert ap.status_code == 200 and ap.json()["notes_status"] == "approved"
        assert requests.put(f"{API}/consultations/{cid}/notes", headers=h("doctor2"), json=notes, timeout=30).status_code == 400
        q = get("doctor2", "/queue/doc-rajesh").json()
        assert next(t for t in q["tokens"] if t["id"] == a["id"])["status"] == "done"


# --- Discharges ---
class TestDischarge:
    def test_sample_create_read(self):
        s = get("receptionist", "/discharges/sample").json()
        assert len(s["text"]) > 50
        assert get("patient", "/discharges/sample").status_code == 200  # patients may now upload their own report
        r = post("receptionist", "/discharges", json={"patient_name": "TEST_Discharge", "patient_email": "test_dc@example.com",
                                                      "text": s["text"], "ocr_method": "sample"})
        assert r.status_code == 200, r.text
        doc = r.json()
        for lang in ("en", "hi", "mr"):
            assert doc["summary"][lang]
        d = get("receptionist", f"/discharges/{doc['id']}").json()
        assert d["medicine_queries"]
        assert post("receptionist", "/discharges", json={"patient_name": "TEST_x", "patient_email": "bad",
                                                         "text": s["text"]}).status_code == 400
        assert post("receptionist", "/discharges", json={"patient_name": "TEST_x", "patient_email": "a@b.co",
                                                         "text": "nothing useful here at all"}).status_code == 400

    def test_extract_image_and_bad(self):
        r = post("receptionist", "/discharges/extract", files={"file": ("x.png", b"\x89PNG fake", "image/png")})
        assert r.status_code == 200 and r.json()["method"] == "mock-ocr"
        r = post("receptionist", "/discharges/extract", files={"file": ("x.txt", b"hello", "text/plain")})
        assert r.status_code == 400
        r = post("receptionist", "/discharges/extract", files={"file": ("x.pdf", b"not a pdf", "application/pdf")})
        assert r.status_code == 400


# --- Medicines ---
class TestMedicines:
    def test_glycomet_sr(self):
        r = get("patient", "/medicines/compare", params={"q": "Glycomet SR 500"}).json()
        assert r["match"]["release"] == "Sustained release"
        assert all(m["release"] == "Sustained release" for m in r["equivalents"])
        assert any(m["brand"] == "Glycomet 500" for m in r["not_equivalent"])
        prices = [m["unit_price"] for m in r["equivalents"]]
        assert prices == sorted(prices)

    def test_ocr(self):
        r = post("patient", "/medicines/ocr", files={"file": ("rx.jpg", b"fake", "image/jpeg")})
        assert r.status_code == 200 and r.json()["candidates"]

    def test_no_match(self):
        r = get("patient", "/medicines/compare", params={"q": "zzzzqqq"}).json()
        assert r["match"] is None


# --- Admin ---
class TestAdmin:
    def test_users_audit(self):
        u = get("admin", "/users").json()
        assert "doctor" in u["roles"] and len(u["users"]) >= 5 and u["doctors"]
        a = get("admin", "/audit").json()
        assert isinstance(a, list) and a
        assert get("admin", "/overrides").status_code == 200

    def test_role_doctor_requires_profile(self):
        r = requests.patch(f"{API}/users/{TOK['patient2']['id']}/role", headers=h("admin"), json={"role": "doctor"}, timeout=30)
        assert r.status_code == 400
        r = requests.patch(f"{API}/users/{TOK['patient2']['id']}/role", headers=h("admin"), json={"role": "superuser"}, timeout=30)
        assert r.status_code == 403
