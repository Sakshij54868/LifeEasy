"""Live AI adapters (Emergent LLM key): Whisper speech-to-text, GPT translation, notes, OCR and discharge simplification."""
import base64
import io
import json
import os
import re
import uuid

from emergentintegrations.llm.chat import ImageContent, LlmChat, StreamDone, TextDelta, UserMessage
from emergentintegrations.llm.openai import OpenAISpeechToText

MODEL = ("openai", "gpt-5.6-terra")
LANG_NAMES = {"en": "English", "hi": "Hindi (Devanagari script)", "mr": "Marathi (Devanagari script)"}


def _key() -> str:
    return os.environ["EMERGENT_LLM_KEY"]


async def ask(system: str, text: str, images: list[bytes] | None = None) -> str:
    chat = LlmChat(api_key=_key(), session_id=str(uuid.uuid4()), system_message=system).with_model(*MODEL)
    files = [ImageContent(image_base64=base64.b64encode(b).decode()) for b in images] if images else None
    out = []
    async for ev in chat.stream_message(UserMessage(text=text, file_contents=files)):
        if isinstance(ev, TextDelta):
            out.append(ev.content)
        elif isinstance(ev, StreamDone):
            break
    return "".join(out)


def _json(raw: str):
    m = re.search(r"[\{\[].*[\}\]]", raw, re.S)
    return json.loads(m.group(0) if m else raw)


async def transcribe(audio: bytes, filename: str) -> str:
    buf = io.BytesIO(audio)
    buf.name = filename or "consultation.webm"
    resp = await OpenAISpeechToText(api_key=_key()).transcribe(
        file=buf, model="whisper-1", response_format="json",
        prompt="A doctor-patient consultation in an Indian hospital. Speech may be English, Hindi or Marathi.")
    return (resp.text or "").strip()


async def structure_transcript(text: str) -> dict:
    raw = await ask(
        "You format medical consultation transcripts. Reply with JSON only.",
        "Split this raw speech-to-text output into speaker turns. Label each turn 'Doctor:' or 'Patient:' (best guess; "
        "use 'Speaker:' if unclear). Do not add or invent content. Return JSON: "
        '{"language": "<ISO code of the spoken language>", "original": ["Doctor: ...", ...], "en": ["Doctor: ...", ...]} '
        "where 'en' is a faithful English translation of 'original' line by line.\n\nTranscript:\n" + text)
    data = _json(raw)
    lang = str(data.get("language", "en")).strip().lower()
    lang = {"hindi": "hi", "marathi": "mr", "english": "en"}.get(lang, lang[:2])
    return {"language": lang, "original": data.get("original") or [text], "en": data.get("en") or [text]}


async def translate_lines(lines: list[str], lang: str) -> list[str]:
    raw = await ask(
        "You are a careful medical translator for Indian patients. Reply with JSON only.",
        f"Translate each line into {LANG_NAMES[lang]}. Keep speaker labels translated, keep medicine names, doses and numbers "
        f"unchanged. Return a JSON array of strings with exactly {len(lines)} items.\n\n" + json.dumps(lines, ensure_ascii=False))
    out = _json(raw)
    if not isinstance(out, list) or not out:
        raise ValueError("bad translation")
    return [str(x) for x in out]


async def draft_notes(lines: list[str]) -> dict:
    raw = await ask(
        "You draft clinical notes for a doctor to review. Use only facts stated in the transcript; leave a field empty if not "
        "discussed. Reply with JSON only.",
        'Return JSON {"chief_complaint": "", "history": "", "examination": "", "diagnosis": "", "plan": "", '
        '"prescriptions": ["<drug> <strength> - <dose>, <frequency>, <duration>"]} in English. Do not repeat the strength; write "duration not stated" only if it was not said.\n\nTranscript:\n' + "\n".join(lines))
    d = _json(raw)
    keys = ["chief_complaint", "history", "examination", "diagnosis", "plan"]
    return {**{k: str(d.get(k, "") or "") for k in keys}, "prescriptions": [str(p) for p in (d.get("prescriptions") or [])]}


async def ocr_image(image: bytes) -> str:
    text = await ask(
        "You transcribe medical documents exactly. Output only the document text, line by line, no commentary.",
        "Transcribe all readable text from this discharge document image, keeping line breaks and section headings.",
        images=[image])
    return text.strip()


SECTION_KEYS = ["diagnosis", "course", "medicines", "care", "follow_up", "warning"]


async def simplify(text: str) -> dict:
    numbered = "\n".join(f"{i}: {line}" for i, line in enumerate(text.splitlines(), start=1) if line.strip())
    raw = await ask(
        "You explain hospital discharge summaries to patients in very simple words, using ONLY what the document says. "
        "Never add advice that is not in the source. Reply with JSON only.",
        "Group the content into these sections (skip empty ones): diagnosis (why admitted), course (what was done), "
        "medicines (each medicine with how/when to take it), care (home care advice), follow_up (next visit), warning "
        "(when to return to hospital immediately). For every item give source_line (the line number it comes from) and "
        "a fully rewritten plain-language explanation in English (en), Hindi (hi) and Marathi (mr). Write hi and mr fully in "
        "Devanagari (only medicine brand names and numbers may stay as-is). Expand all medical shorthand into everyday words, "
        "e.g. '1-0-1' -> 'one tablet in the morning and one at night', OD -> once a day, BD -> twice a day, TDS -> three times "
        "a day, SOS -> only when needed, 'x 5 days' -> 'for 5 days'. Never copy the source line unchanged. Return JSON: "
        '{"sections": [{"key": "medicines", "items": [{"source_line": 7, "en": "", "hi": "", "mr": ""}]}]}'
        "\n\nDocument (line-numbered):\n" + numbered)
    data = _json(raw)
    lines = text.splitlines()
    return {"sections": [s for s in data.get("sections", []) if s.get("key") in SECTION_KEYS], "lines": lines}
