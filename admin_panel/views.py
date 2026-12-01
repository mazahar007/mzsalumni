import csv
import io
import re
import uuid

from flask import (Blueprint, Response, abort, current_app, flash, g, redirect, render_template, request, session, url_for)

from . import security as sec
from .content import KINDS, ORDER, FILE_TYPES, IMAGE_TYPES, parse_form, store_upload, summary, used_files
from .db import DbError
from .sample import SAMPLE, SETTINGS

bp = Blueprint("admin", __name__, url_prefix="/admin")
UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
# never copied into the public copy of a profile
PRIVATE_FIELDS = ["photoSrc", "photoOriginal", "coverSrc", "reviewState", "reviewId", "reviewKey", "createdAt", "status", "dob", "blood", "news"]


def db():
    return current_app.db


def uid_or_404(v):
    if not UUID.match(v or ""):
        abort(404)
    return v


def log(action, detail=""):
    try:
        db().insert("audit_log", {"staff_id": g.staff["id"] if g.get("staff") else None, "staff_name": g.staff["name"] if g.get("staff") else "", "action": action, "detail": detail[:300]})
    except DbError:
        pass                                   # a failed log line must not undo the work itself


# ------------------------------------------------------------------ request lifecycle
@bp.before_request
def before():
    import secrets
    g.nonce = secrets.token_urlsafe(12)
    g.staff = None
    if current_app.config["MISSING"]:
        return render_template("error.html", code=500, title="সেটআপ বাকি",
                               text="এই এনভায়রনমেন্ট ভেরিয়েবলগুলো Vercel-এ দেওয়া হয়নি: " + ", ".join(current_app.config["MISSING"])), 500
    g.staff = sec.current_staff(db())
    if request.method == "POST":
        sec.check_csrf()


@bp.app_context_processor
def inject():
    return {"csrf_token": sec.csrf_token, "nonce": getattr(g, "nonce", ""), "staff": getattr(g, "staff", None), "css": current_app.css, "KINDS": KINDS}


def super_exists():
    return db().count("staff", {"role": "eq.super_admin"}) > 0


# ------------------------------------------------------------------ sign in / up
@bp.route("/setup", methods=["GET", "POST"])
def setup():
    """Create the one super admin. Works only while none exists and only with ADMIN_SETUP_KEY."""
    key = current_app.config["SETUP_KEY"]
    if super_exists() or not key:
        abort(404)
    if request.method == "POST":
        f = request.form
        name, email, pw = f.get("name", "").strip(), f.get("email", "").strip().lower(), f.get("password", "")
        problem = (None if sec.same_secret(f.get("setup_key", ""), key) else "সেটআপ কী ঠিক নয়।") \
            or (None if 2 <= len(name) <= 80 else "নাম লিখুন।") \
            or (None if sec.EMAIL_RE.match(email) else "ইমেইল ঠিক নয়।") \
            or sec.password_problem(pw, email) \
            or (None if pw == f.get("password2", "") else "দুই বার একই পাসওয়ার্ড দিন।")
        if problem:
            flash(problem, "err")
        else:
            now = sec.iso(sec.now())
            try:
                db().insert("staff", {"name": name, "email": email, "password_hash": sec.hash_password(pw), "role": "super_admin", "status": "active", "approved_at": now})
            except DbError:
                abort(404)                      # someone else won the race (unique index)
            flash("সুপার এডমিন তৈরি হয়েছে। এবার লগইন করুন।", "ok")
            return redirect(url_for("admin.login"))
    return render_template("setup.html")


@bp.route("/login", methods=["GET", "POST"])
def login():
    if g.staff:
        return redirect(url_for("admin.index"))
    if request.method == "POST":
        email, pw = request.form.get("email", "").strip().lower(), request.form.get("password", "")
        rows = db().select("staff", {"email": f"eq.{email}"}, limit=1) if sec.EMAIL_RE.match(email) else []
        st = rows[0] if rows else None
        if st and sec.locked(st):
            flash(f"অনেকবার ভুল হয়েছে। {sec.locked_minutes(st)} মিনিট পরে আবার চেষ্টা করুন।", "err")
        else:
            ok = sec.verify_password(st["password_hash"] if st else None, pw)
            if not st or not ok:
                if st:
                    sec.lock_after_fail(st, db())
                flash("ইমেইল বা পাসওয়ার্ড ঠিক নয়।", "err")
            elif st["status"] == "pending":
                flash("আপনার অ্যাকাউন্ট এখনো অনুমোদন পায়নি। সুপার এডমিন অনুমোদন দিলে লগইন করতে পারবেন।", "warn")
            elif st["status"] == "suspended":
                flash("আপনার অ্যাকাউন্ট স্থগিত করা আছে।", "err")
            else:
                db().update("staff", {"id": st["id"]}, {"failed_attempts": 0, "locked_until": None, "last_login": sec.iso(sec.now())})
                session.clear()
                session.permanent = True
                session["sid"], session["fp"] = st["id"], sec.fingerprint(st)
                g.staff = st
                log("login")
                return redirect(sec.safe_next(request.args.get("next")) or url_for("admin.index"))
    return render_template("login.html", can_setup=bool(current_app.config["SETUP_KEY"]) and not super_exists())


@bp.route("/register", methods=["GET", "POST"])
def register():
    if g.staff:
        return redirect(url_for("admin.index"))
    if request.method == "POST":
        f = request.form
        name, email, pw = f.get("name", "").strip(), f.get("email", "").strip().lower(), f.get("password", "")
        problem = (None if not f.get("website") else "ত্রুটি।") \
            or (None if 2 <= len(name) <= 80 else "নাম লিখুন।") \
            or (None if sec.EMAIL_RE.match(email) else "ইমেইল ঠিক নয়।") \
            or sec.password_problem(pw, email) \
            or (None if pw == f.get("password2", "") else "দুই বার একই পাসওয়ার্ড দিন।")
        if not problem and db().count("staff", {"status": "eq.pending"}) >= 50:
            problem = "এখন নতুন আবেদন নেওয়া যাচ্ছে না। পরে চেষ্টা করুন।"
        if not problem and db().select("staff", {"email": f"eq.{email}"}, limit=1):
            problem = "এই ইমেইল দিয়ে আগেই আবেদন করা হয়েছে।"
        if problem:
            flash(problem, "err")
        else:
            db().insert("staff", {"name": name, "email": email, "password_hash": sec.hash_password(pw), "role": "admin", "status": "pending"})
            return render_template("registered.html")
    return render_template("register.html")


@bp.post("/logout")
def logout():
    if g.staff:
        log("logout")
    session.clear()
    return redirect(url_for("admin.login"))


# ------------------------------------------------------------------ dashboard
@bp.route("/", strict_slashes=False)
@sec.login_required
def index():
    d = db()
    counts = {"profiles": d.count("profiles", {"status": "eq.pending"}), "photos": d.count("photos", {"status": "eq.pending"}),
              "messages": d.count("contact_messages", {"handled": "eq.false"}), "apps": d.count("scholarship_applications", {"handled": "eq.false"}),
              "staff": d.count("staff", {"status": "eq.pending"}) if g.staff["role"] == "super_admin" else 0,
              "published": d.count("profiles", {"published": "not.is.null"}),
              "chat": d.count("chat_messages", {"sender": "eq.member", "seen": "eq.false"})}
    return render_template("dashboard.html", counts=counts, nav="home")


# ------------------------------------------------------------------ member profiles
def _name(row):
    d = row.get("submitted") or row.get("draft") or row.get("published") or {}
    return d.get("name") or "(নাম নেই)"


@bp.route("/profiles")
@sec.login_required
def profiles():
    status = request.args.get("status", "pending")
    params = {"select": "id,status,draft,submitted,published,submitted_at,approved_at,review_note"}
    if status in ("pending", "approved", "rejected", "draft"):
        params["status"] = f"eq.{status}"
    rows = db().select("profiles", params, order="submitted_at.desc.nullslast,draft_updated_at.desc", limit=500)
    items = [{"id": r["id"], "name": _name(r), "status": r["status"], "d": r.get("submitted") or r.get("draft") or r.get("published") or {}, "at": r.get("submitted_at") or r.get("approved_at")} for r in rows]
    q, batch = request.args.get("q", "").strip().lower(), request.args.get("batch", "").strip()
    if q:
        items = [i for i in items if q in " ".join(str(i["d"].get(k, "")) for k in ("name", "prof", "city", "org", "email", "phone")).lower()]
    if batch:
        items = [i for i in items if str(i["d"].get("batch", "")) == batch]
    return render_template("profiles.html", items=items[:150], status=status, q=request.args.get("q", ""), batch=batch, nav="profiles")


@bp.route("/profiles/<pid>")
@sec.login_required
def profile(pid):
    rows = db().select("profiles", {"id": f"eq.{uid_or_404(pid)}"}, limit=1)
    if not rows:
        abort(404)
    r = rows[0]
    show = r.get("submitted") or r.get("draft") or {}
    return render_template("profile.html", r=r, d=show, pub=r.get("published"), name=_name(r), nav="profiles")


def publish_copy(s):
    out = {k: v for k, v in s.items() if k not in PRIVATE_FIELDS and v is not None}
    if not out.get("showPhone"):
        out.pop("phone", None)
    if not out.get("showEmail"):
        out.pop("email", None)
    return out


@bp.post("/profiles/<pid>/<action>")
@sec.login_required
def profile_action(pid, action):
    pid = uid_or_404(pid)
    rows = db().select("profiles", {"id": f"eq.{pid}"}, limit=1)
    if not rows:
        abort(404)
    r = rows[0]
    now = sec.iso(sec.now())
    if action == "approve":
        if not r.get("submitted"):
            flash("জমা পড়া কিছু নেই।", "err")
        else:
            db().update("profiles", {"id": pid}, {"published": publish_copy(r["submitted"]), "status": "approved", "approved_at": now, "submitted": None, "review_note": None})
            log("profile.approve", _name(r))
            flash("প্রোফাইল অনুমোদিত — ডিরেক্টরিতে প্রকাশ হয়েছে।", "ok")
    elif action == "reject":
        note = request.form.get("note", "").strip()[:300]
        db().update("profiles", {"id": pid}, {"submitted": None, "status": "approved" if r.get("published") else "rejected", "review_note": note or None})
        log("profile.reject", f"{_name(r)} — {note}")
        flash("প্রোফাইল ফেরত পাঠানো হয়েছে।", "ok")
    elif action == "unpublish":
        db().update("profiles", {"id": pid}, {"published": None, "approved_at": None, "status": "draft"})
        log("profile.unpublish", _name(r))
        flash("প্রোফাইল ডিরেক্টরি থেকে নামানো হয়েছে।", "ok")
    else:
        abort(404)
    return redirect(request.form.get("back") if (request.form.get("back") or "").startswith("/admin/profiles") else url_for("admin.profiles"))


# ------------------------------------------------------------------ gallery photos
@bp.route("/photos")
@sec.login_required
def photos():
    status = request.args.get("status", "pending")
    params = {"status": f"eq.{status}"} if status in ("pending", "approved") else {}
    batch, cat = request.args.get("batch", "").strip(), request.args.get("category", "").strip()
    if re.fullmatch(r"\d{4}", batch):
        params["batch"] = f"eq.{batch}"
    if cat in _cats():
        params["category"] = f"eq.{cat}"
    rows = db().select("photos", params, order="created_at.desc", limit=120)
    return render_template("photos.html", rows=rows, status=status, batch=batch, cat=cat, nav="photos", cats=_cats())


def _cats():
    return ["ক্লাসরুম", "খেলার মাঠ", "বিদায় অনুষ্ঠান", "পুনর্মিলনী", "বিজ্ঞান মেলা", "বার্ষিক ক্রীড়া", "সাংস্কৃতিক সন্ধ্যা", "শিক্ষা সফর"]


@bp.post("/photos/<pid>/<action>")
@sec.login_required
def photo_action(pid, action):
    pid = uid_or_404(pid)
    rows = db().select("photos", {"id": f"eq.{pid}"}, limit=1)
    if not rows:
        abort(404)
    p = rows[0]
    if action == "approve":
        db().update("photos", {"id": pid}, {"status": "approved", "approved_at": sec.iso(sec.now())})
        log("photo.approve", f"{p['name']} · {p['batch']}")
        flash("ছবি অনুমোদিত — গ্যালারিতে যুক্ত হয়েছে।", "ok")
    elif action == "delete":
        if p.get("path"):
            try:
                db().remove_files([p["path"]])
            except DbError:
                pass
        db().delete("photos", {"id": pid})
        log("photo.delete", f"{p['name']} · {p['batch']}")
        flash("ছবি মুছে ফেলা হয়েছে।", "ok")
    else:
        abort(404)
    return redirect(url_for("admin.photos", status=request.form.get("status", "pending")))


@bp.post("/photos/add")
@sec.login_required
def photo_add():
    f = request.form
    fs = request.files.get("file")
    batch = f.get("batch", "")
    if not (fs and fs.filename) or not re.fullmatch(r"\d{4}", batch) or not 1940 <= int(batch) <= 2100 or f.get("category") not in _cats() or not f.get("name", "").strip():
        flash("নাম, ব্যাচ, ক্যাটাগরি আর ছবি — সবগুলো দিন।", "err")
        return redirect(url_for("admin.photos", status="approved"))
    try:
        url = store_upload(db(), "media", "admin/gallery", fs, IMAGE_TYPES)
    except ValueError as e:
        flash(str(e), "err")
        return redirect(url_for("admin.photos", status="approved"))
    db().insert("photos", {"user_id": None, "name": f["name"].strip()[:80], "batch": int(batch), "category": f["category"], "caption": f.get("caption", "").strip()[:200],
                           "path": db().path_from_url(url) or url, "url": url, "status": "approved", "approved_at": sec.iso(sec.now())})
    log("photo.add", f"{f['name']} · {batch}")
    flash("ছবি গ্যালারিতে যুক্ত হয়েছে।", "ok")
    return redirect(url_for("admin.photos", status="approved"))


# ------------------------------------------------------------------ members (sign-in accounts)
@bp.route("/members")
@sec.login_required
def members():
    page = max(1, int(request.args.get("page", 1) if request.args.get("page", "1").isdigit() else 1))
    users = db().list_users(page=page, per_page=50)
    ids = ",".join(u["id"] for u in users)
    names = {}
    if ids:
        for r in db().select("profiles", {"select": "id,draft,status", "id": f"in.({ids})"}):
            names[r["id"]] = r
    rows = []
    for u in users:
        pr = names.get(u["id"], {})
        banned = bool(u.get("banned_until")) and str(u["banned_until"]) > sec.iso(sec.now())
        rows.append({"id": u["id"], "email": u.get("email") or u.get("phone") or "—", "name": (pr.get("draft") or {}).get("name", ""), "batch": (pr.get("draft") or {}).get("batch", ""),
                     "status": pr.get("status", "—"), "created": (u.get("created_at") or "")[:10], "last": (u.get("last_sign_in_at") or "")[:10], "banned": banned})
    q = request.args.get("q", "").strip().lower()
    if q:
        rows = [r for r in rows if q in f"{r['email']} {r['name']} {r['batch']}".lower()]
    return render_template("members.html", rows=rows, page=page, more=len(users) == 50, q=request.args.get("q", ""), nav="members")


@bp.post("/members/<mid>/<action>")
@sec.login_required
def member_action(mid, action):
    mid = uid_or_404(mid)
    if action == "ban":
        db().set_ban(mid, True)
        log("member.ban", mid)
        flash("সদস্যের লগইন বন্ধ করা হয়েছে।", "ok")
    elif action == "unban":
        db().set_ban(mid, False)
        log("member.unban", mid)
        flash("সদস্যের লগইন আবার চালু হয়েছে।", "ok")
    elif action == "delete":
        if g.staff["role"] != "super_admin":
            abort(403)
        db().delete_user(mid)
        log("member.delete", mid)
        flash("সদস্যের অ্যাকাউন্ট ও প্রোফাইল মুছে ফেলা হয়েছে।", "ok")
    else:
        abort(404)
    return redirect(url_for("admin.members", page=request.form.get("page", 1)))


# ------------------------------------------------------------------ content: notices, events, reports, committee …
def kind_or_404(kind):
    if kind not in KINDS:
        abort(404)
    return KINDS[kind]


@bp.route("/content/<kind>")
@sec.login_required
def content_list(kind):
    k = kind_or_404(kind)
    rows = db().select("site_content", {"kind": f"eq.{kind}"}, order=ORDER[kind], limit=300)
    regs = {}
    if kind == "event":
        for r in db().select("event_registrations", {"select": "event_id"}, limit=5000):
            regs[r["event_id"]] = regs.get(r["event_id"], 0) + 1
    items = [{"id": r["id"], "title": summary(kind, r["data"])[0], "sub": summary(kind, r["data"])[1], "published": r["published"], "sort": r["sort"], "regs": regs.get(r["id"], 0)} for r in rows]
    q = request.args.get("q", "").strip().lower()
    if q:
        items = [i for i in items if q in f"{i['title']} {i['sub']}".lower()]
    return render_template("content_list.html", kind=kind, k=k, items=items, q=request.args.get("q", ""), nav=kind)


def _profile_options():
    rows = db().select("public_profiles", {"select": "id,profile"}, limit=300)
    return [(r["id"], f"{r['profile'].get('name', '')} · ব্যাচ {r['profile'].get('batch', '')}") for r in rows]


def _form(kind, k, row=None, errors=None, form=None):
    opts = _profile_options() if any(f["type"] == "profile" for f in k["fields"]) else []
    data = row["data"] if row else {}
    return render_template("content_form.html", kind=kind, k=k, row=row, data=data, form=form, errors=errors or [], profiles=opts, nav=kind)


@bp.route("/content/<kind>/new", methods=["GET", "POST"])
@sec.login_required
def content_new(kind):
    k = kind_or_404(kind)
    if request.method == "POST":
        data, errors = parse_form(db(), kind, request.form, request.files)
        if errors:
            return _form(kind, k, errors=errors, form=request.form), 400
        row = db().insert("site_content", {"kind": kind, "data": data, "sort": _sort(), "published": request.form.get("published") == "on", "created_by": g.staff["id"]})
        log(f"{kind}.create", summary(kind, data)[0] or "")
        flash("যোগ হয়েছে।", "ok")
        return redirect(url_for("admin.content_list", kind=kind))
    return _form(kind, k)


def _sort():
    v = request.form.get("sort", "0").strip()
    return int(v) if re.fullmatch(r"-?\d{1,4}", v) else 0


@bp.route("/content/<kind>/<cid>", methods=["GET", "POST"])
@sec.login_required
def content_edit(kind, cid):
    k = kind_or_404(kind)
    rows = db().select("site_content", {"id": f"eq.{uid_or_404(cid)}", "kind": f"eq.{kind}"}, limit=1)
    if not rows:
        abort(404)
    row = rows[0]
    if request.method == "POST":
        data, errors = parse_form(db(), kind, request.form, request.files, row["data"])
        if errors:
            return _form(kind, k, row, errors, request.form), 400
        db().update("site_content", {"id": cid}, {"data": data, "sort": _sort(), "published": request.form.get("published") == "on", "updated_at": sec.iso(sec.now())})
        _drop_unused(row["data"], data)
        log(f"{kind}.update", summary(kind, data)[0] or "")
        flash("সংরক্ষণ হয়েছে।", "ok")
        return redirect(url_for("admin.content_list", kind=kind))
    return _form(kind, k, row)


def _drop_unused(old, new):
    gone = [db().path_from_url(u) for u in used_files(old) if u not in used_files(new)]
    try:
        db().remove_files([p for p in gone if p])
    except DbError:
        pass


@bp.post("/content/<kind>/<cid>/<action>")
@sec.login_required
def content_action(kind, cid, action):
    kind_or_404(kind)
    rows = db().select("site_content", {"id": f"eq.{uid_or_404(cid)}", "kind": f"eq.{kind}"}, limit=1)
    if not rows:
        abort(404)
    row = rows[0]
    if action == "toggle":
        db().update("site_content", {"id": cid}, {"published": not row["published"], "updated_at": sec.iso(sec.now())})
        log(f"{kind}.{'unpublish' if row['published'] else 'publish'}", summary(kind, row["data"])[0] or "")
        flash("লুকানো হয়েছে।" if row["published"] else "প্রকাশ হয়েছে।", "ok")
    elif action == "delete":
        db().delete("site_content", {"id": cid})
        _drop_unused(row["data"], {})
        log(f"{kind}.delete", summary(kind, row["data"])[0] or "")
        flash("মুছে ফেলা হয়েছে।", "ok")
    else:
        abort(404)
    return redirect(url_for("admin.content_list", kind=kind))


# ------------------------------------------------------------------ messages from the website
TABLES = {"contact": "contact_messages", "apply": "scholarship_applications"}


@bp.route("/messages")
@sec.login_required
def messages():
    msgs = db().select("contact_messages", order="created_at.desc", limit=100)
    apps = db().select("scholarship_applications", order="created_at.desc", limit=100)
    return render_template("messages.html", msgs=msgs, apps=apps, nav="messages")


@bp.post("/messages/<which>/<mid>/<action>")
@sec.login_required
def message_action(which, mid, action):
    table = TABLES.get(which) or abort(404)
    mid = uid_or_404(mid)
    if action == "handled":
        db().update(table, {"id": mid}, {"handled": True})
    elif action == "delete":
        db().delete(table, {"id": mid})
        log(f"{which}.delete", mid)
    else:
        abort(404)
    return redirect(url_for("admin.messages"))


# ------------------------------------------------------------------ super admin: settings, staff, audit
MAP_LINK = re.compile(r"^https://(www\.google\.com/maps|maps\.google\.com|maps\.app\.goo\.gl|goo\.gl/maps|g\.co/kgs)[\w\-/.?=&%,@!+:;#]{0,400}$")
MAP_EMBED = re.compile(r"^https://www\.google\.com/maps/embed\?[\w\-=&%.,!+:;/@ ]{10,1500}$")


def _map_embed(v):
    """Accepts the whole <iframe …> snippet or just its src; only Google Maps embed addresses are kept."""
    v = (v or "").strip()
    m = re.search(r'src=["\']([^"\']+)["\']', v)
    url = (m.group(1) if m else v).replace("&amp;", "&")
    return url if MAP_EMBED.match(url) else ""


@bp.route("/settings", methods=["GET", "POST"])
@sec.super_required
def settings():
    d = db()
    cur = {r["key"]: r["value"] for r in d.select("site_settings")}
    if request.method == "POST":
        f = request.form
        num = lambda v: int(v) if re.fullmatch(r"\d{1,10}", (v or "").strip()) else 0   # noqa: E731
        url = lambda v: v.strip() if re.fullmatch(r"(https?://[^\s]{3,300})?", v.strip()) else ""   # noqa: E731
        old_photo = cur.get("contact", {}).get("photo", "")
        photo = old_photo
        if f.get("photo__remove") == "on":
            photo = ""
        fs = request.files.get("photo")
        if fs and fs.filename:
            try:
                photo = store_upload(db(), "media", "admin/contact", fs, IMAGE_TYPES)
            except ValueError as e:
                flash(f"ছবি: {e} বাকি তথ্য সংরক্ষিত হয়েছে।", "warn")
        embed = _map_embed(f.get("map_embed", ""))
        link = f.get("map_link", "").strip()
        if f.get("map_embed", "").strip() and not embed:
            flash("ম্যাপ এমবেড ঠিক নয় — Google Maps → শেয়ার → \"Embed a map\" থেকে পাওয়া কোড বা src লিংক দিন। বাকি তথ্য সংরক্ষিত হয়েছে।", "warn")
        new = {"contact": {"photo": photo, "map_link": link if MAP_LINK.match(link) else "", "map_embed": embed, "email": f.get("email", "").strip()[:120], "phone": f.get("phone", "").strip()[:40], "address": f.get("address", "").strip()[:300],
                           "facebook": url(f.get("facebook", "")), "youtube": url(f.get("youtube", ""))},
               "fund": {"goal": num(f.get("goal")), "raised": num(f.get("raised"))}}
        for key, val in new.items():
            d.upsert("site_settings", {"key": key, "value": val, "updated_at": sec.iso(sec.now())}, "key")
        if old_photo and old_photo != photo:
            try:
                d.remove_files([x for x in [d.path_from_url(old_photo)] if x])
            except DbError:
                pass
        log("settings.update")
        flash("সেটিংস সংরক্ষিত হয়েছে।", "ok")
        return redirect(url_for("admin.settings"))
    vals = {k: {**SETTINGS[k], **cur.get(k, {})} for k in SETTINGS}
    return render_template("settings.html", v=vals, nav="settings")


@bp.post("/settings/seed")
@sec.super_required
def seed():
    n = 0
    for kind, rows in SAMPLE.items():
        if db().count("site_content", {"kind": f"eq.{kind}"}) == 0:
            for i, data in enumerate(rows):
                db().insert("site_content", {"kind": kind, "data": data, "sort": i, "published": False, "created_by": g.staff["id"]})
                n += 1
    log("seed", f"{n} rows")
    flash(f"{n}টি নমুনা তথ্য যোগ হয়েছে (লুকানো অবস্থায়)। সম্পাদনা করে প্রকাশ করুন।" if n else "সব তালিকায় আগেই তথ্য আছে, তাই কিছু যোগ হয়নি।", "ok")
    return redirect(url_for("admin.settings"))


@bp.route("/staff")
@sec.super_required
def staff_list():
    rows = db().select("staff", {"select": "id,name,email,role,status,created_at,last_login"}, order="status.asc,created_at.asc", limit=200)
    return render_template("staff.html", rows=rows, nav="staff")


@bp.post("/staff/<sid>/<action>")
@sec.super_required
def staff_action(sid, action):
    sid = uid_or_404(sid)
    rows = db().select("staff", {"id": f"eq.{sid}"}, limit=1)
    if not rows:
        abort(404)
    t = rows[0]
    if t["role"] == "super_admin" or t["id"] == g.staff["id"]:
        flash("সুপার এডমিনের অ্যাকাউন্টে এই কাজ করা যাবে না।", "err")
    elif action == "approve" and t["status"] == "pending":
        db().update("staff", {"id": sid}, {"status": "active", "approved_at": sec.iso(sec.now()), "approved_by": g.staff["id"]})
        log("staff.approve", t["email"])
        flash(f"{t['name']} এখন এডমিন।", "ok")
    elif action == "suspend" and t["status"] == "active":
        db().update("staff", {"id": sid}, {"status": "suspended"})
        log("staff.suspend", t["email"])
        flash("অ্যাকাউন্ট স্থগিত হয়েছে।", "ok")
    elif action == "activate" and t["status"] == "suspended":
        db().update("staff", {"id": sid}, {"status": "active", "failed_attempts": 0, "locked_until": None})
        log("staff.activate", t["email"])
        flash("অ্যাকাউন্ট আবার চালু হয়েছে।", "ok")
    elif action == "remove":
        db().delete("staff", {"id": sid})
        log("staff.remove", t["email"])
        flash("অ্যাকাউন্ট মুছে ফেলা হয়েছে।", "ok")
    else:
        abort(404)
    return redirect(url_for("admin.staff_list"))


@bp.route("/audit")
@sec.super_required
def audit():
    rows = db().select("audit_log", order="id.desc", limit=150)
    return render_template("audit.html", rows=rows, nav="audit")


@bp.route("/account", methods=["GET", "POST"])
@sec.login_required
def account():
    if request.method == "POST":
        f = request.form
        problem = (None if sec.verify_password(g.staff["password_hash"], f.get("current", "")) else "বর্তমান পাসওয়ার্ড ঠিক নয়।") \
            or sec.password_problem(f.get("password", ""), g.staff["email"]) \
            or (None if f.get("password") == f.get("password2") else "দুই বার একই পাসওয়ার্ড দিন।")
        if problem:
            flash(problem, "err")
        else:
            h = sec.hash_password(f["password"])
            db().update("staff", {"id": g.staff["id"]}, {"password_hash": h})
            session["fp"] = sec.fingerprint({"password_hash": h})
            log("password.change")
            flash("পাসওয়ার্ড বদলানো হয়েছে।", "ok")
            return redirect(url_for("admin.account"))
    return render_template("account.html", nav="account")


# ------------------------------------------------------------------ CSV: spreadsheet-safe
def _csv_cell(v):
    v = "" if v is None else str(v)
    return "'" + v if v[:1] in ("=", "+", "-", "@", "\t", "\r") else v          # stops formula injection in Excel


def _csv_response(name, header, rows):
    out = io.StringIO()
    w = csv.writer(out)
    w.writerow(header)
    for r in rows:
        w.writerow([_csv_cell(c) for c in r])
    return Response("\ufeff" + out.getvalue(), mimetype="text/csv; charset=utf-8", headers={"Content-Disposition": f"attachment; filename={name}"})


@bp.route("/members/export.csv")
@sec.login_required
def members_csv():
    rows = db().select("profiles", {"select": "id,status,draft,published"}, limit=5000)
    out = []
    for r in rows:
        d = r.get("published") or r.get("draft") or {}
        out.append([d.get("name"), d.get("batch"), d.get("section"), d.get("prof"), d.get("designation"), d.get("org"), d.get("city"), d.get("country"),
                    (r.get("draft") or {}).get("phone"), (r.get("draft") or {}).get("email"), r["status"]])
    out.sort(key=lambda x: (str(x[1] or ""), str(x[0] or "")))
    log("members.export", f"{len(out)} rows")
    return _csv_response("members.csv", ["নাম", "ব্যাচ", "শাখা", "পেশা", "পদবি", "প্রতিষ্ঠান", "শহর", "দেশ", "ফোন", "ইমেইল", "অবস্থা"], out)


# ------------------------------------------------------------------ edit a member's profile
EDIT_FIELDS = [("name", "পুরো নাম", 80), ("batch", "ব্যাচ", 4), ("section", "শাখা", 40), ("prof", "পেশা", 80), ("designation", "পদবি", 80),
               ("org", "প্রতিষ্ঠান", 120), ("university", "উচ্চশিক্ষা", 120), ("city", "শহর", 60), ("country", "দেশ", 60), ("bio", "পরিচিতি", 1200)]


@bp.route("/profiles/<pid>/edit", methods=["GET", "POST"])
@sec.login_required
def profile_edit(pid):
    pid = uid_or_404(pid)
    rows = db().select("profiles", {"id": f"eq.{pid}"}, limit=1)
    if not rows:
        abort(404)
    r = rows[0]
    cur = r.get("published") or r.get("draft") or {}
    if request.method == "POST":
        vals, errors = {}, []
        for key, label, mx in EDIT_FIELDS:
            v = request.form.get(key, "").strip()
            if len(v) > mx:
                errors.append(f"{label} {mx} অক্ষরের বেশি।")
            vals[key] = v
        if not vals["name"]:
            errors.append("নাম লিখুন।")
        if vals["batch"] and not (re.fullmatch(r"\d{4}", vals["batch"]) and 1940 <= int(vals["batch"]) <= 2100):
            errors.append("ব্যাচ ঠিক নয়।")
        if errors:
            for e in errors:
                flash(e, "err")
            return render_template("profile_edit.html", r=r, d={**cur, **vals}, fields=EDIT_FIELDS, name=_name(r), nav="profiles"), 400
        if vals["batch"]:
            vals["batch"] = int(vals["batch"])
        upd = {}
        for col in ("draft", "submitted", "published"):                 # keep every copy in step
            if r.get(col) is not None:
                upd[col] = {**r[col], **{k: v for k, v in vals.items() if v != "" or k in r[col]}}
        db().update("profiles", {"id": pid}, upd)
        log("profile.edit", vals["name"])
        flash("প্রোফাইল সংরক্ষিত হয়েছে।", "ok")
        return redirect(url_for("admin.profile", pid=pid))
    return render_template("profile_edit.html", r=r, d=cur, fields=EDIT_FIELDS, name=_name(r), nav="profiles")


# ------------------------------------------------------------------ event registrations
def _event_or_404(eid):
    rows = db().select("site_content", {"id": f"eq.{uid_or_404(eid)}", "kind": "eq.event"}, limit=1)
    if not rows:
        abort(404)
    return rows[0]


@bp.route("/events/<eid>/registrations")
@sec.login_required
def registrations(eid):
    ev = _event_or_404(eid)
    rows = db().select("event_registrations", {"event_id": f"eq.{eid}"}, order="created_at.asc", limit=2000)
    return render_template("registrations.html", ev=ev, rows=rows, people=sum(1 + int(r.get("guests") or 0) for r in rows), nav="event")


@bp.route("/events/<eid>/registrations.csv")
@sec.login_required
def registrations_csv(eid):
    ev = _event_or_404(eid)
    rows = db().select("event_registrations", {"event_id": f"eq.{eid}"}, order="created_at.asc", limit=5000)
    log("event.export", ev["data"].get("title", ""))
    return _csv_response("registrations.csv", ["নাম", "ব্যাচ", "ফোন", "অতিথি", "সময়"], [[r["name"], r["batch"], r["phone"], r["guests"], str(r["created_at"])[:16]] for r in rows])


@bp.post("/registrations/<rid>/delete")
@sec.login_required
def registration_delete(rid):
    rows = db().select("event_registrations", {"id": f"eq.{uid_or_404(rid)}"}, limit=1)
    if not rows:
        abort(404)
    db().delete("event_registrations", {"id": rid})
    log("event.unregister", rows[0]["name"])
    return redirect(url_for("admin.registrations", eid=rows[0]["event_id"]))


# ------------------------------------------------------------------ chat with members
def _member_names(ids):
    if not ids:
        return {}
    rows = db().select("profiles", {"select": "id,draft", "id": f"in.({','.join(ids)})"})
    return {r["id"]: (r.get("draft") or {}).get("name") or "(নাম নেই)" for r in rows}


@bp.route("/chat")
@sec.login_required
def chat_list():
    msgs = db().select("chat_messages", order="created_at.desc", limit=800)
    threads = {}
    for m in msgs:                                                   # newest first
        t = threads.setdefault(m["member_id"], {"id": m["member_id"], "last": m, "unread": 0})
        if m["sender"] == "member" and not m["seen"]:
            t["unread"] += 1
    names = _member_names(list(threads))
    items = [{**t, "name": names.get(t["id"], "—")} for t in threads.values()]
    items.sort(key=lambda t: str(t["last"]["created_at"]), reverse=True)
    items.sort(key=lambda t: t["unread"] == 0)
    return render_template("chat_list.html", items=items, nav="chat")


STAFF_FILE = re.compile(r"^admin/chat/[0-9a-f]{32}\.(jpg|png|webp|pdf)$")


def _attachment(m, mid, staff_msg=None):
    """Build the download link ourselves; a member-supplied path is trusted only inside their own folder."""
    path = m.get("file_path")
    if not path:
        return None
    staff_msg = (m.get("sender") == "staff") if staff_msg is None else staff_msg
    ok = bool(STAFF_FILE.match(path)) if staff_msg else bool(re.fullmatch(re.escape(mid or "-") + r"/[\w\-.]{1,100}", path))
    if not ok:
        return None
    name = (m.get("file_name") or "ফাইল")[:120]
    return {"url": db().public_url(path), "name": name, "image": m.get("file_kind") == "image"}


def _clean_name(n):
    n = re.sub(r"[\x00-\x1f]", "", (n or "").replace("\\", "/").split("/")[-1]).strip()
    return n[:80] or "ফাইল"


def _is_mine(m):
    """An admin may unsend only the replies they wrote themselves (never the member's messages, never another admin's)."""
    if m.get("sender") != "staff":
        return False
    if m.get("staff_id"):
        return m["staff_id"] == g.staff["id"]
    return m.get("staff_name") == g.staff["name"]            # replies written before staff_id existed


@bp.post("/chat/msg/<msg_id>/delete")
@sec.login_required
def chat_msg_delete(msg_id):
    """Unsend one message: the row (and its attachment) disappears for the member as well."""
    rows = db().select("chat_messages", {"id": f"eq.{uid_or_404(msg_id)}"}, limit=1)
    if not rows:
        abort(404)
    m = rows[0]
    if not _is_mine(m):
        abort(403)
    att = _attachment(m, m["member_id"])
    if att and m.get("file_path"):
        try:
            db().remove_files([m["file_path"]])
        except DbError:
            pass
    db().delete("chat_messages", {"id": msg_id})
    log("chat.delete", f"{m['member_id']}: {m['body'][:60]}")
    flash("বার্তাটি দুই পাশ থেকেই মুছে গেছে।", "ok")
    return redirect(url_for("admin.chat_thread", mid=m["member_id"]))


@bp.post("/chat/<mid>/delete-selected")
@sec.login_required
def chat_delete_selected(mid):
    """Unsend several messages of one conversation at once."""
    mid = uid_or_404(mid)
    ids = [i for i in dict.fromkeys(request.form.getlist("ids")) if UUID.match(i)][:200]
    if not ids:
        flash("কোনো বার্তা নির্বাচন করা হয়নি।", "warn")
        return redirect(url_for("admin.chat_thread", mid=mid))
    rows = [m for m in db().select("chat_messages", {"member_id": f"eq.{mid}", "id": f"in.({','.join(ids)})"}, limit=200) if _is_mine(m)]
    files = [m["file_path"] for m in rows if m.get("file_path") and _attachment(m, mid)]
    if files:
        try:
            db().remove_files(files)
        except DbError:
            pass
    for m in rows:
        db().delete("chat_messages", {"id": m["id"]})
    log("chat.delete", f"{mid}: {len(rows)} messages")
    flash(f"{len(rows)}টি বার্তা দুই পাশ থেকেই মুছে গেছে।" if rows else "শুধু নিজের লেখা উত্তর মোছা যায়।", "ok" if rows else "warn")
    return redirect(url_for("admin.chat_thread", mid=mid))


@bp.route("/chat/<mid>", methods=["GET", "POST"])
@sec.login_required
def chat_thread(mid):
    mid = uid_or_404(mid)
    if request.method == "POST":
        body = request.form.get("body", "").strip()
        fs = request.files.get("file")
        has_file = bool(fs and fs.filename)
        if len(body) > 2000 or not (body or has_file):
            flash("বার্তা লিখুন বা ফাইল দিন (লেখা সর্বোচ্চ ২০০০ অক্ষর)।", "err")
            return redirect(url_for("admin.chat_thread", mid=mid))
        row = {"member_id": mid, "sender": "staff", "staff_name": g.staff["name"], "body": body}
        if has_file:
            try:
                url = store_upload(db(), "media", "admin/chat", fs, FILE_TYPES)
            except ValueError as e:
                flash(str(e), "err")
                return redirect(url_for("admin.chat_thread", mid=mid))
            path = db().path_from_url(url)
            is_img = path.rsplit(".", 1)[-1] in IMAGE_TYPES
            row.update(file_path=path, file_name=_clean_name(fs.filename), file_kind="image" if is_img else "file")
            row["body"] = body or ("📎 ছবি" if is_img else "📎 ফাইল")
        try:
            db().insert("chat_messages", {**row, "staff_id": g.staff["id"]})
        except DbError:                                        # staff_id column not created yet: still send the reply
            db().insert("chat_messages", row)
        log("chat.reply", mid)
        return redirect(url_for("admin.chat_thread", mid=mid))
    msgs = db().select("chat_messages", {"member_id": f"eq.{mid}"}, order="created_at.asc", limit=300)
    if not msgs:
        abort(404)
    db().update("chat_messages", {"member_id": mid, "sender": "member", "seen": False}, {"seen": True})
    for m in msgs:
        m["att"] = _attachment(m, mid)
        m["mine"] = _is_mine(m)
        if m["att"] and m["body"].startswith("📎"):
            m["body"] = ""
    return render_template("chat_thread.html", msgs=msgs, mid=mid, name=_member_names([mid]).get(mid, "—"), nav="chat")
