import itertools
import re
import sys
import uuid
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from admin_panel import create_app          # noqa: E402
from admin_panel.db import DbError          # noqa: E402


class FakeDb:
    """In-memory stand-in for admin_panel.db.Supabase (same methods, same filter syntax)."""

    def __init__(self):
        self.t = {k: [] for k in ("staff", "profiles", "photos", "site_content", "site_settings", "contact_messages",
                                  "scholarship_applications", "audit_log", "public_profiles", "event_registrations", "chat_messages", "group_messages")}
        self.files, self.users, self.banned, self.seq = {}, [], set(), itertools.count(1)

    # --- filters
    @staticmethod
    def _match(row, params):
        for k, expr in params.items():
            if k in ("select", "order", "limit", "offset"):
                continue
            v = row.get(k)
            if expr.startswith("eq."):
                want = expr[3:]
                if str(v).lower() != want.lower() and not (isinstance(v, bool) and str(v).lower() == want):
                    return False
            elif expr.startswith("in."):
                if str(v) not in expr[4:-1].split(","):
                    return False
            elif expr == "not.is.null":
                if v is None:
                    return False
            else:
                raise AssertionError("unsupported filter " + expr)
        return True

    def select(self, table, params=None, order=None, limit=None, offset=None):
        rows = [dict(r) for r in self.t[table] if self._match(r, params or {})]
        return rows[:limit] if limit else rows

    def count(self, table, params=None):
        return len(self.select(table, params))

    def insert(self, table, row):
        row = dict(row)
        row.setdefault("id", str(uuid.uuid4()))
        row.setdefault("created_at", "2026-11-28T10:00:00+00:00")
        if table == "staff":
            row.setdefault("failed_attempts", 0)
            row.setdefault("locked_until", None)
            for r in self.t["staff"]:
                if r["email"].lower() == row["email"].lower() or (row["role"] == "super_admin" and r["role"] == "super_admin"):
                    raise DbError("409: duplicate key value")
        if table == "chat_messages":
            row.setdefault("seen", False)
            row["created_at"] = f"2026-11-28T10:{next(self.seq):02d}:00+00:00"
        if table == "audit_log":
            row["id"] = next(self.seq)
        if table == "site_content":
            row.setdefault("published", True)
            row.setdefault("sort", 0)
        if table in ("contact_messages", "scholarship_applications"):
            row.setdefault("handled", False)
        self.t[table].append(row)
        return dict(row)

    def upsert(self, table, row, key):
        for r in self.t[table]:
            if r[key] == row[key]:
                r.update(row)
                return dict(r)
        return self.insert(table, row)

    def update(self, table, match, values):
        out = []
        for r in self.t[table]:
            if self._match(r, {k: f"eq.{str(v).lower() if isinstance(v, bool) else v}" for k, v in match.items()}):
                r.update(values)
                out.append(dict(r))
        return out

    def delete(self, table, match):
        self.t[table] = [r for r in self.t[table] if not self._match(r, {k: f"eq.{str(v).lower() if isinstance(v, bool) else v}" for k, v in match.items()})]

    def upload(self, path, data, content_type):
        self.files[path] = (data, content_type)
        return f"https://x.supabase.co/storage/v1/object/public/media/{path}"

    def remove_files(self, paths):
        for p in paths:
            self.files.pop(p, None)

    def public_url(self, path):
        return f"https://x.supabase.co/storage/v1/object/public/media/{path}"

    def path_from_url(self, url):
        m = "/storage/v1/object/public/media/"
        return url.split(m, 1)[1] if isinstance(url, str) and m in url else None

    def list_users(self, page=1, per_page=50):
        return [dict(u, banned_until="2999-01-01T00:00:00Z" if u["id"] in self.banned else None) for u in self.users]

    def set_ban(self, uid, banned):
        (self.banned.add if banned else self.banned.discard)(uid)

    def delete_user(self, uid):
        self.users = [u for u in self.users if u["id"] != uid]
        self.t["profiles"] = [p for p in self.t["profiles"] if p["id"] != uid]


KEY = "setup-key-123"


@pytest.fixture
def db():
    return FakeDb()


@pytest.fixture
def app(db):
    return create_app(db=db, secret="test-secret", setup_key=KEY, testing=True)


class Client:
    def __init__(self, app):
        self.c = app.test_client()

    def token(self, url="/admin/login"):
        html = self.c.get(url).get_data(as_text=True)
        m = re.search(r'name="_csrf" value="([^"]+)"', html)
        return m.group(1) if m else ""

    def post(self, url, data=None, token_from=None, **kw):
        data = dict(data or {})
        data.setdefault("_csrf", self.token(token_from or "/admin/login") if self.c.get("/admin/login").status_code == 200 else self.token("/admin/"))
        return self.c.post(url, data=data, **kw)

    def get(self, url, **kw):
        return self.c.get(url, **kw)


@pytest.fixture
def make_client(app):
    return lambda: Client(app)


def post(cl, url, data=None, page="/admin/", **kw):
    """POST with the CSRF token taken from `page` (any page rendered for this session)."""
    data = dict(data or {})
    data["_csrf"] = cl.token(page)
    return cl.c.post(url, data=data, **kw)


@pytest.fixture
def super_client(make_client, db):
    cl = make_client()
    r = post(cl, "/admin/setup", {"setup_key": KEY, "name": "সুপার", "email": "super@x.com", "password": "Strong-pass-1", "password2": "Strong-pass-1"}, page="/admin/setup")
    assert r.status_code == 302, r.get_data(as_text=True)[:300]
    r = post(cl, "/admin/login", {"email": "super@x.com", "password": "Strong-pass-1"}, page="/admin/login")
    assert r.status_code == 302
    return cl


@pytest.fixture
def admin_client(super_client, make_client, db):
    """An approved ordinary admin."""
    cl = make_client()
    r = post(cl, "/admin/register", {"name": "এডমিন", "email": "ad@x.com", "password": "Another-pass-2", "password2": "Another-pass-2"}, page="/admin/register")
    assert r.status_code == 200
    sid = [s for s in db.t["staff"] if s["email"] == "ad@x.com"][0]["id"]
    assert post(super_client, f"/admin/staff/{sid}/approve", page="/admin/staff").status_code == 302
    assert post(cl, "/admin/login", {"email": "ad@x.com", "password": "Another-pass-2"}, page="/admin/login").status_code == 302
    return cl
