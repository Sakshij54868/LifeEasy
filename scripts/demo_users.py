"""Creates demo Clerk users on the preview (development) instance and prints short-lived session tokens.
Usage: python /app/scripts/demo_users.py [tokens]"""
import json
import os
import sys
import urllib.error
import urllib.request

from dotenv import load_dotenv

load_dotenv("/app/backend/.env")
SK = os.environ["CLERK_SECRET_KEY"]
PASSWORD = os.environ["DEMO_USER_PASSWORD"]
USERS = {
    "patient": ("Rohan", "Verma", "rohan.patient+clerk_test@example.com"),
    "receptionist": ("Anita", "Desai", "anita.reception+clerk_test@example.com"),
    "doctor": ("Priya", "Nair", "priya.doctor+clerk_test@example.com"),
    "doctor2": ("Rajesh", "Sharma", "rajesh.doctor+clerk_test@example.com"),
    "admin": ("Test", "Admin", "admin.test+clerk_test@example.com"),
    "patient2": ("Sana", "Kapoor", "sana.patient+clerk_test@example.com"),
}


def bapi(path, body=None, method="POST"):
    req = urllib.request.Request("https://api.clerk.com/v1" + path, data=json.dumps(body).encode() if body is not None else None,
                                 method=method, headers={"Authorization": "Bearer " + SK, "Content-Type": "application/json",
                                                         "User-Agent": "emergent-test"})
    return json.load(urllib.request.urlopen(req))


def get_or_create(first, last, email):
    found = bapi(f"/users?email_address={urllib.parse.quote(email)}", method="GET")
    if found:
        return found[0]
    return bapi("/users", {"email_address": [email], "password": PASSWORD, "first_name": first, "last_name": last,
                           "skip_password_checks": True})


import urllib.parse  # noqa: E402

out = {}
for key, (first, last, email) in USERS.items():
    u = get_or_create(first, last, email)
    entry = {"id": u["id"], "email": email}
    if len(sys.argv) > 1 and sys.argv[1] == "tokens":
        s = bapi("/sessions", {"user_id": u["id"]})
        entry["token"] = bapi(f"/sessions/{s['id']}/tokens", {"expires_in_seconds": 3600})["jwt"]
    out[key] = entry
json.dump(out, open("/tmp/demo_tokens.json", "w"))
print(json.dumps({k: {"id": v["id"], "email": v["email"]} for k, v in out.items()}, indent=1))
