"""Thin Supabase client for the admin panel (PostgREST + Storage + Auth admin API over plain HTTP).

It authenticates with the service_role key, which bypasses row-level security. That key must only ever
come from an environment variable on the server — never from code or from the website."""
import requests


class DbError(Exception):
    """The database or storage refused a request."""


class Supabase:
    def __init__(self, url, service_key, bucket="media", timeout=12):
        self.url = url.rstrip("/")
        self.bucket = bucket
        self.timeout = timeout
        self.s = requests.Session()
        self.s.headers.update({"apikey": service_key, "Authorization": f"Bearer {service_key}"})

    # ---------- helpers ----------
    def _call(self, method, path, **kw):
        try:
            r = self.s.request(method, self.url + path, timeout=self.timeout, **kw)
        except requests.RequestException as e:                       # network trouble
            raise DbError(f"সার্ভারের সাথে যোগাযোগ করা যায়নি ({e.__class__.__name__})") from e
        if r.status_code >= 400:
            try:
                msg = r.json().get("message") or r.json().get("msg") or r.text
            except ValueError:
                msg = r.text
            raise DbError(f"{r.status_code}: {msg}"[:300])
        return r

    # ---------- tables ----------
    def select(self, table, params=None, order=None, limit=None, offset=None):
        p = dict(params or {})
        p.setdefault("select", "*")
        if order:
            p["order"] = order
        if limit is not None:
            p["limit"] = limit
        if offset:
            p["offset"] = offset
        return self._call("GET", f"/rest/v1/{table}", params=p).json()

    def count(self, table, params=None):
        p = dict(params or {})
        p["select"] = "id"
        r = self._call("GET", f"/rest/v1/{table}", params=p, headers={"Prefer": "count=exact", "Range-Unit": "items", "Range": "0-0"})
        return int(r.headers.get("Content-Range", "*/0").split("/")[-1] or 0)

    def insert(self, table, row):
        r = self._call("POST", f"/rest/v1/{table}", json=row, headers={"Prefer": "return=representation"})
        rows = r.json()
        return rows[0] if isinstance(rows, list) and rows else rows

    def upsert(self, table, row, key):
        r = self._call("POST", f"/rest/v1/{table}", params={"on_conflict": key}, json=row,
                       headers={"Prefer": "resolution=merge-duplicates,return=representation"})
        rows = r.json()
        return rows[0] if rows else None

    def update(self, table, match, values):
        r = self._call("PATCH", f"/rest/v1/{table}", params=_eq(match), json=values, headers={"Prefer": "return=representation"})
        return r.json()

    def delete(self, table, match):
        self._call("DELETE", f"/rest/v1/{table}", params=_eq(match))

    # ---------- storage ----------
    def upload(self, path, data, content_type):
        self._call("POST", f"/storage/v1/object/{self.bucket}/{path}", data=data,
                   headers={"Content-Type": content_type, "x-upsert": "false"})
        return f"{self.url}/storage/v1/object/public/{self.bucket}/{path}"

    def remove_files(self, paths):
        if paths:
            self._call("DELETE", f"/storage/v1/object/{self.bucket}", json={"prefixes": list(paths)})

    def public_url(self, path):
        return f"{self.url}/storage/v1/object/public/{self.bucket}/{path}"

    def path_from_url(self, url):
        marker = f"/storage/v1/object/public/{self.bucket}/"
        return url.split(marker, 1)[1] if isinstance(url, str) and marker in url else None

    # ---------- member accounts (Supabase Auth admin API) ----------
    def list_users(self, page=1, per_page=50):
        d = self._call("GET", "/auth/v1/admin/users", params={"page": page, "per_page": per_page}).json()
        return d.get("users", []) if isinstance(d, dict) else d

    def set_ban(self, user_id, banned):
        self._call("PUT", f"/auth/v1/admin/users/{user_id}", json={"ban_duration": "876000h" if banned else "none"})

    def delete_user(self, user_id):
        self._call("DELETE", f"/auth/v1/admin/users/{user_id}")


def _eq(match):
    return {k: f"eq.{str(v).lower() if isinstance(v, bool) else v}" for k, v in match.items()}
