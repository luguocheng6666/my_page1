#!/usr/bin/env python3
"""Tiny local server — serves static files and handles avatar upload."""

import http.server
import json
import os

HOST = os.environ.get("HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "8080"))
ROOT = os.path.dirname(os.path.abspath(__file__))
IMAGES = os.path.join(ROOT, "images")
AVATAR_PATH = os.path.join(IMAGES, "via.jpg")
MAX_BYTES = 10 * 1024 * 1024  # 10 MB


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    # ── CORS ──────────────────────────────────────────
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def _json(self, data, status=200):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", len(body))
        self._cors()
        self.end_headers()
        self.wfile.write(body)

    def _ok(self):
        self._json({"ok": True})

    def _fail(self, msg, status=400):
        self._json({"ok": False, "error": msg}, status)

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def log_message(self, fmt, *args):
        # Quieter logging
        if args[0].startswith("GET /images/via.jpg"):
            return  # suppress cache-bust reload noise
        super().log_message(fmt, *args)

    # ── POST /upload-avatar ───────────────────────────
    def do_POST(self):
        if self.path != "/upload-avatar":
            self.send_error(404)
            return

        # Read body
        length = int(self.headers.get("Content-Length", 0))
        if length > MAX_BYTES:
            self._fail("File too large (max 10 MB)", 413)
            return
        body = self.rfile.read(length)

        # Parse multipart
        ct = self.headers.get("Content-Type", "")
        boundary = self._get_boundary(ct)
        if not boundary:
            self._fail("Invalid Content-Type", 400)
            return

        file_bytes = self._extract_file(body, boundary)
        if file_bytes is None:
            self._fail("No file found in request", 400)
            return
        if len(file_bytes) == 0:
            self._fail("Empty file", 400)
            return

        # Write to disk
        os.makedirs(IMAGES, exist_ok=True)
        try:
            with open(AVATAR_PATH, "wb") as f:
                f.write(file_bytes)
        except OSError as e:
            self._fail(f"Cannot write file: {e}", 500)
            return

        self._ok()

    # ── Multipart helpers ─────────────────────────────
    @staticmethod
    def _get_boundary(content_type):
        """Extract boundary=... from Content-Type header."""
        for part in content_type.split(";"):
            part = part.strip()
            if part.startswith("boundary="):
                return part[len("boundary="):].strip('"')
        return None

    def _extract_file(self, body, boundary):
        """Manually parse multipart/form-data, return bytes of first file part."""
        b_boundary = boundary.encode("utf-8")
        b_delim = b"--" + b_boundary
        b_end = b"--" + b_boundary + b"--"

        # Split on boundary delimiter
        parts = body.split(b_delim)
        for part in parts:
            part = part.strip(b"\r\n")
            if not part or part == b"--":
                continue

            # Each part: headers \r\n\r\n body
            sep = part.find(b"\r\n\r\n")
            if sep == -1:
                continue
            headers_block = part[:sep].decode("utf-8", errors="ignore")
            data = part[sep + 4:]  # skip \r\n\r\n

            # Check if this part contains a file
            if "filename=" not in headers_block:
                continue

            # Strip trailing boundary markers / CRLF
            if data.endswith(b"\r\n"):
                data = data[:-2]
            if data.endswith(b"--"):
                data = data[:-2].rstrip(b"\r\n")

            return data

        return None


# ── Entry point ───────────────────────────────────────
if __name__ == "__main__":
    server = http.server.HTTPServer((HOST, PORT), Handler)
    print(f"Server → http://{HOST}:{PORT}")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")
        server.server_close()
        server.server_close()
