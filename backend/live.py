"""One ordered stream per board. Only durable edits increment its version."""
import json
import socket
import threading
import uuid

from .transport import frame, messages, upgrade


def packet(message):
    return frame(json.dumps(message, separators=(",", ":"), allow_nan=False).encode())


def apply_change(board, change):
    """An edit targets one object, or the board name. Never recreate deleted objects on move."""
    if not isinstance(change, dict):
        raise ValueError
    kind = change.get("kind")
    items = board["items"]
    if kind == "rename":
        name = change.get("name")
        if not isinstance(name, str) or not 1 <= len(name.strip()) <= 50:
            raise ValueError
        return name, items

    key = change.get("id")
    index = next((i for i, item in enumerate(items) if item["id"] == key), None)
    if kind == "add" and index is None:
        item = change.get("item")
        if not isinstance(item, dict) or item.get("id") != key:
            raise ValueError
        return board["name"], items + [item]
    if index is None:
        raise ValueError
    updated = items.copy()
    if kind == "remove":
        updated.pop(index)
    elif kind == "patch":
        fields = change.get("fields")
        if not isinstance(fields, dict) or not fields or fields.keys() - {"x", "y", "color", "width", "text"}:
            raise ValueError
        if "text" in fields and items[index]["kind"] not in ("Text", "Card"):
            raise ValueError
        updated[index] = {**items[index], **fields}
    else:
        raise ValueError
    return board["name"], updated


class Room:
    def __init__(self):
        self.lock = threading.RLock()
        self.members = {}

    def broadcast(self, message, skip=None):
        data = packet(message)
        for key, peer in list(self.members.items()):
            if key != skip:
                try:
                    peer.sendall(data)
                except OSError:
                    self.members.pop(key, None)

    def join(self, handler, db, board_id, validate, limit):
        if not upgrade(handler):
            return
        key = uuid.uuid4().hex[:8]
        peer = handler.connection

        def send(data):
            with self.lock:
                peer.sendall(data)

        try:
            with self.lock:
                row = db.execute("SELECT * FROM boards WHERE id=?", (board_id,)).fetchone()
                if not row:
                    send(packet({"type": "missing"}))
                    return
                self.members[key] = peer
                send(packet({"type": "welcome", "you": key, "name": row["name"],
                             "items": json.loads(row["items"]), "version": row["version"]}))
                self.broadcast({"type": "members", "ids": list(self.members)})
            for msg in messages(handler.rfile, send):
                with self.lock:
                    if key not in self.members:
                        return
                    if msg.get("type") == "ping":
                        send(packet({"type": "pong"}))
                    elif msg.get("type") == "cursor":
                        x, y = msg.get("x"), msg.get("y")
                        if all(type(v) in (float, int) and abs(v) < 1e10 for v in (x, y)):
                            self.broadcast({"type": "cursor", "id": key, "x": x, "y": y}, key)
                    elif msg.get("type") == "preview":
                        item = msg.get("item")
                        if item is None or (isinstance(item, dict) and validate([item])
                                            and len(json.dumps(item)) <= 32768):
                            self.broadcast({"type": "preview", "id": key, "item": item}, key)
                    elif msg.get("type") == "edit":
                        row = db.execute("SELECT * FROM boards WHERE id=?", (board_id,)).fetchone()
                        board = {**row, "items": json.loads(row["items"])}
                        try:
                            name, items = apply_change(board, msg.get("change"))
                            if not validate(items):
                                raise ValueError
                            encoded = json.dumps(items, allow_nan=False, separators=(",", ":"))
                            if len(encoded) > limit:
                                raise ValueError
                            name.encode("utf8")
                        except ValueError:
                            send(packet({"type": "rejected"}))
                            continue
                        with db:
                            db.execute("""UPDATE boards SET name=?, items=?, version=version+1,
                                          updated_at=CURRENT_TIMESTAMP WHERE id=?""", (name, encoded, board_id))
                        self.broadcast({"type": "edit", "from": key, "change": msg["change"],
                                        "version": row["version"]+1})
        except (EOFError, OSError, ValueError, RecursionError):
            pass
        finally:
            with self.lock:
                self.members.pop(key, None)
                self.broadcast({"type": "members", "ids": list(self.members)})
            try:
                peer.shutdown(socket.SHUT_RDWR)
            except OSError:
                pass
