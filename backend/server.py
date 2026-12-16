"""Local board API. Run from the project root with python -m backend.server."""
import json
import mimetypes
import re
import sqlite3
import uuid
from collections import defaultdict
from .live import Room
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

DATABASE = Path(__file__).resolve().parents[1] / "data" / "boards.sqlite3"
DIST = DATABASE.parents[1] / "dist"
LIMIT = 5 * 1024 * 1024
FIELDS = "id, name, version, updated_at"


def initialize(path):
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(path)) as db:
        db.execute("""
            CREATE TABLE IF NOT EXISTS boards (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                items TEXT NOT NULL,
                version INTEGER NOT NULL DEFAULT 1,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)


def valid_items(items):
    if not isinstance(items, list):
        return False
    seen = set()
    for item in items:
        if not isinstance(item, dict):
            return False
        key = item.get("id")
        if not isinstance(key, str) or not re.fullmatch(r"[a-zA-Z0-9_-]{1,100}", key) or key in seen:
            return False
        seen.add(key)
        kind = item.get("kind")
        if kind in ("Text", "Card"):
            if not isinstance(item.get("text"), str) or not item["text"].strip():
                return False
        elif kind in ("Pen", "Sketch"):
            if not isinstance(item.get("d"), str):
                return False
        elif kind not in ("Rectangle", "Ellipse", "Arrow"):
            return False
        numbers = ["x", "y", "width"]
        if kind in ("Rectangle", "Ellipse", "Arrow"):
            numbers.extend(["dx", "dy"])
        if kind == "Text":
            numbers.append("size")
        if any(type(item.get(k)) not in (int, float) or abs(item[k]) > 1e9 for k in numbers):
            return False
        for k in (["color", "fill"] if kind == "Card" else ["color"]):
            if not isinstance(item.get(k), str) or not re.fullmatch(r"#[0-9a-fA-F]{6}", item[k]):
                return False
        if kind == "Card" and item.get("icon") not in ("browser", "server", "db"):
            return False
    return True


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, data):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def handle_request(self):
        try:
            with closing(sqlite3.connect(self.server.path)) as db:
                db.row_factory = sqlite3.Row
                self.route(db)
        except (ValueError, RecursionError):
            self.reply(400, {"error": "Invalid JSON or number"})
        except sqlite3.Error:
            self.reply(503, {"error": "Database unavailable"})

    do_GET = do_POST = do_PUT = do_DELETE = handle_request

    def route(self, db):
        path = urlsplit(self.path).path
        live = re.fullmatch(r"/api/live/([0-9a-f]{32})", path)
        if live and self.command == "GET":
            key = live[1]
            return self.server.rooms[key].join(self, db, key, valid_items, LIMIT)
        if self.command == "GET" and (path == "/" or re.fullmatch(r"/assets/[\w.-]+", path)):
            file = DIST / ("index.html" if path == "/" else path[1:])
            if not file.is_file():
                return self.reply(404, {"error": "Build the frontend or use npm run dev"})
            content = file.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", mimetypes.guess_type(file.name)[0] or "application/octet-stream")
            self.send_header("Content-Length", str(len(content)))
            self.end_headers()
            self.wfile.write(content)
            return
        match = re.fullmatch(r"/api/boards(?:/([0-9a-f]{32}))?", path)
        if not match:
            return self.reply(404, {"error": "Unknown route"})
        board_id = match[1]
        method = self.command
        if method == "GET":
            if not board_id:
                rows = db.execute(f"SELECT {FIELDS} FROM boards ORDER BY updated_at DESC, rowid DESC")
                return self.reply(200, [dict(row) for row in rows])
            row = db.execute("SELECT * FROM boards WHERE id=?", (board_id,)).fetchone()
            if row is None:
                return self.reply(404, {"error": "Board not found"})
            return self.reply(200, {**row, "items": json.loads(row["items"])})

        if (method == "POST") == bool(board_id):
            return self.reply(405, {"error": "Unsupported method for this route"})
        if self.headers.get_content_type() != "application/json":
            return self.reply(415, {"error": "Expected application/json"})
        length = int(self.headers.get("Content-Length", "0"))
        if not 0 < length <= LIMIT:
            return self.reply(413, {"error": "Send a board up to 5 MiB"})
        data = json.loads(self.rfile.read(length))
        if not isinstance(data, dict):
            return self.reply(400, {"error": "Expected a JSON object"})
        version = data.get("version")
        if board_id and (type(version) is not int or not 1 <= version < 2**63):
            return self.reply(400, {"error": "A positive board version is required"})
        if method != "DELETE":
            name = data.get("name")
            if not isinstance(name, str) or not 1 <= len(name.strip()) <= 50 or not valid_items(data.get("items")):
                return self.reply(400, {"error": "Invalid board name or drawing objects"})
        room = self.server.rooms[board_id]
        with room.lock:
            if room.members:
                return self.reply(409, {"error": "Live session active. Join it or save a copy."})
            self.write_board(db, board_id, method, version, data)

    def write_board(self, db, board_id, method, version, data):
        if method != "DELETE":
            name = data["name"]
            items = json.dumps(data["items"], allow_nan=False)
        # Compare and write in one statement so concurrent clients cannot both win.
        with db:
            if method == "POST":
                board_id = uuid.uuid4().hex
                result = db.execute("INSERT INTO boards(id,name,items) VALUES (?,?,?)",
                                    (board_id, name.strip(), items))
            elif method == "PUT":
                result = db.execute("""UPDATE boards SET name=?, items=?, version=version+1,
                                       updated_at=CURRENT_TIMESTAMP WHERE id=? AND version=?""",
                                    (name.strip(), items, board_id, version))
            else:
                result = db.execute("DELETE FROM boards WHERE id=? AND version=?", (board_id, version))
            row = db.execute(f"SELECT {FIELDS} FROM boards WHERE id=?", (board_id,)).fetchone()
        if not result.rowcount:
            if row is None:
                return self.reply(404, {"error": "Board not found"})
            return self.reply(409, {"error": "Board changed elsewhere. Save a copy or reopen it."})
        if method == "DELETE":
            return self.reply(200, {"deleted": board_id})
        self.reply(201 if method == "POST" else 200, dict(row))


def create_server(path=DATABASE, port=8787):
    initialize(path)
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    server.path = path
    server.rooms = defaultdict(Room)
    return server


if __name__ == "__main__":
    with create_server() as server:
        print(f"Board API at http://127.0.0.1:8787/api/boards using {server.path}", flush=True)
        server.serve_forever()
