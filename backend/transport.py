"""Small local WebSocket transport for browser text messages."""
import base64
import hashlib
import json
from urllib.parse import urlsplit

MAX_MESSAGE = 6 * 1024 * 1024


def upgrade(handler):
    headers = handler.headers
    origin = urlsplit(headers.get("Origin", ""))
    key = headers.get("Sec-WebSocket-Key", "")
    if (origin.hostname not in {"localhost", "127.0.0.1", "::1"}
            or origin.scheme not in {"http", "https"}
            or headers.get("Upgrade", "").lower() != "websocket"
            or headers.get("Sec-WebSocket-Version") != "13"
            or len(base64.b64decode(key, validate=True)) != 16):
        handler.reply(403, {"error": "Local WebSocket required"})
        return False
    salt = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
    accept = base64.b64encode(hashlib.sha1((key + salt).encode()).digest())
    handler.protocol_version = "HTTP/1.1"
    handler.close_connection = True
    handler.send_response(101)
    handler.send_header("Upgrade", "websocket")
    handler.send_header("Connection", "Upgrade")
    handler.send_header("Sec-WebSocket-Accept", accept.decode())
    handler.end_headers()
    handler.connection.settimeout(60)
    return True


def frame(payload, opcode=1):
    size = len(payload)
    length = (bytes([size]) if size < 126 else
              b"\x7e" + size.to_bytes(2, "big") if size < 65536 else
              b"\x7f" + size.to_bytes(8, "big"))
    return bytes([128 | opcode]) + length + payload


def messages(stream, send):
    def read(n):
        data = stream.read(n)
        if len(data) != n:
            raise EOFError
        return data

    parts = None
    while True:
        first, second = read(2)
        final, opcode = first & 128, first & 15
        size = second & 127
        if not second & 128 or first & 112 or (opcode >= 8 and (not final or size > 125)):
            raise ValueError("Invalid frame")
        if size >= 126:
            size = int.from_bytes(read(2 if size == 126 else 8), "big")
        if size > MAX_MESSAGE:
            raise ValueError("Message too large")
        mask = read(4)
        data = bytes(c ^ mask[i % 4] for i, c in enumerate(read(size)))
        if opcode == 8:
            send(frame(b"", 8))
            return
        if opcode == 9:
            send(frame(data, 10))
            continue
        if opcode == 10:
            continue
        if opcode == 1 and parts is None:
            parts = bytearray()
        elif opcode != 0 or parts is None:
            raise ValueError("Expected text frame")
        if len(parts) + size > MAX_MESSAGE:
            raise ValueError("Message too large")
        parts.extend(data)
        if final:
            message = json.loads(parts.decode("utf8"))
            parts = None
            if not isinstance(message, dict):
                raise ValueError("Expected object")
            yield message
