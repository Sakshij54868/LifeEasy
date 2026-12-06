# Life Easy — PRD

## Original problem statement
Life Easy — Hardened Website Plan: A React + TypeScript, FastAPI, and MongoDB hospital workflow web app with unified queue management, doctor assistance, discharge simplification, medicine comparison, and patient notifications for queue status. One seeded demo hospital with role-based dashboards for Patient, Receptionist, Doctor, Admin; online and walk-in patients share the same doctor-specific queue; SMS/WhatsApp adapter hooks. Core features: role-based login with seeded demo accounts, Queueless unified tokens (booking, walk-in, doctor queue, token status, ETA, override logging, SMS/WhatsApp on Near Turn/Called), Doctor consultation assistant (consent recording, transcript storage, EN/HI/MR translation, AI draft notes with doctor approval), Discharge decoder (PDF/image upload, OCR, grounded simplified summary, multilingual), Medicine price comparator (ingredient/strength/form, demo dataset with verification labels). UI: clean hospital dashboard, status badges, clear Demo Data / Mock Integration / AI Draft labels and safety disclaimers. Answers: both SMS and WhatsApp; near turn must alert; notify for both booked and walk-in tokens.

User choices: Emergent-managed email+password login; notifications mocked (in-app log); all AI mocked; INR currency; admin email skipped.

## Architecture
- Backend FastAPI: server.py (routes, roles, queue logic), clerk_auth.py (Clerk), notify.py (provider abstraction, MockProvider, SMS+WhatsApp), mock_ai.py (STT/translation/notes/OCR/simplify mocks), seed.py (hospital, 4 doctors, 14 tokens, 20 medicines, 2 discharges)
- MongoDB collections: users, doctors, tokens, counters, notifications, overrides, audit_logs, consultations, discharges, medicines
- Frontend React + TypeScript (CRA/craco, TS 5.4), shadcn UI, react-query polling; Clerk `<SignIn/>`/`<SignUp/>`
- Roles: admin, doctor, receptionist, patient (default). Doctors linked by doctors.email; receptionist demo email in DEMO_ROLE_EMAILS; admin via ADMIN_EMAIL (unset) or Users page

## User personas
Patient (books/tracks token, reads discharge, compares prices), Receptionist (walk-ins, queue status), Doctor (own queue, consultation), Admin (users, audit, overrides, reset demo)

## Implemented (2026-12-06)
- Unified doctor-specific queue, token numbering (GEN-101…), ETA from avg consult time, auto Near Turn for top 2 (and demotion), call next, status changes, overrides (out-of-order call / reopen / move) require reason and are logged
- Mock SMS + WhatsApp alerts on token created, near turn, called, cancelled
- Patient booking (today + 6 days), token pass, cancel, alerts, approved visit notes
- Consultation: consent gate, mic recording (or demo audio), mock transcript EN + HI/MR translation, AI draft notes editable, approve → token done
- Discharge decoder: PDF text (pypdf), image → MOCK OCR, editable text, sectioned summary EN/HI/MR with source-line links, download, medicine links
- Medicine comparator: equivalents by ingredient+strength+form+release, savings banner, non-interchangeable list, verification labels, mock prescription OCR
- Admin: users & roles (doctor link), audit/overrides/alerts tabs, CSV export, reset demo queues
- Testing: iteration_1 backend 28/28, frontend flows pass; mobile overflow + near-turn demotion + closed-visit guard fixed afterwards

## Implemented (2026-12-06, iteration 2)
- ADMIN_EMAIL = sakshijadhav54868@gmail.com (admin on first verified sign-up)
- Public waiting-room TV page /display (GET /api/display): Now serving per chamber, next 3, waiting/ETA, recently called, flash + optional chime, fullscreen; token numbers only (no patient details)
- Hospital theme: medical-cross pattern, hospital photos (stored in /frontend/public/images) on landing, sign-in, and page hero banners
- Testing: iteration_2 backend 32/32; display called_at/recent-calls + mobile header fixes applied after

## Implemented (2026-12-06, iteration 3)
- Global Back + Home bar on all inner pages; Back to home on sign-in/sign-up and TV display
- Role login entry points: landing "Staff login" + 4 role cards (/sign-in?as=role), sign-in role picker with hints, toast when chosen staff role isn't assigned yet
- Testing: iteration_3 frontend 100%

## Implemented (2026-12-06, iteration 4)
- LIVE AI (Emergent LLM key): Whisper speech-to-text for doctor recordings (auto language detect, speaker turns, English translation), GPT-5.6-terra translation EN/HI/MR, AI draft notes from real transcript, AI OCR for discharge images, AI plain-language discharge summary (EN/HI/MR, source-line linked); "Use demo audio" + bundled sample stay canned
- Patients can upload their own discharge report (saved to their own email) and get an instant summary
- Login warning only when a patient account picked a staff role
- Testing: iteration_4 backend 42/42, frontend 100%; then empty-mic 400, notes reset on re-record, better plain-language prompt

## Backlog
- P0: Set ADMIN_EMAIL for the real admin; demo accounts exist only on preview Clerk instance
- P1: Real Twilio SMS/WhatsApp provider; real STT/translation/LLM notes/OCR (Emergent LLM key)
- P1: AlertDialog instead of window.confirm; reason prompt when doctor opens out-of-order consult
- P2: Split server.py into routers; phone format validation; discharge delete

## Next tasks
- Await user feedback; turn on real integrations on request
