import hmac
import re
import secrets
from datetime import datetime, timedelta, timezone
from functools import wraps

from flask import abort, g, redirect, request, session, url_for
from werkzeug.security import check_password_hash, generate_password_hash

MAX_FAILS = 5
LOCK_MINUTES = 15
MIN_PASSWORD = 10
EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]{1,255}\.[^@\s]{2,}$")
# a throw-away hash, so a login for an unknown email costs the same time as a real one
_DUMMY = generate_password_hash("not-a-real-password", method="pbkdf2:sha256:600000")


def now():
    return datetime.now(timezone.utc)


def iso(dt):
    return dt.isoformat()


def parse_ts(v):
    if not v:
        return None
    try:
        return datetime.fromisoformat(str(v).replace("Z", "+00:00"))
    except ValueError:
        return None


def hash_password(pw):
    return generate_password_hash(pw, method="pbkdf2:sha256:600000")


def verify_password(stored, pw):
    return check_password_hash(stored if stored else _DUMMY, pw)


def password_problem(pw, email=""):
    if len(pw) < MIN_PASSWORD:
        return f"পাসওয়ার্ড অন্তত {MIN_PASSWORD} অক্ষরের হতে হবে।"
    if pw.lower() == (email or "").lower() or pw.isdigit() or pw.isalpha():
        return "পাসওয়ার্ডে অক্ষর ও সংখ্যা দুটোই রাখুন।"
    return None


def same_secret(a, b):
    return hmac.compare_digest(str(a).encode(), str(b).encode())


def fingerprint(staff):
    """Changes whenever the password changes, so old sessions stop working."""
    return (staff.get("password_hash") or "")[-12:]


# ---------- CSRF ----------
def csrf_token():
    if "csrf" not in session:
        session["csrf"] = secrets.token_urlsafe(32)
    return session["csrf"]


def check_csrf():
    sent = request.form.get("_csrf", "")
    if not sent or not same_secret(sent, session.get("csrf", "")):
        abort(400, "অনুরোধটি যাচাই করা যায়নি। পাতাটি রিফ্রেশ করে আবার চেষ্টা করুন।")


# ---------- who is signed in ----------
def current_staff(db):
    sid = session.get("sid")
    if not sid:
        return None
    rows = db.select("staff", {"id": f"eq.{sid}"}, limit=1)
    st = rows[0] if rows else None
    if not st or st["status"] != "active" or session.get("fp") != fingerprint(st):
        session.clear()
        return None
    return st


def login_required(view):
    @wraps(view)
    def wrapped(*a, **kw):
        if not g.staff:
            return redirect(url_for("admin.login", next=request.full_path.rstrip("?")))
        return view(*a, **kw)
    return wrapped


def super_required(view):
    @wraps(view)
    @login_required
    def wrapped(*a, **kw):
        if g.staff["role"] != "super_admin":
            abort(403)
        return view(*a, **kw)
    return wrapped


def safe_next(n):
    return n if isinstance(n, str) and re.fullmatch(r"/admin(/[\w\-/.]*)?(\?[\w=&%.\-]*)?", n) else None


def locked(staff):
    until = parse_ts(staff.get("locked_until"))
    return until is not None and until > now()


def locked_minutes(staff):
    until = parse_ts(staff.get("locked_until"))
    return max(1, int((until - now()).total_seconds() // 60) + 1) if until else 0


def lock_after_fail(staff, db):
    fails = int(staff.get("failed_attempts") or 0) + 1
    vals = {"failed_attempts": fails}
    if fails >= MAX_FAILS:
        vals = {"failed_attempts": 0, "locked_until": iso(now() + timedelta(minutes=LOCK_MINUTES))}
    db.update("staff", {"id": staff["id"]}, vals)
