"""Synthetic demo data for one hospital. Safe to re-run: only fills what is missing."""
import uuid
from datetime import datetime, timezone

try:
    from backend.mock_ai import SAMPLE_DISCHARGE_TEXT, SAMPLE_DISCHARGE_PEDIATRIC, simplify
except ModuleNotFoundError:
    from mock_ai import SAMPLE_DISCHARGE_TEXT, SAMPLE_DISCHARGE_PEDIATRIC, simplify

HOSPITAL = {
    "name": "Apex Demo Hospital",
    "city": "Mumbai",
    "note": "Synthetic demo hospital - all patients, doctors and prices are demo data.",
}

DEMO_PATIENT_EMAIL = "rohan.patient+clerk_test@example.com"

DOCTORS = [
    {"id": "doc-priya", "name": "Dr. Priya Nair", "department": "General Medicine", "code": "GEN", "room": "Chamber 4",
     "email": "priya.doctor+clerk_test@example.com", "avg_consult_min": 8},
    {"id": "doc-rajesh", "name": "Dr. Rajesh Sharma", "department": "Cardiology", "code": "CAR", "room": "Chamber 2",
     "email": "rajesh.doctor+clerk_test@example.com", "avg_consult_min": 12},
    {"id": "doc-amit", "name": "Dr. Amit Kulkarni", "department": "Pediatrics", "code": "PED", "room": "Chamber 6",
     "email": "amit.doctor+clerk_test@example.com", "avg_consult_min": 10},
    {"id": "doc-sunita", "name": "Dr. Sunita Deshmukh", "department": "Orthopedics", "code": "ORT", "room": "Chamber 8",
     "email": "sunita.doctor+clerk_test@example.com", "avg_consult_min": 10},
]

# (doctor_id, patient, phone, age, source, status, reason)
DEMO_TOKENS = [
    ("doc-priya", "Meena Iyer", "+91 98200 11001", 54, "online", "done", "Fever and cough"),
    ("doc-priya", "Suresh Patil", "+91 98200 11002", 38, "walkin", "in_consultation", "Fever with body ache"),
    ("doc-priya", "Kavita Joshi", "+91 98200 11003", 29, "online", "near_turn", "Sore throat"),
    ("doc-priya", "Imran Shaikh", "+91 98200 11004", 46, "walkin", "near_turn", "Headache and BP check"),
    ("doc-priya", "Lata Gawde", "", 67, "walkin", "waiting", "Weakness"),
    ("doc-priya", "Rahul Menon", "+91 98200 11006", 33, "online", "waiting", "Cold and cough"),
    ("doc-rajesh", "Vikram Rao", "+91 98200 12001", 61, "online", "done", "Chest pain follow-up"),
    ("doc-rajesh", "Farah Khan", "+91 98200 12002", 52, "walkin", "called", "Palpitations"),
    ("doc-rajesh", "Nitin Kale", "+91 98200 12003", 58, "online", "near_turn", "BP review"),
    ("doc-rajesh", "Asha Pillai", "+91 98200 12004", 49, "walkin", "waiting", "High blood pressure"),
    ("doc-amit", "Baby Ishita (parent: Neha)", "+91 98200 13001", 3, "online", "near_turn", "Fever"),
    ("doc-amit", "Arjun Desai", "+91 98200 13002", 8, "walkin", "waiting", "Cough and cold"),
    ("doc-sunita", "Prakash More", "+91 98200 14001", 63, "online", "in_consultation", "Knee pain"),
    ("doc-sunita", "Snehal Kadam", "+91 98200 14002", 41, "walkin", "waiting", "Back pain"),
]

MEDICINES = [
    # brand, manufacturer, ingredient, strength, form, release, pack_units, price, seller, seller_type, verification
    ("Dolo 650", "Micro Labs", "Paracetamol", "650 mg", "Tablet", "Immediate release", 15, 33.60, "Apex Hospital Pharmacy", "Hospital pharmacy", "verified_demo"),
    ("Calpol 650", "GSK", "Paracetamol", "650 mg", "Tablet", "Immediate release", 15, 30.90, "QuickMeds Online (demo)", "Online pharmacy", "listed_demo"),
    ("Paracetamol 650 (Generic)", "PMBJP generic", "Paracetamol", "650 mg", "Tablet", "Immediate release", 15, 12.50, "Jan Aushadhi Kendra - Bandra (demo)", "Jan Aushadhi", "verified_demo"),
    ("Calpol Syrup", "GSK", "Paracetamol", "120 mg/5 ml", "Syrup", "Immediate release", 1, 41.00, "Apex Hospital Pharmacy", "Hospital pharmacy", "listed_demo"),
    ("Augmentin 625 Duo", "GSK", "Amoxicillin + Clavulanic Acid", "500 mg + 125 mg", "Tablet", "Immediate release", 10, 223.00, "Apex Hospital Pharmacy", "Hospital pharmacy", "verified_demo"),
    ("Clavam 625", "Alkem", "Amoxicillin + Clavulanic Acid", "500 mg + 125 mg", "Tablet", "Immediate release", 10, 201.00, "QuickMeds Online (demo)", "Online pharmacy", "listed_demo"),
    ("Amoxicillin + Clavulanic Acid 625 (Generic)", "PMBJP generic", "Amoxicillin + Clavulanic Acid", "500 mg + 125 mg", "Tablet", "Immediate release", 10, 70.00, "Jan Aushadhi Kendra - Bandra (demo)", "Jan Aushadhi", "verified_demo"),
    ("Pantocid 40", "Sun Pharma", "Pantoprazole", "40 mg", "Tablet", "Delayed release", 15, 160.00, "Apex Hospital Pharmacy", "Hospital pharmacy", "verified_demo"),
    ("Pan 40", "Alkem", "Pantoprazole", "40 mg", "Tablet", "Delayed release", 15, 155.00, "QuickMeds Online (demo)", "Online pharmacy", "unverified"),
    ("Pantoprazole 40 (Generic)", "PMBJP generic", "Pantoprazole", "40 mg", "Tablet", "Delayed release", 15, 22.00, "Jan Aushadhi Kendra - Bandra (demo)", "Jan Aushadhi", "verified_demo"),
    ("Glycomet SR 500", "USV", "Metformin", "500 mg", "Tablet", "Sustained release", 10, 22.00, "Apex Hospital Pharmacy", "Hospital pharmacy", "verified_demo"),
    ("Metformin SR 500 (Generic)", "PMBJP generic", "Metformin", "500 mg", "Tablet", "Sustained release", 10, 8.00, "Jan Aushadhi Kendra - Bandra (demo)", "Jan Aushadhi", "verified_demo"),
    ("Glycomet 500", "USV", "Metformin", "500 mg", "Tablet", "Immediate release", 10, 18.00, "QuickMeds Online (demo)", "Online pharmacy", "listed_demo"),
    ("Telma 40", "Glenmark", "Telmisartan", "40 mg", "Tablet", "Immediate release", 15, 240.00, "Apex Hospital Pharmacy", "Hospital pharmacy", "verified_demo"),
    ("Telmikind 40", "Mankind", "Telmisartan", "40 mg", "Tablet", "Immediate release", 10, 98.00, "QuickMeds Online (demo)", "Online pharmacy", "unverified"),
    ("Telmisartan 40 (Generic)", "PMBJP generic", "Telmisartan", "40 mg", "Tablet", "Immediate release", 10, 18.00, "Jan Aushadhi Kendra - Bandra (demo)", "Jan Aushadhi", "verified_demo"),
    ("Azithral 500", "Alembic", "Azithromycin", "500 mg", "Tablet", "Immediate release", 5, 119.00, "Apex Hospital Pharmacy", "Hospital pharmacy", "verified_demo"),
    ("Azithromycin 500 (Generic)", "PMBJP generic", "Azithromycin", "500 mg", "Tablet", "Immediate release", 5, 40.00, "Jan Aushadhi Kendra - Bandra (demo)", "Jan Aushadhi", "verified_demo"),
    ("Atorva 10", "Zydus", "Atorvastatin", "10 mg", "Tablet", "Immediate release", 15, 105.00, "Apex Hospital Pharmacy", "Hospital pharmacy", "listed_demo"),
    ("Atorvastatin 10 (Generic)", "PMBJP generic", "Atorvastatin", "10 mg", "Tablet", "Immediate release", 10, 12.00, "Jan Aushadhi Kendra - Bandra (demo)", "Jan Aushadhi", "verified_demo"),
]


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


async def seed_tokens(db, date: str) -> None:
    counters: dict[str, int] = {}
    docs = {d["id"]: d for d in DOCTORS}
    for doctor_id, name, phone, age, source, status, reason in DEMO_TOKENS:
        n = counters.get(doctor_id, 100) + 1
        counters[doctor_id] = n
        token = {
            "id": str(uuid.uuid4()), "token_no": f"{docs[doctor_id]['code']}-{n}", "doctor_id": doctor_id, "date": date,
            "order": n * 10, "patient_name": name, "phone": phone, "age": age, "gender": "", "reason": reason,
            "source": source, "status": status, "patient_user_id": None, "patient_email": None, "slot": "",
            "created_by": "seed", "created_at": _now(), "updated_at": _now(), "demo": True,
        }
        if status in ("called", "in_consultation", "done"):
            token["called_at"] = _now()
        await db.tokens.insert_one(token)
        if status == "near_turn" and phone:
            for channel in ("sms", "whatsapp"):
                await db.notifications.insert_one({
                    "id": str(uuid.uuid4()), "token_id": token["id"], "token_no": token["token_no"], "doctor_id": doctor_id,
                    "patient_user_id": None, "patient_name": name, "to": phone, "channel": channel, "event": "near_turn",
                    "message": f"Life Easy: Your turn is near! Token {token['token_no']}. Please wait near {docs[doctor_id]['room']}.",
                    "provider": "mock", "status": "delivered", "provider_ref": f"MOCK-SEED{n}", "created_at": _now(),
                })
    for doctor_id, n in counters.items():
        await db.counters.update_one({"_id": f"{doctor_id}:{date}"}, {"$set": {"n": n}}, upsert=True)


async def seed_all(db, date: str) -> None:
    for d in DOCTORS:
        await db.doctors.update_one({"id": d["id"]}, {"$setOnInsert": d}, upsert=True)
    if await db.medicines.count_documents({}) == 0:
        for m in MEDICINES:
            brand, mfr, ing, strength, form, release, units, price, seller, seller_type, verification = m
            await db.medicines.insert_one({
                "id": str(uuid.uuid4()), "brand": brand, "manufacturer": mfr, "ingredient": ing, "strength": strength,
                "form": form, "release": release, "pack_units": units, "price": price,
                "unit_price": round(price / units, 2), "seller": seller, "seller_type": seller_type,
                "verification": verification, "source": "Demo dataset (synthetic prices, not live)",
            })
    if await db.tokens.count_documents({"date": date}) == 0:
        await seed_tokens(db, date)
    if await db.discharges.count_documents({}) == 0:
        for text, name, file_name in (
            (SAMPLE_DISCHARGE_TEXT, "Rohan Verma", "rohan_discharge_demo.pdf"),
            (SAMPLE_DISCHARGE_PEDIATRIC, "Aarav Verma (child)", "aarav_discharge_demo.jpg"),
        ):
            await db.discharges.insert_one({
                "id": str(uuid.uuid4()), "patient_name": name, "patient_email": DEMO_PATIENT_EMAIL,
                "file_name": file_name, "ocr_method": "sample", "ocr_text": text, "summary": simplify(text),
                "uploaded_by": "seed", "uploaded_by_name": "Demo seed", "created_at": _now(), "demo": True,
            })
