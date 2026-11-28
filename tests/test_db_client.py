"""admin_panel.db.Supabase against a tiny local HTTP server that records what it receives."""
import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

from admin_panel.db import DbError, Supabase

SEEN = []
REPLY = {"body": b"[]", "status": 200, "headers": {}}


class H(BaseHTTPRequestHandler):
    def _go(self):
        n = int(self.headers.get("Content-Length") or 0)
        SEEN.append({"m": self.command, "path": self.path, "h": dict(self.headers), "body": self.rfile.read(n)})
        self.send_response(REPLY["status"])
        for k, v in REPLY["headers"].items():
            self.send_header(k, v)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(REPLY["body"])

    do_GET = do_POST = do_PATCH = do_DELETE = do_PUT = _go

    def log_message(self, *a):
        pass


@pytest.fixture(scope="module")
def sb():
    srv = HTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield Supabase(f"http://127.0.0.1:{srv.server_port}", "SERVICE-KEY")
    srv.shutdown()


def last():
    return SEEN[-1]


def reply(body=b"[]", status=200, headers=None):
    REPLY.update(body=body if isinstance(body, bytes) else json.dumps(body).encode(), status=status, headers=headers or {})


def test_select_sends_key_filters_and_order(sb):
    reply([{"id": "1"}])
    assert sb.select("profiles", {"status": "eq.pending"}, order="submitted_at.desc", limit=5) == [{"id": "1"}]
    r = last()
    assert r["m"] == "GET" and r["path"].startswith("/rest/v1/profiles?")
    assert "status=eq.pending" in r["path"] and "order=submitted_at.desc" in r["path"] and "limit=5" in r["path"] and "select=%2A" in r["path"]
    assert r["h"]["apikey"] == "SERVICE-KEY" and r["h"]["Authorization"] == "Bearer SERVICE-KEY"


def test_count_reads_content_range(sb):
    reply([], headers={"Content-Range": "0-0/42"})
    assert sb.count("photos", {"status": "eq.pending"}) == 42
    assert "Count" not in last()["h"] and last()["h"]["Prefer"] == "count=exact"
    reply([], headers={"Content-Range": "*/0"})
    assert sb.count("photos") == 0


def test_insert_update_delete_upsert(sb):
    reply([{"id": "9", "a": 1}])
    assert sb.insert("site_content", {"a": 1}) == {"id": "9", "a": 1}
    assert last()["m"] == "POST" and json.loads(last()["body"]) == {"a": 1} and last()["h"]["Prefer"] == "return=representation"
    reply([{"id": "9"}])
    sb.update("staff", {"id": "9"}, {"status": "active"})
    assert last()["m"] == "PATCH" and "id=eq.9" in last()["path"] and json.loads(last()["body"]) == {"status": "active"}
    reply(b"")
    sb.delete("staff", {"id": "9"})
    assert last()["m"] == "DELETE" and "id=eq.9" in last()["path"]
    reply([{"key": "fund"}])
    sb.upsert("site_settings", {"key": "fund", "value": {}}, "key")
    assert "on_conflict=key" in last()["path"] and "merge-duplicates" in last()["h"]["Prefer"]


def test_storage_and_auth_admin_calls(sb):
    reply(b"{}")
    url = sb.upload("admin/x/a.png", b"PNGDATA", "image/png")
    assert url.endswith("/storage/v1/object/public/media/admin/x/a.png")
    assert last()["path"] == "/storage/v1/object/media/admin/x/a.png" and last()["body"] == b"PNGDATA" and last()["h"]["Content-Type"] == "image/png"
    sb.remove_files(["admin/x/a.png"])
    assert last()["m"] == "DELETE" and json.loads(last()["body"]) == {"prefixes": ["admin/x/a.png"]}
    assert sb.path_from_url(url) == "admin/x/a.png" and sb.path_from_url("https://other/x.png") is None
    reply({"users": [{"id": "u1"}]})
    assert sb.list_users(2, 50) == [{"id": "u1"}] and "page=2" in last()["path"] and last()["path"].startswith("/auth/v1/admin/users")
    reply(b"{}")
    sb.set_ban("u1", True)
    assert last()["m"] == "PUT" and json.loads(last()["body"]) == {"ban_duration": "876000h"}
    sb.set_ban("u1", False)
    assert json.loads(last()["body"]) == {"ban_duration": "none"}
    sb.delete_user("u1")
    assert last()["m"] == "DELETE" and last()["path"] == "/auth/v1/admin/users/u1"


def test_errors_become_dberror(sb):
    reply({"message": "duplicate key"}, status=409)
    with pytest.raises(DbError, match="409"):
        sb.insert("staff", {})
    reply(b"nope", status=500)
    with pytest.raises(DbError):
        sb.select("staff")
