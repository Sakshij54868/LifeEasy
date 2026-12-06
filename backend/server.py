import asyncio
import io
import logging
import os
import re
import uuid
from contextlib import suppress
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Literal, Optional
from zoneinfo import ZoneInfo

import requests
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, File, Form, HTTPException, Query, UploadFile
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field
from pymongo import ASCENDING, DESCENDING, IndexModel, ReturnDocument
from pymongo.errors import DuplicateKeyError
from starlette.concurrency import run_in_threadpool
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

try:  # launched as `backend.server` (the default)
    from backend.clerk_auth import clerk_router, require_user
    from backend.notify import notify_token, PROVIDER
    from backend import mock_ai
    from backend.seed import HOSPITAL, seed_all, seed_tokens
    from backend import ai
except ModuleNotFoundError:  # launched from inside backend/ as `server`
    from clerk_auth import clerk_router, require_user
    from notify import notify_token, PROVIDER
    import mock_ai
    from seed import HOSPITAL, seed_all, seed_tokens
    import ai

client = AsyncIOMotorClient(os.environ['MONGO_URL'])
db = client[os.environ['DB_NAME']]
logger = logging.getLogger(__name__)

INDEXES: dict[str, list[IndexModel]] = {
    "users": [IndexModel([("user_id", ASCENDING)], name="user_id", unique=True), IndexModel([("env", ASCENDING)], name="env")],
    "doctors": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("email", ASCENDING)], name="email")],
    "tokens": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("doctor_id", ASCENDING), ("date", ASCENDING), ("order", ASCENDING)], name="queue"),
        IndexModel([("patient_user_id", ASCENDING), ("date", ASCENDING)], name="patient"),
        IndexModel([("patient_email", ASCENDING)], name="patient_email"),
    ],
    "notifications": [IndexModel([("created_at", DESCENDING)], name="created_desc"),
                      IndexModel([("patient_user_id", ASCENDING)], name="patient")],
    "audit_logs": [IndexModel([("created_at", DESCENDING)], name="created_desc")],
    "overrides": [IndexModel([("created_at", DESCENDING)], name="created_desc")],
    "consultations": [IndexModel([("id", ASCENDING)], name="id", unique=True),
                      IndexModel([("token_id", ASCENDING)], name="token_id_unique", unique=True),
                      IndexModel([("patient_user_id", ASCENDING)], name="patient")],
    "discharges": [IndexModel([("id", ASCENDING)], name="id", unique=True),
                   IndexModel([("patient_email", ASCENDING)], name="patient_email"),
                   IndexModel([("created_at", DESCENDING)], name="created_desc")],
    "medicines": [IndexModel([("ingredient", ASCENDING)], name="ingredient")],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)


app = FastAPI()
api = APIRouter(prefix="/api")

IST = ZoneInfo("Asia/Kolkata")
LINE = ["waiting", "near_turn"]
SERVING = ["called", "in_consultation"]
ACTIVE = LINE + SERVING
TERMINAL = ["done", "no_show", "cancelled"]
STATUSES = ACTIVE + TERMINAL
NEAR_TURN_POSITIONS = 2
TokenStatus = Literal["waiting", "near_turn", "called", "in_consultation", "done", "no_show", "cancelled"]


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def today() -> str:
    return datetime.now(IST).date().isoformat()


# ---------------- Roles ----------------
ROLES = ["admin", "doctor", "receptionist", "patient"]
DEFAULT_ROLE = "patient"
RETIRED_ROLES: dict[str, str] = {}
RANK = {r: len(ROLES) - i for i, r in enumerate(ROLES)}
STAFF = ("admin", "doctor", "receptionist")
# Demo staff accounts (Clerk test emails, verified only on the preview instance). Doctors link by doctors.email.
DEMO_ROLE_EMAILS = {"anita.reception+clerk_test@example.com": "receptionist"}

ENV = "live" if os.environ.get("CLERK_PUBLISHABLE_KEY", "").startswith("pk_live_") else "preview"
IN_ENV = {"env": {"$in": [ENV, None]}}


def effective_role(role) -> str:
    role = RETIRED_ROLES.get(role, role)
    return role if role in ROLES else DEFAULT_ROLE


def _clerk_user(user_id: str) -> dict:
    r = requests.get(f"https://api.clerk.com/v1/users/{user_id}", timeout=10,
                     headers={"Authorization": f"Bearer {os.environ['CLERK_SECRET_KEY']}", "User-Agent": "emergent-app"})
    r.raise_for_status()
    return r.json()


async def _initial_profile(user_id: str) -> dict:
    data = await run_in_threadpool(_clerk_user, user_id)
    emails = data.get("email_addresses") or []
    verified = [e["email_address"].lower() for e in emails if (e.get("verification") or {}).get("status") == "verified"]
    email = verified[0] if verified else (emails[0]["email_address"].lower() if emails else "")
    admins = {e.strip().lower() for e in os.environ.get("ADMIN_EMAIL", "").split(",") if e.strip()}
    role, doctor_id = DEFAULT_ROLE, None
    if any(e in admins for e in verified):
        role = "admin"
    elif any(e in DEMO_ROLE_EMAILS for e in verified):
        role = next(DEMO_ROLE_EMAILS[e] for e in verified if e in DEMO_ROLE_EMAILS)
    else:
        doctor = await db.doctors.find_one({"email": {"$in": verified}}, {"_id": 0}) if verified else None
        if doctor:
            role, doctor_id = "doctor", doctor["id"]
    name = " ".join(x for x in [data.get("first_name"), data.get("last_name")] if x) or (email.split("@")[0].split("+")[0].replace(".", " ").title() if email else "User")
    return {"role": role, "doctor_id": doctor_id, "email": email, "name": name}


async def current_member(user: dict = Depends(require_user)) -> dict:
    uid = user["user_id"]
    member = await db.users.find_one({"user_id": uid}, {"_id": 0})
    if member is None or not member.get("role"):
        prof = await _initial_profile(uid)
        await db.users.update_one({"user_id": uid, "role": {"$in": [None, ""]}}, {"$set": prof})
        member = await db.users.find_one_and_update(
            {"user_id": uid},
            {"$setOnInsert": {"user_id": uid, **prof, "phone": "", "created_at": now_iso()}},
            upsert=True, projection={"_id": 0}, return_document=ReturnDocument.AFTER)
    if member.get("env") != ENV:
        await db.users.update_one({"user_id": uid}, {"$set": {"env": ENV}})
    return {**member, "env": ENV, "role": effective_role(member["role"])}


def require_role(*roles: str):
    async def check(member: dict = Depends(current_member)) -> dict:
        if member["role"] not in roles:
            raise HTTPException(status_code=403, detail="Not allowed")
        return member
    return check


async def audit(member: Optional[dict], action: str, target: str, details: Optional[dict] = None) -> None:
    await db.audit_logs.insert_one({
        "id": str(uuid.uuid4()), "action": action, "target": target, "details": details or {},
        "actor_user_id": member["user_id"] if member else "system",
        "actor_name": member.get("name", "") if member else "System",
        "actor_role": member["role"] if member else "system", "created_at": now_iso(),
    })


# ---------------- Doctors & queue helpers ----------------
async def get_doctor(doctor_id: str) -> dict:
    doctor = await db.doctors.find_one({"id": doctor_id}, {"_id": 0})
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found")
    return doctor


def assert_queue_access(member: dict, doctor_id: str) -> None:
    if member["role"] == "doctor" and member.get("doctor_id") != doctor_id:
        raise HTTPException(status_code=403, detail="Doctors can only manage their own queue")


async def load_queue(doctor_id: str, date: str) -> list[dict]:
    return await db.tokens.find({"doctor_id": doctor_id, "date": date}, {"_id": 0}).sort("order", 1).to_list(1000)


def annotate(tokens: list[dict], doctor: dict) -> list[dict]:
    serving = sum(1 for t in tokens if t["status"] in SERVING)
    line = [t for t in tokens if t["status"] in LINE]
    pos = {t["id"]: i for i, t in enumerate(line)}
    for t in tokens:
        if t["id"] in pos:
            t["position"] = pos[t["id"]] + 1
            t["ahead"] = pos[t["id"]] + serving
            t["eta_min"] = t["ahead"] * doctor["avg_consult_min"]
        else:
            t["position"], t["ahead"], t["eta_min"] = None, 0, 0
    return tokens


async def refresh_near_turn(doctor: dict, date: str) -> None:
    if date != today():
        return
    tokens = annotate(await load_queue(doctor["id"], date), doctor)
    for t in tokens:
        if t["status"] == "near_turn" and t["position"] and t["position"] > NEAR_TURN_POSITIONS:
            await db.tokens.update_one({"id": t["id"], "status": "near_turn"}, {"$set": {"status": "waiting", "updated_at": now_iso()}})
        if t["status"] == "waiting" and t["position"] and t["position"] <= NEAR_TURN_POSITIONS:
            await db.tokens.update_one({"id": t["id"], "status": "waiting"}, {"$set": {"status": "near_turn", "updated_at": now_iso()}})
            await audit(None, "token.near_turn", t["token_no"], {"auto": True})
            await notify_token(db, t, "near_turn", doctor, t["ahead"], t["eta_min"])


async def create_token(doctor: dict, date: str, fields: dict, source: str, member: dict) -> dict:
    counter = await db.counters.find_one_and_update(
        {"_id": f"{doctor['id']}:{date}"}, {"$inc": {"n": 1}}, upsert=True, return_document=ReturnDocument.AFTER)
    n = counter["n"] if counter["n"] > 100 else 100 + counter["n"]
    if n != counter["n"]:
        await db.counters.update_one({"_id": f"{doctor['id']}:{date}"}, {"$set": {"n": n}})
    token = {
        "id": str(uuid.uuid4()), "token_no": f"{doctor['code']}-{n}", "doctor_id": doctor["id"], "date": date,
        "order": n * 10, "status": "waiting", "source": source, "created_by": member["user_id"],
        "created_at": now_iso(), "updated_at": now_iso(), **fields,
    }
    await db.tokens.insert_one(token)
    token.pop("_id", None)
    await audit(member, f"token.created.{source}", token["token_no"], {"doctor": doctor["name"], "date": date})
    tokens = annotate(await load_queue(doctor["id"], date), doctor)
    mine = next(t for t in tokens if t["id"] == token["id"])
    await notify_token(db, mine, "token_created", doctor, mine["ahead"], mine["eta_min"])
    await refresh_near_turn(doctor, date)
    return await db.tokens.find_one({"id": token["id"]}, {"_id": 0})


async def log_override(member: dict, token: dict, action: str, reason: str, details: dict) -> None:
    await db.overrides.insert_one({
        "id": str(uuid.uuid4()), "token_id": token["id"], "token_no": token["token_no"], "doctor_id": token["doctor_id"],
        "action": action, "reason": reason, "details": details, "actor_user_id": member["user_id"],
        "actor_name": member.get("name", ""), "actor_role": member["role"], "created_at": now_iso(),
    })
    await audit(member, f"queue.override.{action}", token["token_no"], {"reason": reason, **details})


async def change_status(token: dict, status: str, reason: str, member: dict) -> dict:
    doctor = await get_doctor(token["doctor_id"])
    tokens = annotate(await load_queue(token["doctor_id"], token["date"]), doctor)
    first = next((t for t in tokens if t["status"] in LINE), None)
    out_of_order = status in SERVING and token["status"] in LINE and first and first["id"] != token["id"]
    reopened = token["status"] in TERMINAL and status in ACTIVE
    if token["status"] in TERMINAL and status in TERMINAL:
        raise HTTPException(status_code=400, detail="This visit is already closed")
    if (out_of_order or reopened) and not reason.strip():
        raise HTTPException(status_code=400, detail="A reason is required for out-of-order or reopened tokens")
    update = {"status": status, "updated_at": now_iso()}
    if status in SERVING and not token.get("called_at"):
        update["called_at"] = now_iso()
    if status in TERMINAL:
        update["completed_at"] = now_iso()
    await db.tokens.update_one({"id": token["id"]}, {"$set": update})
    await audit(member, "token.status", token["token_no"], {"from": token["status"], "to": status})
    if out_of_order or reopened:
        await log_override(member, token, "status", reason.strip(),
                           {"from": token["status"], "to": status, "skipped": first["token_no"] if out_of_order else None})
    fresh = await db.tokens.find_one({"id": token["id"]}, {"_id": 0})
    if status in ("called", "cancelled"):
        await notify_token(db, fresh, status, doctor)
    await refresh_near_turn(doctor, token["date"])
    return await db.tokens.find_one({"id": token["id"]}, {"_id": 0})


async def get_staff_token(token_id: str, member: dict) -> dict:
    token = await db.tokens.find_one({"id": token_id}, {"_id": 0})
    if not token:
        raise HTTPException(status_code=404, detail="Token not found")
    assert_queue_access(member, token["doctor_id"])
    return token


# ---------------- Models ----------------
class ProfileIn(BaseModel):
    name: Optional[str] = Field(default=None, max_length=80)
    phone: Optional[str] = Field(default=None, max_length=20)


class AppointmentIn(BaseModel):
    doctor_id: str
    date: str
    slot: str = Field(default="", max_length=20)
    reason: str = Field(default="", max_length=200)
    phone: str = Field(default="", max_length=20)


class WalkinIn(BaseModel):
    doctor_id: str
    patient_name: str = Field(min_length=1, max_length=80)
    phone: str = Field(default="", max_length=20)
    age: Optional[int] = Field(default=None, ge=0, le=120)
    gender: str = Field(default="", max_length=10)
    reason: str = Field(default="", max_length=200)


class StatusIn(BaseModel):
    status: TokenStatus
    reason: str = Field(default="", max_length=300)


class MoveIn(BaseModel):
    direction: Literal["up", "down", "front"]
    reason: str = Field(min_length=3, max_length=300)


class ConsentIn(BaseModel):
    given: bool
    method: Literal["verbal", "written"] = "verbal"


class RecordingIn(BaseModel):
    duration_sec: int = Field(default=0, ge=0, le=7200)
    size_bytes: int = Field(default=0, ge=0)
    source: Literal["microphone", "demo"] = "demo"


class NotesIn(BaseModel):
    chief_complaint: str = Field(default="", max_length=500)
    history: str = Field(default="", max_length=2000)
    examination: str = Field(default="", max_length=2000)
    diagnosis: str = Field(default="", max_length=500)
    plan: str = Field(default="", max_length=2000)
    prescriptions: list[str] = Field(default_factory=list, max_length=20)


class DischargeIn(BaseModel):
    patient_name: str = Field(default="", max_length=80)
    patient_email: str = Field(default="", max_length=120)
    text: str = Field(min_length=10, max_length=20000)
    file_name: str = Field(default="", max_length=200)
    ocr_method: Literal["pdf-text", "mock-ocr", "ai-ocr", "sample", "typed"] = "typed"


class RoleIn(BaseModel):
    role: str
    doctor_id: Optional[str] = None


# ---------------- Profile & reference ----------------
@api.get("/")
async def root():
    return {"app": "Life Easy", "ok": True}


@api.get("/me")
async def me(member: dict = Depends(current_member)):
    doctor = await db.doctors.find_one({"id": member.get("doctor_id")}, {"_id": 0}) if member.get("doctor_id") else None
    return {**member, "doctor": doctor, "notification_provider": PROVIDER.name}


@api.patch("/me")
async def update_me(body: ProfileIn, member: dict = Depends(current_member)):
    update = {k: v.strip() for k, v in body.model_dump().items() if v is not None}
    if update:
        await db.users.update_one({"user_id": member["user_id"]}, {"$set": update})
    return {**member, **update}


@api.get("/hospital")
async def hospital(member: dict = Depends(current_member)):
    return {**HOSPITAL, "today": today()}


@api.get("/doctors")
async def doctors(member: dict = Depends(current_member)):
    docs = await db.doctors.find({}, {"_id": 0, "email": 0}).to_list(100)
    date = today()
    for d in docs:
        tokens = await load_queue(d["id"], date)
        waiting = sum(1 for t in tokens if t["status"] in LINE)
        serving = sum(1 for t in tokens if t["status"] in SERVING)
        d["waiting"] = waiting
        d["est_wait_min"] = (waiting + serving) * d["avg_consult_min"]
    return docs


@api.get("/display")
async def waiting_room_display():
    """Public waiting-room screen: token numbers and rooms only, no patient details."""
    date = today()
    boards, called = [], []
    for d in await db.doctors.find({}, {"_id": 0, "email": 0}).to_list(100):
        tokens = annotate(await load_queue(d["id"], date), d)
        serving = [t for t in tokens if t["status"] in SERVING]
        line = [t for t in tokens if t["status"] in LINE]
        boards.append({
            "doctor": d["name"], "department": d["department"], "room": d["room"],
            "serving": [{"token_no": t["token_no"], "status": t["status"]} for t in serving],
            "next": [{"token_no": t["token_no"], "status": t["status"]} for t in line[:3]],
            "waiting": len(line), "est_wait_min": (len(line) + len(serving)) * d["avg_consult_min"],
        })
        called += [{"token_no": t["token_no"], "room": d["room"], "called_at": t["called_at"]}
                   for t in tokens if t.get("called_at")]
    called.sort(key=lambda x: x["called_at"], reverse=True)
    return {"hospital": HOSPITAL["name"], "date": date, "boards": boards, "recent_calls": called[:6]}


# ---------------- Patient ----------------
@api.post("/appointments")
async def book_appointment(body: AppointmentIn, member: dict = Depends(require_role("patient"))):
    doctor = await get_doctor(body.doctor_id)
    try:
        date = datetime.strptime(body.date, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date")
    start = datetime.now(IST).date()
    if not start <= date <= start + timedelta(days=6):
        raise HTTPException(status_code=400, detail="Bookings are open for today and the next 6 days")
    existing = await db.tokens.find_one({"doctor_id": doctor["id"], "date": body.date, "patient_user_id": member["user_id"],
                                         "status": {"$in": ACTIVE}}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=409, detail=f"You already hold token {existing['token_no']} with this doctor on this date")
    phone = body.phone.strip() or member.get("phone", "")
    if body.phone.strip() and body.phone.strip() != member.get("phone"):
        await db.users.update_one({"user_id": member["user_id"]}, {"$set": {"phone": body.phone.strip()}})
    fields = {"patient_name": member.get("name") or "Patient", "phone": phone, "age": None, "gender": "",
              "reason": body.reason.strip(), "slot": body.slot, "patient_user_id": member["user_id"],
              "patient_email": member.get("email")}
    return await create_token(doctor, body.date, fields, "online", member)


@api.get("/my/tokens")
async def my_tokens(member: dict = Depends(require_role("patient"))):
    start = datetime.now(IST).date()
    dates = [(start + timedelta(days=i)).isoformat() for i in range(7)]
    tokens = await db.tokens.find({"patient_user_id": member["user_id"], "date": {"$in": dates}}, {"_id": 0}).sort("date", 1).to_list(50)
    out = []
    for t in tokens:
        doctor = await get_doctor(t["doctor_id"])
        queue = annotate(await load_queue(t["doctor_id"], t["date"]), doctor)
        mine = next(q for q in queue if q["id"] == t["id"])
        now_serving = next((q["token_no"] for q in queue if q["status"] in SERVING), None)
        out.append({**mine, "doctor": {k: doctor[k] for k in ("id", "name", "department", "room", "avg_consult_min")},
                    "now_serving": now_serving})
    return out


@api.post("/my/tokens/{token_id}/cancel")
async def cancel_my_token(token_id: str, member: dict = Depends(require_role("patient"))):
    token = await db.tokens.find_one({"id": token_id, "patient_user_id": member["user_id"]}, {"_id": 0})
    if not token:
        raise HTTPException(status_code=404, detail="Token not found")
    if token["status"] not in LINE:
        raise HTTPException(status_code=400, detail="Only waiting tokens can be cancelled")
    return await change_status(token, "cancelled", "", member)


@api.get("/my/consultations")
async def my_consultations(member: dict = Depends(require_role("patient"))):
    return await db.consultations.find({"patient_user_id": member["user_id"], "notes_status": "approved"},
                                       {"_id": 0, "recording": 0}).sort("approved_at", -1).to_list(50)


# ---------------- Reception / queue ----------------
@api.post("/walkins")
async def register_walkin(body: WalkinIn, member: dict = Depends(require_role("receptionist", "admin"))):
    doctor = await get_doctor(body.doctor_id)
    fields = {"patient_name": body.patient_name.strip(), "phone": body.phone.strip(), "age": body.age, "gender": body.gender,
              "reason": body.reason.strip(), "slot": "", "patient_user_id": None, "patient_email": None}
    return await create_token(doctor, today(), fields, "walkin", member)


@api.get("/queue/{doctor_id}")
async def queue(doctor_id: str, date: Optional[str] = None, member: dict = Depends(require_role(*STAFF))):
    assert_queue_access(member, doctor_id)
    doctor = await get_doctor(doctor_id)
    tokens = annotate(await load_queue(doctor_id, date or today()), doctor)
    stats = {
        "total": len(tokens),
        "waiting": sum(1 for t in tokens if t["status"] in LINE),
        "serving": sum(1 for t in tokens if t["status"] in SERVING),
        "done": sum(1 for t in tokens if t["status"] == "done"),
        "walkin": sum(1 for t in tokens if t["source"] == "walkin"),
        "online": sum(1 for t in tokens if t["source"] == "online"),
    }
    stats["est_wait_min"] = (stats["waiting"] + stats["serving"]) * doctor["avg_consult_min"]
    doctor.pop("email", None)
    return {"doctor": doctor, "date": date or today(), "tokens": tokens, "stats": stats}


@api.post("/queue/{doctor_id}/call-next")
async def call_next(doctor_id: str, member: dict = Depends(require_role(*STAFF))):
    assert_queue_access(member, doctor_id)
    tokens = await load_queue(doctor_id, today())
    nxt = next((t for t in tokens if t["status"] in LINE), None)
    if not nxt:
        raise HTTPException(status_code=404, detail="No one is waiting in this queue")
    return await change_status(nxt, "called", "", member)


@api.patch("/tokens/{token_id}/status")
async def set_status(token_id: str, body: StatusIn, member: dict = Depends(require_role(*STAFF))):
    token = await get_staff_token(token_id, member)
    if token["status"] == body.status:
        return token
    return await change_status(token, body.status, body.reason, member)


@api.post("/tokens/{token_id}/move")
async def move_token(token_id: str, body: MoveIn, member: dict = Depends(require_role(*STAFF))):
    token = await get_staff_token(token_id, member)
    if token["status"] not in LINE:
        raise HTTPException(status_code=400, detail="Only waiting tokens can be moved")
    line = [t for t in await load_queue(token["doctor_id"], token["date"]) if t["status"] in LINE]
    idx = next(i for i, t in enumerate(line) if t["id"] == token["id"])
    if body.direction == "front":
        if idx == 0:
            raise HTTPException(status_code=400, detail="Already first in line")
        await db.tokens.update_one({"id": token["id"]}, {"$set": {"order": line[0]["order"] - 1}})
    else:
        j = idx - 1 if body.direction == "up" else idx + 1
        if j < 0 or j >= len(line):
            raise HTTPException(status_code=400, detail="Cannot move further")
        other = line[j]
        await db.tokens.update_one({"id": token["id"]}, {"$set": {"order": other["order"]}})
        await db.tokens.update_one({"id": other["id"]}, {"$set": {"order": token["order"]}})
    await log_override(member, token, f"move_{body.direction}", body.reason.strip(), {"from_position": idx + 1})
    await refresh_near_turn(await get_doctor(token["doctor_id"]), token["date"])
    return await db.tokens.find_one({"id": token["id"]}, {"_id": 0})


@api.get("/overrides")
async def overrides(member: dict = Depends(require_role("admin", "receptionist"))):
    return await db.overrides.find({}, {"_id": 0}).sort("created_at", -1).to_list(300)


@api.get("/notifications")
async def notifications(member: dict = Depends(current_member)):
    if member["role"] == "patient":
        query = {"patient_user_id": member["user_id"]}
    elif member["role"] == "doctor":
        query = {"doctor_id": member.get("doctor_id")}
    else:
        query = {}
    return await db.notifications.find(query, {"_id": 0}).sort("created_at", -1).to_list(300)


# ---------------- Doctor consultation ----------------
async def get_consultation(cid: str, member: dict) -> dict:
    c = await db.consultations.find_one({"id": cid}, {"_id": 0})
    if not c or (member["role"] == "doctor" and c["doctor_id"] != member.get("doctor_id")):
        raise HTTPException(status_code=404, detail="Consultation not found")
    return c


@api.post("/consultations/start/{token_id}")
async def start_consultation(token_id: str, member: dict = Depends(require_role("doctor", "admin"))):
    token = await get_staff_token(token_id, member)
    existing = await db.consultations.find_one({"token_id": token_id}, {"_id": 0})
    if existing:
        return existing
    if token["status"] in ("cancelled", "no_show"):
        raise HTTPException(status_code=400, detail="This token is closed")
    c = {
        "id": str(uuid.uuid4()), "token_id": token_id, "token_no": token["token_no"], "doctor_id": token["doctor_id"],
        "patient_name": token["patient_name"], "patient_user_id": token.get("patient_user_id"), "age": token.get("age"),
        "reason": token.get("reason", ""), "script": mock_ai.pick_script(token.get("reason", "")),
        "consent": {"given": False}, "recording": None, "transcript": {}, "notes": None, "notes_status": "none",
        "created_at": now_iso(), "updated_at": now_iso(),
    }
    try:
        saved = await db.consultations.find_one_and_update(
            {"token_id": token_id}, {"$setOnInsert": c}, upsert=True, projection={"_id": 0}, return_document=ReturnDocument.AFTER)
    except DuplicateKeyError:
        saved = await db.consultations.find_one({"token_id": token_id}, {"_id": 0})
    if saved["id"] != c["id"]:
        return saved
    if token["status"] != "in_consultation" and token["status"] not in TERMINAL:
        await change_status(token, "in_consultation", "Consultation opened by doctor" if token["status"] in LINE else "", member)
    await audit(member, "consultation.opened", token["token_no"])
    return c


@api.get("/consultations/{cid}")
async def read_consultation(cid: str, member: dict = Depends(require_role("doctor", "admin"))):
    return await get_consultation(cid, member)


@api.post("/consultations/{cid}/consent")
async def consent(cid: str, body: ConsentIn, member: dict = Depends(require_role("doctor", "admin"))):
    c = await get_consultation(cid, member)
    data = {"given": body.given, "method": body.method, "recorded_by": member.get("name"), "at": now_iso()}
    await db.consultations.update_one({"id": c["id"]}, {"$set": {"consent": data, "updated_at": now_iso()}})
    await audit(member, "consultation.consent." + ("given" if body.given else "withdrawn"), c["token_no"], {"method": body.method})
    return await get_consultation(cid, member)


@api.post("/consultations/{cid}/recording")
async def recording(cid: str, duration_sec: int = Form(0, ge=0, le=7200), source: Literal["microphone", "demo"] = Form("demo"),
                    file: Optional[UploadFile] = File(None), member: dict = Depends(require_role("doctor", "admin"))):
    c = await get_consultation(cid, member)
    if not c["consent"].get("given"):
        raise HTTPException(status_code=400, detail="Patient consent is required before recording")
    if c["notes_status"] == "approved":
        raise HTTPException(status_code=400, detail="Notes are already approved")
    audio = await file.read() if file and source == "microphone" else b""
    if source == "microphone" and len(audio) < 1000:
        raise HTTPException(status_code=400, detail="The recording is empty. Please record again and speak clearly.")
    if len(audio) > 25 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Recording is larger than 25 MB")
    if audio:
        try:
            text = await ai.transcribe(audio, file.filename or "consultation.webm")
        except Exception as exc:
            logger.error("whisper failed: %s", exc)
            raise HTTPException(status_code=502, detail="Speech-to-text failed. Please try recording again.")
        if len(text) < 2:
            raise HTTPException(status_code=400, detail="No speech was detected in the recording. Please speak closer to the microphone.")
        try:
            st = await ai.structure_transcript(text)
        except Exception as exc:
            logger.error("structure failed: %s", exc)
            st = {"language": "", "original": [text], "en": [text]}
        transcript = {"en": st["en"], "original": st["original"], "language": st["language"]}
        if st["language"] in ("hi", "mr"):
            transcript[st["language"]] = st["original"]
        rec = {"duration_sec": duration_sec, "size_bytes": len(audio), "source": "microphone", "stt_provider": "whisper-1", "at": now_iso()}
        live = True
    else:
        transcript = {"en": mock_ai.transcript(c["script"], "en")}
        rec = {"duration_sec": duration_sec, "size_bytes": 0, "source": "demo", "stt_provider": "mock", "at": now_iso()}
        live = False
    await db.consultations.update_one({"id": c["id"]}, {"$set": {"recording": rec, "transcript": transcript, "live": live,
                                                                "notes": None, "notes_status": "none",
                                                                "updated_at": now_iso()}})
    await audit(member, "consultation.transcribed", c["token_no"], {"provider": rec["stt_provider"]})
    return await get_consultation(cid, member)


@api.post("/consultations/{cid}/translate/{lang}")
async def translate(cid: str, lang: Literal["hi", "mr"], member: dict = Depends(require_role("doctor", "admin"))):
    c = await get_consultation(cid, member)
    if not c["transcript"].get("en"):
        raise HTTPException(status_code=400, detail="Record the consultation first")
    if c.get("live"):
        try:
            lines = await ai.translate_lines(c["transcript"]["en"], lang)
        except Exception as exc:
            logger.error("translate failed: %s", exc)
            raise HTTPException(status_code=502, detail="Translation failed. Please try again.")
    else:
        lines = mock_ai.transcript(c["script"], lang)
    await db.consultations.update_one({"id": c["id"]}, {"$set": {f"transcript.{lang}": lines}})
    return await get_consultation(cid, member)


@api.post("/consultations/{cid}/draft")
async def draft(cid: str, member: dict = Depends(require_role("doctor", "admin"))):
    c = await get_consultation(cid, member)
    if not c["transcript"].get("en"):
        raise HTTPException(status_code=400, detail="Record the consultation first")
    if c["notes_status"] == "approved":
        raise HTTPException(status_code=400, detail="Notes are already approved")
    if c.get("live"):
        try:
            notes = await ai.draft_notes(c["transcript"]["en"])
        except Exception as exc:
            logger.error("draft failed: %s", exc)
            raise HTTPException(status_code=502, detail="AI draft failed. Please try again.")
    else:
        notes = mock_ai.draft_notes(c["script"])
    await db.consultations.update_one({"id": c["id"]}, {"$set": {"notes": notes, "notes_status": "draft", "updated_at": now_iso()}})
    await audit(member, "consultation.ai_draft", c["token_no"], {"provider": "gpt" if c.get("live") else "mock"})
    return await get_consultation(cid, member)


@api.put("/consultations/{cid}/notes")
async def save_notes(cid: str, body: NotesIn, member: dict = Depends(require_role("doctor", "admin"))):
    c = await get_consultation(cid, member)
    if c["notes_status"] == "approved":
        raise HTTPException(status_code=400, detail="Approved notes cannot be edited")
    await db.consultations.update_one({"id": c["id"]}, {"$set": {"notes": body.model_dump(), "notes_status": "draft",
                                                                "edited_by_doctor": True, "updated_at": now_iso()}})
    return await get_consultation(cid, member)


@api.post("/consultations/{cid}/approve")
async def approve(cid: str, body: NotesIn, member: dict = Depends(require_role("doctor"))):
    c = await get_consultation(cid, member)
    if c["notes_status"] == "approved":
        raise HTTPException(status_code=400, detail="Already approved")
    if not body.diagnosis.strip() and not body.plan.strip():
        raise HTTPException(status_code=400, detail="Add a diagnosis or plan before approving")
    await db.consultations.update_one({"id": c["id"]}, {"$set": {
        "notes": body.model_dump(), "notes_status": "approved", "approved_by": member.get("name"),
        "approved_by_user_id": member["user_id"], "approved_at": now_iso(), "updated_at": now_iso()}})
    await audit(member, "consultation.approved", c["token_no"])
    token = await db.tokens.find_one({"id": c["token_id"]}, {"_id": 0})
    if token and token["status"] not in TERMINAL:
        await change_status(token, "done", "", member)
    return await get_consultation(cid, member)


# ---------------- Discharge decoder ----------------
MAX_UPLOAD = 10 * 1024 * 1024


@api.post("/discharges/extract")
async def extract_discharge(file: UploadFile = File(...), member: dict = Depends(current_member)):
    content = await file.read()
    if len(content) > MAX_UPLOAD:
        raise HTTPException(status_code=413, detail="File is larger than 10 MB")
    name = (file.filename or "").lower()
    if name.endswith(".pdf") or file.content_type == "application/pdf":
        try:
            from pypdf import PdfReader
            text = "\n".join((p.extract_text() or "") for p in PdfReader(io.BytesIO(content)).pages).strip()
        except Exception:
            raise HTTPException(status_code=400, detail="Could not read this PDF")
        if len(text) >= 40:
            return {"method": "pdf-text", "text": text, "note": "Text read directly from the PDF."}
        return {"method": "mock-ocr", "text": mock_ai.SAMPLE_DISCHARGE_TEXT,
                "note": "Scanned PDF: MOCK OCR returned demo text - review and correct before saving."}
    if (file.content_type or "").startswith("image/") or name.endswith((".png", ".jpg", ".jpeg", ".webp")):
        try:
            text = await ai.ocr_image(content)
        except Exception as exc:
            logger.error("ocr failed: %s", exc)
            text = ""
        if len(text) >= 20:
            return {"method": "ai-ocr", "text": text, "note": "Text read from your image by AI OCR. Please check it against the paper before saving."}
        return {"method": "mock-ocr", "text": mock_ai.SAMPLE_DISCHARGE_TEXT,
                "note": "Could not read this image, so demo text was filled in. Replace it with the text from your document."}
    raise HTTPException(status_code=400, detail="Upload a PDF or an image (PNG/JPG)")


@api.get("/discharges/sample")
async def sample_discharge(member: dict = Depends(current_member)):
    return {"method": "sample", "text": mock_ai.SAMPLE_DISCHARGE_TEXT, "note": "Synthetic sample discharge summary."}


@api.post("/discharges")
async def create_discharge(body: DischargeIn, member: dict = Depends(current_member)):
    if member["role"] == "patient":
        email, name = member.get("email") or "", body.patient_name.strip() or member.get("name") or "Patient"
    else:
        email, name = body.patient_email.strip().lower(), body.patient_name.strip()
        if not name:
            raise HTTPException(status_code=400, detail="Enter the patient name")
    if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
        raise HTTPException(status_code=400, detail="Enter a valid patient email")
    summary, method = await build_summary(body.text)
    if not summary["en"]:
        raise HTTPException(status_code=400, detail="Could not find discharge details (diagnosis, medicines, advice, follow-up or warning signs) in this text")
    doc = {"id": str(uuid.uuid4()), "patient_name": name, "patient_email": email,
           "file_name": body.file_name, "ocr_method": body.ocr_method, "ocr_text": body.text, "summary": summary,
           "summary_method": method, "uploaded_by": member["user_id"], "uploaded_by_name": member.get("name", ""),
           "uploaded_by_role": member["role"], "created_at": now_iso()}
    await db.discharges.insert_one(doc)
    doc.pop("_id", None)
    await audit(member, "discharge.uploaded", name, {"method": body.ocr_method, "summary": method})
    return doc


async def build_summary(text: str) -> tuple[dict, str]:
    if text.strip() == mock_ai.SAMPLE_DISCHARGE_TEXT.strip():
        return mock_ai.simplify(text), "rule-based"
    try:
        res = await ai.simplify(text)
        lines = res["lines"]
        order = {k: i for i, k in enumerate(ai.SECTION_KEYS)}
        sections = sorted(res["sections"], key=lambda s: order[s["key"]])

        def src(n):
            return lines[n - 1].strip() if 0 < n <= len(lines) else ""

        out = {lang: [{"key": s["key"], "title": mock_ai.TITLES[lang][s["key"]],
                       "items": [{"text": str(it.get(lang) or it.get("en") or ""), "source": src(int(it.get("source_line") or 0)),
                                  "source_line": int(it.get("source_line") or 0)} for it in s.get("items", [])]}
                      for s in sections if s.get("items")] for lang in ("en", "hi", "mr")}
        if out["en"]:
            return out, "ai"
    except Exception as exc:
        logger.error("simplify failed: %s", exc)
    return mock_ai.simplify(text), "rule-based"


def discharge_scope(member: dict) -> dict:
    return {"patient_email": member.get("email") or "__none__"} if member["role"] == "patient" else {}


@api.get("/discharges")
async def list_discharges(member: dict = Depends(current_member)):
    return await db.discharges.find(discharge_scope(member), {"_id": 0, "ocr_text": 0, "summary": 0}).sort("created_at", -1).to_list(200)


@api.get("/discharges/{did}")
async def read_discharge(did: str, member: dict = Depends(current_member)):
    doc = await db.discharges.find_one({"id": did, **discharge_scope(member)}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Discharge summary not found")
    doc["medicine_queries"] = mock_ai.medicine_queries(doc["ocr_text"])
    return doc


# ---------------- Medicine comparator ----------------
@api.get("/medicines")
async def list_medicines(member: dict = Depends(current_member)):
    return await db.medicines.find({}, {"_id": 0}).sort("ingredient", 1).to_list(500)


@api.get("/medicines/compare")
async def compare(q: str = Query(min_length=2, max_length=80), member: dict = Depends(current_member)):
    meds = await db.medicines.find({}, {"_id": 0}).to_list(500)
    ql = q.lower().strip()
    num = re.search(r"\d+", ql)

    def score(m):
        hay = f"{m['brand']} {m['ingredient']}".lower()
        s = 0
        if ql in hay:
            s += 10
        s += sum(3 for w in re.findall(r"[a-z]{4,}", ql) if w in hay)
        if num and num.group(0) in (m["strength"] + " " + m["brand"]).lower():
            s += 2
        return s

    ranked = sorted((m for m in meds if score(m) >= 3), key=score, reverse=True)
    if not ranked:
        return {"query": q, "match": None, "equivalents": [], "not_equivalent": []}
    match = ranked[0]
    key = lambda m: (m["ingredient"], m["strength"], m["form"], m["release"])
    equivalents = sorted((m for m in meds if key(m) == key(match)), key=lambda m: m["unit_price"])
    not_eq = [m for m in meds if m["ingredient"] == match["ingredient"] and key(m) != key(match)]
    return {"query": q, "match": match, "equivalents": equivalents, "not_equivalent": not_eq}


@api.post("/medicines/ocr")
async def medicine_ocr(file: UploadFile = File(...), member: dict = Depends(current_member)):
    content = await file.read()
    if len(content) > MAX_UPLOAD:
        raise HTTPException(status_code=413, detail="File is larger than 10 MB")
    return {"method": "mock-ocr", "candidates": mock_ai.MOCK_PRESCRIPTION_OCR,
            "note": "MOCK OCR: demo prescription names, not read from your image."}


# ---------------- Admin ----------------
@api.get("/audit")
async def audit_logs(member: dict = Depends(require_role("admin"))):
    return await db.audit_logs.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)


@api.get("/users")
async def list_users(admin: dict = Depends(require_role("admin"))):
    people = await db.users.find(IN_ENV, {"_id": 0}).to_list(1000)
    docs = await db.doctors.find({}, {"_id": 0, "id": 1, "name": 1, "department": 1}).to_list(100)
    return {"roles": [r for r in ROLES if RANK[r] <= RANK[admin["role"]]], "doctors": docs,
            "users": [{**p, "role": effective_role(p.get("role"))} for p in people]}


@api.patch("/users/{user_id}/role")
async def set_role(user_id: str, body: RoleIn, admin: dict = Depends(require_role("admin"))):
    if body.role not in ROLES or RANK[body.role] > RANK[admin["role"]]:
        raise HTTPException(status_code=403, detail="Not allowed")
    target = await db.users.find_one({"user_id": user_id, **IN_ENV}, {"_id": 0})
    if target is None:
        raise HTTPException(status_code=404, detail="Not found")
    if (effective_role(target.get("role")) == "admin" and body.role != "admin"
            and await db.users.count_documents({"role": "admin", **IN_ENV}) <= 1):
        raise HTTPException(status_code=409, detail="Keep at least one admin")
    doctor_id = None
    if body.role == "doctor":
        if not body.doctor_id:
            raise HTTPException(status_code=400, detail="Pick which doctor profile this account belongs to")
        doctor_id = (await get_doctor(body.doctor_id))["id"]
    await db.users.update_one({"user_id": user_id}, {"$set": {"role": body.role, "doctor_id": doctor_id}})
    await audit(admin, "user.role_changed", target.get("email", user_id), {"role": body.role, "doctor_id": doctor_id})
    return {"user_id": user_id, "role": body.role, "doctor_id": doctor_id}


@api.post("/admin/reset-demo")
async def reset_demo(admin: dict = Depends(require_role("admin"))):
    date = today()
    await db.tokens.update_many({"date": date, "status": {"$in": ACTIVE}}, {"$set": {"status": "cancelled", "completed_at": now_iso()}})
    await db.counters.delete_many({"_id": {"$regex": f":{date}$"}})
    await db.tokens.update_many({"date": date}, {"$set": {"date": f"{date}-archived"}})
    await seed_tokens(db, date)
    await audit(admin, "admin.reset_demo_queue", date)
    return {"ok": True}


app.include_router(api)
app.include_router(clerk_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')


@app.on_event("startup")
async def startup():
    for old, new in RETIRED_ROLES.items():
        await db.users.update_many({"role": old}, {"$set": {"role": new}})
    await seed_all(db, today())
    app.state.index_task = asyncio.create_task(ensure_indexes())


@app.on_event("shutdown")
async def shutdown_db_client():
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()
