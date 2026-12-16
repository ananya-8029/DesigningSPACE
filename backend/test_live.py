import base64
import json
import os
import socket
import unittest
from . import test_server
from .transport import frame


class Client:
    """A masked browser-style client for exercising the HTTP upgrade and live protocol."""
    def __init__(self, address, board_id):
        self.socket = socket.create_connection(address, timeout=4)
        self.stream = self.socket.makefile("rb")
        key = base64.b64encode(os.urandom(16)).decode()
        headers = [f"GET /api/live/{board_id} HTTP/1.1", "Host: localhost",
                   "Origin: http://localhost:5173", "Connection: Upgrade", "Upgrade: websocket",
                   "Sec-WebSocket-Version: 13", f"Sec-WebSocket-Key: {key}", "", ""]
        self.socket.sendall("\r\n".join(headers).encode())
        assert self.stream.readline().startswith(b"HTTP/1.1 101")
        while self.stream.readline().strip():
            pass

    def send(self, message):
        data = json.dumps(message).encode()
        mask = os.urandom(4)
        header = bytearray(frame(data)[:-len(data)])
        header[1] |= 128
        self.socket.sendall(header + mask + bytes(c ^ mask[i % 4] for i, c in enumerate(data)))

    def read(self, kind):
        opcode, size = self.stream.read(2)
        assert opcode == 129
        if size >= 126:
            size = int.from_bytes(self.stream.read(2 if size == 126 else 8), "big")
        msg = json.loads(self.stream.read(size))
        assert msg["type"] == kind, msg
        return msg

    def close(self):
        self.stream.close()
        self.socket.close()


class LiveTests(unittest.TestCase):
    setUp = test_server.BoardTests.setUp
    start = test_server.BoardTests.start
    stop = test_server.BoardTests.stop
    request = test_server.BoardTests.request

    def join(self, board_id):
        client = Client(self.server.server_address, board_id)
        self.addCleanup(client.close)
        state = client.read("welcome")
        client.read("members")
        return client, state

    def test_two_editors_and_isolated_room(self):
        item = dict(self.board["items"][0], kind="Text", text="API", size=20)
        board = {"name": "Shared diagram", "items": [item]}
        key = self.request(201, "POST", body=board)["id"]
        other = self.request(201, "POST", body=board)["id"]
        a, first = self.join(key)
        b, second = self.join(key)
        c, _ = self.join(other)
        self.assertEqual(len(a.read("members")["ids"]), 2)
        self.request(409, "DELETE", key, {"version": 1})
        self.request(409, "PUT", key, {**board, "version": 1})
        a.send({"type": "cursor", "x": 23, "y": -4})
        self.assertEqual(b.read("cursor")["id"], first["you"])
        a.send({"type": "preview", "item": item})
        self.assertEqual(b.read("preview")["item"], item)
        a.send({"type": "preview", "item": None})
        self.assertIsNone(b.read("preview")["item"])
        for peer, fields in [(a, {"x": 90, "y": 32}), (b, {"text": "Gateway"})]:
            peer.send({"type": "edit", "change": {"kind": "patch", "id": item["id"], "fields": fields}})
        for version in (2, 3):
            edit = a.read("edit")
            self.assertEqual(edit, b.read("edit"))
            self.assertEqual(edit["version"], version)
        c.send({"type": "ping"})
        c.read("pong")
        self.assertEqual(self.request(200, "GET", other)["version"], 1)
        b.close()
        self.assertEqual(a.read("members")["ids"], [first["you"]])
        b, snapshot = self.join(key)
        a.read("members")
        self.assertEqual(snapshot["items"], [{**item, "x": 90, "y": 32, "text": "Gateway"}])
        stroke = dict(self.board["items"][0], id="new", d="M0 0" + "L1 2" * 17000)
        for change in [{"kind": "add", "id": "new", "item": stroke},
                       {"kind": "rename", "name": "Final"}, {"kind": "remove", "id": "new"}]:
            a.send({"type": "edit", "change": change})
            self.assertEqual(a.read("edit"), b.read("edit"))
        a.send({"type": "edit", "change": {"kind": "patch", "id": "new", "fields": {"x": 99}}})
        a.read("rejected")
        saved = self.request(200, "GET", key)
        self.assertEqual(saved["version"], 6)
        self.assertEqual(saved["items"], snapshot["items"])
        self.assertEqual(saved["name"], "Final")
