import uuid
from datetime import datetime, timezone

CHANNELS = ["sms", "whatsapp"]

TEMPLATES = {
    "token_created": "Life Easy: Token {token_no} confirmed with {doctor} ({room}) for {date}. {ahead} ahead of you, est. wait ~{eta} min.",
    "near_turn": "Life Easy: Your turn is near! Token {token_no} - {ahead} ahead. Please wait near {room}.",
    "called": "Life Easy: Token {token_no}, please proceed to {room} now. {doctor} is ready for you.",
    "cancelled": "Life Easy: Token {token_no} with {doctor} on {date} has been cancelled.",
}


class MockProvider:
    """Hackathon-safe provider: records the message instead of sending it."""
    name = "mock"

    async def send(self, channel: str, to: str, body: str) -> dict:
        return {"status": "delivered", "provider_ref": f"MOCK-{uuid.uuid4().hex[:10].upper()}"}


# Swap in a Twilio-backed provider with the same send() signature when credentials are available.
PROVIDER = MockProvider()


async def notify_token(db, token: dict, event: str, doctor: dict, ahead: int = 0, eta: int = 0) -> int:
    phone = (token.get("phone") or "").strip()
    if not phone:
        return 0
    body = TEMPLATES[event].format(
        token_no=token["token_no"], doctor=doctor["name"], room=doctor["room"],
        date=token["date"], ahead=ahead, eta=eta,
    )
    for channel in CHANNELS:
        result = await PROVIDER.send(channel, phone, body)
        await db.notifications.insert_one({
            "id": str(uuid.uuid4()),
            "token_id": token["id"],
            "token_no": token["token_no"],
            "doctor_id": token["doctor_id"],
            "patient_user_id": token.get("patient_user_id"),
            "patient_name": token["patient_name"],
            "to": phone,
            "channel": channel,
            "event": event,
            "message": body,
            "provider": PROVIDER.name,
            "status": result["status"],
            "provider_ref": result["provider_ref"],
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
    return len(CHANNELS)
