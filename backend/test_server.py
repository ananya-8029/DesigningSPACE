import json
import tempfile
import unittest
from http.client import HTTPConnection
from pathlib import Path
from threading import Thread

from backend.server import create_server


class BoardTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "test.db"
        self.start()
        self.addCleanup(self.stop)
        self.board = {"name": "Design", "items": [
            {"id": "stroke", "kind": "Pen", "x": 5, "y": 3, "width": 2,
             "color": "#252633", "d": "M0 0L5 6"}
        ]}

    def start(self):
        self.server = create_server(self.path, 0)
        self.thread = Thread(target=self.server.serve_forever, args=(0.02,))
        self.thread.start()

    def stop(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()

    def request(self, status, method="GET", board_id="", body=None):
        conn = HTTPConnection(*self.server.server_address, timeout=3)
        try:
            path = "/api/boards" + ("/" + board_id if board_id else "")
            conn.request(method, path, json.dumps(body), {"Content-Type": "application/json"})
            response = conn.getresponse()
            data = json.loads(response.read())
            self.assertEqual(response.status, status, data)
            return data
        finally:
            conn.close()

    def test_lifecycle(self):
        entry = self.request(201, "POST", body=self.board)
        key = entry["id"]
        self.assertEqual(self.request(200), [entry])
        self.stop()
        self.start()
        self.assertEqual(self.request(200, "GET", key)["items"], self.board["items"])
        update = {**self.board, "name": "V2", "version": 1}
        self.assertEqual(self.request(200, "PUT", key, update)["version"], 2)
        self.request(409, "PUT", key, {**update, "name": "stale"})
        self.request(409, "DELETE", key, {"version": 1})
        self.assertEqual(self.request(200, "GET", key)["name"], "V2")
        self.request(200, "DELETE", key, {"version": 2})
        self.request(404, "GET", key)
        self.assertEqual(self.request(200), [])

    def test_invalid_input(self):
        for data in [{"name": " "}, {"items": [None]}, {"items": self.board["items"] * 2}]:
            self.request(400, "POST", body={**self.board, **data})
        self.assertEqual(self.request(200), [])
