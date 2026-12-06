# Live AI regression: Whisper STT + GPT structuring/translate/draft, patient & staff discharge upload (PDF text, image AI OCR, AI summary)
import io
import json
import os
import re

import pytest
import requests
from PIL import Image, ImageDraw, ImageFont

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    for line in open("/app/frontend/.env"):
        if line.startswith("REACT_APP_BACKEND_URL="):
            BASE_URL = line.split("=", 1)[1].strip().rstrip("/")
API = f"{BASE_URL}/api"
TOK = json.load(open("/tmp/demo_tokens.json"))
DEV = re.compile(r"[\u0900-\u097F]")
STATE = {}
CREATED = {"tokens": [], "discharges": []}


def h(role):
    return {"Authorization": f"Bearer {TOK[role]['token']}"}


def post(role, path, **kw):
    return requests.post(f"{API}{path}", headers=h(role), timeout=120, **kw)


def get(role, path, **kw):
    return requests.get(f"{API}{path}", headers=h(role), timeout=60, **kw)


@pytest.fixture(scope="module", autouse=True)
def track():
    yield
    json.dump(CREATED, open("/tmp/live_ai_created.json", "w"))


def make_png():
    img = Image.new("RGB", (1000, 560), "white")
    d = ImageDraw.Draw(img)
    f = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 26)
    lines = ["CITY CARE HOSPITAL - DISCHARGE SUMMARY", "Patient: TEST_Sana  Age: 30/F",
             "Diagnosis: Viral fever with dehydration", "Hospital course: Given IV fluids and paracetamol.",
             "Discharge Medications:", "Tab. Crocin 500 mg 1-1-1 x 5 days", "Advice: Drink plenty of fluids, rest.",
             "Follow-up: Medicine OPD after 5 days", "Warning signs: Return if fever above 103 F or fainting."]
    for i, t in enumerate(lines):
        d.text((30, 25 + i * 58), t, fill="black", font=f)
    b = io.BytesIO()
    img.save(b, "PNG")
    return b.getvalue()


def make_pdf(lines):
    content = "BT /F1 12 Tf 50 750 Td 16 TL " + " ".join(f"({l}) Tj T*" for l in lines) + " ET"
    objs = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
            "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
            f"<< /Length {len(content)} >>\nstream\n{content}\nendstream", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
    out, offs = b"%PDF-1.4\n", []
    for i, o in enumerate(objs, 1):
        offs.append(len(out))
        out += f"{i} 0 obj\n{o}\nendobj\n".encode()
    x = len(out)
    out += f"xref\n0 {len(objs)+1}\n0000000000 65535 f \n".encode() + b"".join(f"{o:010d} 00000 n \n".encode() for o in offs)
    out += f"trailer\n<< /Size {len(objs)+1} /Root 1 0 R >>\nstartxref\n{x}\n%%EOF".encode()
    return out


# --- Consultation live STT ---
class TestLiveSTT:
    def test_01_setup_and_consent_required(self):
        a = post("receptionist", "/walkins", json={"doctor_id": "doc-rajesh", "patient_name": "TEST_LiveSTT", "reason": "headache fever"}).json()
        CREATED["tokens"].append(a["id"])
        c = post("doctor2", f"/consultations/start/{a['id']}").json()
        STATE["cid"], STATE["tid"] = c["id"], a["id"]
        audio = open("/app/backend/tests/test_hi.mp3", "rb").read()
        r = post("doctor2", f"/consultations/{c['id']}/recording", data={"source": "microphone", "duration_sec": "10"},
                 files={"file": ("rec.mp3", audio, "audio/mpeg")})
        assert r.status_code == 400 and "consent" in r.json()["detail"].lower()
        assert post("doctor2", f"/consultations/{c['id']}/consent", json={"given": True, "method": "verbal"}).json()["consent"]["given"]

    def test_02_whisper_hindi(self):
        audio = open("/app/backend/tests/test_hi.mp3", "rb").read()
        r = post("doctor2", f"/consultations/{STATE['cid']}/recording", data={"source": "microphone", "duration_sec": "10"},
                 files={"file": ("rec.mp3", audio, "audio/mpeg")})
        assert r.status_code == 200, r.text
        c = r.json()
        print(json.dumps(c["transcript"], ensure_ascii=False))
        assert c["recording"]["stt_provider"] == "whisper-1" and c["recording"]["source"] == "microphone" and c["live"] is True
        t = c["transcript"]
        assert t["language"] == "hi"
        assert t["hi"] and DEV.search(" ".join(t["hi"])) and t["original"] == t["hi"]
        en = " ".join(t["en"]).lower()
        assert "headache" in en and "paracetamol" in en and "500" in en

    def test_03_translate_mr_live(self):
        r = post("doctor2", f"/consultations/{STATE['cid']}/translate/mr")
        assert r.status_code == 200, r.text
        mr = r.json()["transcript"]["mr"]
        print(mr)
        assert mr and DEV.search(" ".join(mr)) and len(mr) == len(r.json()["transcript"]["en"])

    def test_04_draft_live(self):
        r = post("doctor2", f"/consultations/{STATE['cid']}/draft")
        assert r.status_code == 200, r.text
        n = r.json()["notes"]
        print(n)
        blob = json.dumps(n).lower()
        assert "headache" in blob and "paracetamol" in blob and "500" in blob
        assert r.json()["notes_status"] == "draft"
        json.dump(STATE, open("/tmp/live_consult.json", "w"))

    def test_05_microphone_without_file(self):
        # microphone source but no file -> silently falls back to demo path (records what happens)
        a = post("receptionist", "/walkins", json={"doctor_id": "doc-rajesh", "patient_name": "TEST_NoFile"}).json()
        CREATED["tokens"].append(a["id"])
        c = post("doctor2", f"/consultations/start/{a['id']}").json()
        post("doctor2", f"/consultations/{c['id']}/consent", json={"given": True, "method": "verbal"})
        r = post("doctor2", f"/consultations/{c['id']}/recording", data={"source": "microphone"})
        print("mic-no-file:", r.status_code, r.json().get("recording"))
        assert r.status_code in (200, 400)
        d = post("doctor2", f"/consultations/{c['id']}/recording", data={"source": "demo"}).json()
        assert d["recording"]["stt_provider"] == "mock" and d["live"] is False and d["transcript"]["en"]


# --- Discharge upload (patient + staff) ---
class TestDischargeUpload:
    def test_01_patient_image_ai_ocr(self):
        r = post("patient2", "/discharges/extract", files={"file": ("TEST_report.png", make_png(), "image/png")})
        assert r.status_code == 200, r.text
        d = r.json()
        print(d["text"])
        assert d["method"] == "ai-ocr" and "crocin" in d["text"].lower() and "500" in d["text"]
        STATE["ocr"] = d["text"]

    def test_02_patient_create_own_email_only(self):
        r = post("patient2", "/discharges", json={"patient_name": "TEST_Sana", "patient_email": TOK["patient"]["email"],
                                                  "text": STATE["ocr"], "file_name": "TEST_report.png", "ocr_method": "ai-ocr"})
        assert r.status_code == 200, r.text
        doc = r.json()
        CREATED["discharges"].append(doc["id"])
        STATE["pdid"] = doc["id"]
        assert doc["patient_email"] == TOK["patient2"]["email"].lower()
        assert doc["summary_method"] == "ai" and doc["uploaded_by_role"] == "patient"
        for lang in ("en", "hi", "mr"):
            assert doc["summary"][lang]
        assert DEV.search(json.dumps(doc["summary"]["hi"], ensure_ascii=False))
        items = [it for s in doc["summary"]["en"] for it in s["items"]]
        assert any(it["source"] and it["source_line"] > 0 for it in items)
        assert any(s["key"] == "medicines" for s in doc["summary"]["en"])

    def test_03_isolation(self):
        assert get("patient2", f"/discharges/{STATE['pdid']}").status_code == 200
        assert any(x["id"] == STATE["pdid"] for x in get("patient2", "/discharges").json())
        assert get("patient", f"/discharges/{STATE['pdid']}").status_code == 404
        assert all(x["id"] != STATE["pdid"] for x in get("patient", "/discharges").json())

    def test_04_pdf_text_and_staff_ai(self):
        lines = ["SUNRISE HOSPITAL DISCHARGE SUMMARY", "Patient: TEST_PdfPatient Age 55 M",
                 "Diagnosis: Type 2 diabetes with urinary tract infection", "Course: Treated with IV antibiotics for 3 days.",
                 "Discharge Medications:", "Tab. Glycomet 500 mg 1-0-1 after food x 30 days",
                 "Tab. Ciplox 500 mg 1-0-1 x 5 days", "Follow-up: Medicine OPD after 1 week",
                 "Warning signs: Return if high fever or burning urine persists."]
        r = post("receptionist", "/discharges/extract", files={"file": ("TEST_dc.pdf", make_pdf(lines), "application/pdf")})
        assert r.status_code == 200, r.text
        assert r.json()["method"] == "pdf-text" and "Glycomet" in r.json()["text"]
        c = post("receptionist", "/discharges", json={"patient_name": "TEST_PdfPatient", "patient_email": "test_pdf_patient@example.com",
                                                      "text": r.json()["text"], "file_name": "TEST_dc.pdf", "ocr_method": "pdf-text"})
        assert c.status_code == 200, c.text
        CREATED["discharges"].append(c.json()["id"])
        assert c.json()["summary_method"] == "ai" and c.json()["patient_email"] == "test_pdf_patient@example.com"
        assert post("receptionist", "/discharges", json={"patient_name": "", "patient_email": "a@b.co", "text": "x" * 20}).status_code == 400

    def test_05_sample_rule_based(self):
        s = get("receptionist", "/discharges/sample").json()
        c = post("receptionist", "/discharges", json={"patient_name": "TEST_Sample", "patient_email": "test_sample@example.com",
                                                      "text": s["text"], "ocr_method": "sample"})
        assert c.status_code == 200
        CREATED["discharges"].append(c.json()["id"])
        assert c.json()["summary_method"] == "rule-based"
