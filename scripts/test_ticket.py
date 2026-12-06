# Testing helper: prints Clerk sign-in ticket for a demo role (from /tmp/demo_tokens.json)
import json, sys, requests
from dotenv import dotenv_values
key = dotenv_values("/app/backend/.env")["CLERK_SECRET_KEY"]
d = json.load(open("/tmp/demo_tokens.json"))
out = {}
for role in sys.argv[1:]:
    r = requests.post("https://api.clerk.com/v1/sign_in_tokens", json={"user_id": d[role]["id"], "expires_in_seconds": 3600},
                      headers={"Authorization": f"Bearer {key}", "User-Agent": "emergent-test"}, timeout=20)
    out[role] = r.json()["token"]
print(json.dumps(out))
