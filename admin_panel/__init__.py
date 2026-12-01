"""মজাস অ্যালামনাই — অ্যাডমিন প্যানেল (Flask). Served at /admin; see DEPLOY.md."""
import os
import secrets
from datetime import timedelta
from pathlib import Path

from flask import Flask, g, render_template, request, session

from .db import DbError, Supabase

HERE = Path(__file__).parent
REQUIRED = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "FLASK_SECRET_KEY"]


def create_app(db=None, secret=None, setup_key=None, testing=False):
    app = Flask(__name__, static_folder=None, template_folder=str(HERE / "templates"))
    missing = [k for k in REQUIRED if not os.environ.get(k)] if db is None else []
    if db is None and not missing:
        db = Supabase(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_ROLE_KEY"], os.environ.get("STORAGE_BUCKET", "media"))
    app.config.update(
        SECRET_KEY=secret or os.environ.get("FLASK_SECRET_KEY") or secrets.token_hex(32),
        SETUP_KEY=setup_key if setup_key is not None else os.environ.get("ADMIN_SETUP_KEY", ""),
        SESSION_COOKIE_NAME="mzs_admin",
        SESSION_COOKIE_PATH="/admin",
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        SESSION_COOKIE_SECURE=not testing and os.environ.get("ADMIN_DEV") != "1",   # ADMIN_DEV=1 only for http://localhost
        PERMANENT_SESSION_LIFETIME=timedelta(hours=8),
        MAX_CONTENT_LENGTH=int(4.4 * 1024 * 1024),
        TESTING=testing,
        MISSING=missing,
    )
    app.db = db
    app.css = (HERE / "admin.css").read_text(encoding="utf-8")

    from .views import bp
    app.register_blueprint(bp)

    @app.errorhandler(DbError)
    def db_error(e):
        return render_template("error.html", code=503, title="ডেটাবেস সমস্যা", text=str(e)), 503

    @app.errorhandler(400)
    @app.errorhandler(403)
    @app.errorhandler(404)
    @app.errorhandler(413)
    def http_error(e):
        texts = {400: "অনুরোধটি ঠিক নয়।", 403: "এই পাতা দেখার অনুমতি আপনার নেই।", 404: "পাতাটি পাওয়া যায়নি।", 413: "ফাইলটি অনেক বড় (সর্বোচ্চ ৪ মেগাবাইট)।"}
        desc = getattr(e, "description", "") if e.code == 400 else ""
        return render_template("error.html", code=e.code, title=getattr(e, "name", "ত্রুটি"), text=desc or texts.get(e.code, "")), e.code

    @app.after_request
    def headers(resp):
        nonce = getattr(g, "nonce", "")
        resp.headers["X-Frame-Options"] = "DENY"
        resp.headers["X-Content-Type-Options"] = "nosniff"
        resp.headers["Referrer-Policy"] = "same-origin"
        resp.headers["Cache-Control"] = "no-store"
        resp.headers["Content-Security-Policy"] = (
            f"default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-{nonce}'; img-src 'self' data: https:; "
            "connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'")
        return resp

    return app
