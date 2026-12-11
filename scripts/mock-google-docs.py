#!/usr/bin/env python3
"""Stand-in for Google sign-in and the Docs API, serving the test fixtures.

Run it, then launch Ernest with:
  ERNEST_GOOGLE_AUTH_URL=http://127.0.0.1:8737/auth
  ERNEST_GOOGLE_TOKEN_URL=http://127.0.0.1:8737/token
  ERNEST_GOOGLE_DOCS_URL=http://127.0.0.1:8737/v1/documents
Google sends the code back through Ernest's com.googleusercontent.apps.* URL scheme,
and the token endpoint rejects any client_secret.
"""
import html, json, struct, sys, zlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlparse

FIXTURES = Path(__file__).resolve().parent.parent / "Tests/ErnestCoreTests/Fixtures/google-docs"
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8737
CODE, TOKEN = "mock-code", "mock-access-token"


def png(width=480, height=200):
    rows = b"".join(b"\0" + bytes(c for x in range(width) for c in (48 + x * 150 // width, 134, 246 - y * 80 // height))
                    for y in range(height))
    chunk = lambda kind, data: struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)) + \
        chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, body, kind="application/json"):
        data = body if isinstance(body, bytes) else body.encode()
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        url = urlparse(self.path)
        query = {k: v[0] for k, v in parse_qs(url.query).items()}
        if url.path == "/auth":
            if query.get("code_challenge_method") != "S256" or not query.get("code_challenge"):
                return self.reply(400, "PKCE required", "text/plain")
            target = query["redirect_uri"] + "?" + urlencode({"code": CODE, "state": query.get("state", "")})
            page = f"""<!doctype html><meta charset=utf-8><title>Sign in – Google Accounts</title>
<body style="font:15px -apple-system;max-width:420px;margin:12vh auto;text-align:center">
<h2 style="font-weight:500">Ernest wants to view your Google Docs</h2>
<p style="color:#555">Mock Google sign-in for testing</p>
<a href="{html.escape(target)}" style="display:inline-block;margin-top:16px;padding:9px 22px;border-radius:6px;background:#1a73e8;color:#fff;text-decoration:none">Allow</a></body>"""
            return self.reply(200, page, "text/html; charset=utf-8")
        if url.path.startswith("/images/"):
            return self.reply(200, png(), "image/png")
        if url.path.startswith("/v1/documents/"):
            if self.headers.get("Authorization") != f"Bearer {TOKEN}":
                return self.reply(401, '{"error":"unauthenticated"}')
            if query.get("includeTabsContent") != "true":
                return self.reply(400, '{"error":"includeTabsContent=true required"}')
            file = FIXTURES / (url.path.rsplit("/", 1)[1] + ".json")
            return self.reply(200, file.read_bytes()) if file.is_file() else self.reply(404, '{"error":"not found"}')
        self.reply(404, "Not found", "text/plain")

    def do_POST(self):
        form = {k: v[0] for k, v in parse_qs(self.rfile.read(int(self.headers.get("Content-Length", 0))).decode()).items()}
        if self.path != "/token" or "client_secret" in form or not form.get("client_id"):
            return self.reply(400, '{"error":"invalid_client"}')
        if form.get("grant_type") == "authorization_code" and (form.get("code") != CODE or not form.get("code_verifier")
                                                               or not form.get("redirect_uri", "").startswith("com.googleusercontent.apps.")):
            return self.reply(400, '{"error":"invalid_grant"}')
        self.reply(200, json.dumps({"access_token": TOKEN, "expires_in": 3600, "refresh_token": "mock-refresh-token"}))


if __name__ == "__main__":
    print(f"Mock Google Docs on http://127.0.0.1:{PORT}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
