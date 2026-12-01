import io

from conftest import KEY, post
from admin_panel import create_app

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 50
PDF = b"%PDF-1.4\n" + b"0" * 50


# ---------------------------------------------------------------- set-up & sign-in
def test_missing_env_shows_setup_page(monkeypatch):
    for k in ("SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "FLASK_SECRET_KEY"):
        monkeypatch.delenv(k, raising=False)
    r = create_app(testing=True).test_client().get("/admin/login")
    assert r.status_code == 500 and "SUPABASE_URL" in r.get_data(as_text=True)


def test_setup_needs_key_and_runs_once(make_client, db):
    cl = make_client()
    r = post(cl, "/admin/setup", {"setup_key": "wrong", "name": "ক খ", "email": "s@x.com", "password": "Strong-pass-1", "password2": "Strong-pass-1"}, page="/admin/setup")
    assert r.status_code == 200 and not db.t["staff"]
    r = post(cl, "/admin/setup", {"setup_key": KEY, "name": "ক খ", "email": "S@x.com", "password": "Strong-pass-1", "password2": "Strong-pass-1"}, page="/admin/setup")
    assert r.status_code == 302 and db.t["staff"][0]["role"] == "super_admin" and db.t["staff"][0]["email"] == "s@x.com"
    assert db.t["staff"][0]["password_hash"].startswith("pbkdf2:sha256")
    assert cl.get("/admin/setup").status_code == 404                       # closed for good


def test_setup_closed_without_key(db):
    app = create_app(db=db, secret="s", setup_key="", testing=True)
    assert app.test_client().get("/admin/setup").status_code == 404


def test_weak_password_rejected(make_client, db):
    r = post(make_client(), "/admin/setup", {"setup_key": KEY, "name": "ক খ", "email": "s@x.com", "password": "short", "password2": "short"}, page="/admin/setup")
    assert r.status_code == 200 and not db.t["staff"]


def test_login_required_and_redirect(make_client):
    r = make_client().get("/admin/profiles")
    assert r.status_code == 302 and "/admin/login" in r.headers["Location"]


def test_csrf_enforced(make_client, super_client):
    r = super_client.c.post("/admin/logout", data={})
    assert r.status_code == 400
    assert make_client().c.post("/admin/login", data={"email": "a@b.co", "password": "x"}).status_code == 400


def test_register_pending_until_approved(make_client, db):
    cl = make_client()
    r = post(cl, "/admin/register", {"name": "নতুন", "email": "n@x.com", "password": "Another-pass-2", "password2": "Another-pass-2"}, page="/admin/register")
    assert r.status_code == 200 and db.t["staff"][0]["status"] == "pending" and db.t["staff"][0]["role"] == "admin"
    r = post(cl, "/admin/login", {"email": "n@x.com", "password": "Another-pass-2"}, page="/admin/login")
    assert r.status_code == 200 and "অনুমোদন" in r.get_data(as_text=True)
    assert cl.get("/admin/").status_code == 302


def test_register_duplicate_and_honeypot(make_client, db):
    cl = make_client()
    d = {"name": "নতুন", "email": "n@x.com", "password": "Another-pass-2", "password2": "Another-pass-2"}
    post(cl, "/admin/register", d, page="/admin/register")
    post(cl, "/admin/register", d, page="/admin/register")
    post(cl, "/admin/register", {**d, "email": "bot@x.com", "website": "spam"}, page="/admin/register")
    assert [s["email"] for s in db.t["staff"]] == ["n@x.com"]


def test_register_cannot_make_super(make_client, db):
    post(make_client(), "/admin/register", {"name": "নতুন", "email": "n@x.com", "password": "Another-pass-2", "password2": "Another-pass-2", "role": "super_admin", "status": "active"}, page="/admin/register")
    assert db.t["staff"][0]["role"] == "admin" and db.t["staff"][0]["status"] == "pending"


def test_lockout_after_failures(make_client, db, super_client):
    cl = make_client()
    for _ in range(5):
        post(cl, "/admin/login", {"email": "super@x.com", "password": "wrong-pass-123"}, page="/admin/login")
    r = post(cl, "/admin/login", {"email": "super@x.com", "password": "Strong-pass-1"}, page="/admin/login")
    assert r.status_code == 200 and "মিনিট" in r.get_data(as_text=True)


def test_unknown_email_same_message(make_client):
    r = post(make_client(), "/admin/login", {"email": "nobody@x.com", "password": "whatever-123"}, page="/admin/login")
    assert "ইমেইল বা পাসওয়ার্ড ঠিক নয়" in r.get_data(as_text=True)


def test_headers_and_cookie(super_client):
    r = super_client.get("/admin/")
    assert r.headers["X-Frame-Options"] == "DENY" and "script-src 'nonce-" in r.headers["Content-Security-Policy"]
    assert "unsafe-inline'" not in r.headers["Content-Security-Policy"].split("script-src")[1]


def test_session_cookie_flags(make_client, super_client):
    cl = make_client()
    r = post(cl, "/admin/login", {"email": "super@x.com", "password": "Strong-pass-1"}, page="/admin/login")
    cookie = "; ".join(r.headers.getlist("Set-Cookie"))
    assert "mzs_admin=" in cookie and "Path=/admin" in cookie and "HttpOnly" in cookie and "SameSite=Lax" in cookie


# ---------------------------------------------------------------- roles
def test_admin_cannot_use_super_pages(admin_client):
    for url in ("/admin/staff", "/admin/settings", "/admin/audit"):
        assert admin_client.get(url).status_code == 403
    assert admin_client.get("/admin/profiles").status_code == 200


def test_super_approves_and_suspends_staff(super_client, admin_client, db):
    sid = [s for s in db.t["staff"] if s["email"] == "ad@x.com"][0]["id"]
    assert admin_client.get("/admin/").status_code == 200
    post(super_client, f"/admin/staff/{sid}/suspend", page="/admin/staff")
    assert admin_client.get("/admin/").status_code == 302                  # kicked out at the next request
    me = [s for s in db.t["staff"] if s["role"] == "super_admin"][0]["id"]
    assert post(super_client, f"/admin/staff/{me}/remove", page="/admin/staff").status_code == 302
    assert any(s["role"] == "super_admin" for s in db.t["staff"])          # the super admin cannot be removed


def test_password_change_logs_out_others(super_client, make_client, db):
    other = make_client()
    post(other, "/admin/login", {"email": "super@x.com", "password": "Strong-pass-1"}, page="/admin/login")
    assert other.get("/admin/").status_code == 200
    r = post(super_client, "/admin/account", {"current": "Strong-pass-1", "password": "Brand-new-pass-9", "password2": "Brand-new-pass-9"}, page="/admin/account")
    assert r.status_code == 302
    assert other.get("/admin/").status_code == 302 and super_client.get("/admin/").status_code == 200


# ---------------------------------------------------------------- profiles
def _profile(db, status="pending", **extra):
    sub = {"name": "মাজহারুল", "batch": 2006, "phone": "017", "email": "m@x.com", "showPhone": False, "showEmail": True, "photoSrc": "data:x", "photoOriginal": "data:y",
           "dob": "2000-01-01", "blood": "A+", "bio": "hi", "photo": "https://x/p.png", "createdAt": "z", **extra}
    row = {"id": "11111111-1111-4111-8111-111111111111", "status": status, "draft": sub, "submitted": sub if status == "pending" else None, "published": None, "submitted_at": "2026-11-01T00:00:00+00:00", "approved_at": None}
    db.t["profiles"].append(row)
    return row


def test_approve_strips_private_fields(admin_client, db):
    row = _profile(db)
    assert post(admin_client, f"/admin/profiles/{row['id']}/approve", page="/admin/profiles").status_code == 302
    pub = db.t["profiles"][0]
    assert pub["status"] == "approved" and pub["submitted"] is None and pub["approved_at"]
    p = pub["published"]
    assert "phone" not in p and p["email"] == "m@x.com" and p["name"] == "মাজহারুল"
    for k in ("photoSrc", "photoOriginal", "dob", "blood", "createdAt"):
        assert k not in p


def test_reject_keeps_published_and_sets_note(admin_client, db):
    row = _profile(db)
    row["published"] = {"name": "old"}
    post(admin_client, f"/admin/profiles/{row['id']}/reject", {"note": "ছবি পরিষ্কার নয়"}, page="/admin/profiles")
    r = db.t["profiles"][0]
    assert r["status"] == "approved" and r["submitted"] is None and r["review_note"] == "ছবি পরিষ্কার নয়" and r["published"] == {"name": "old"}


def test_unpublish(admin_client, db):
    row = _profile(db, "approved")
    row["published"] = {"name": "x"}
    post(admin_client, f"/admin/profiles/{row['id']}/unpublish", page="/admin/profiles")
    assert db.t["profiles"][0]["published"] is None and db.t["profiles"][0]["status"] == "draft"


def test_profile_pages_render(admin_client, db):
    row = _profile(db)
    assert admin_client.get("/admin/profiles").status_code == 200
    html = admin_client.get(f"/admin/profiles/{row['id']}").get_data(as_text=True)
    assert "মাজহারুল" in html and "017" in html                           # the committee sees private fields
    assert admin_client.get("/admin/profiles/not-a-uuid").status_code == 404


# ---------------------------------------------------------------- content
def test_notice_create_edit_toggle_delete(admin_client, db):
    page = "/admin/content/notice/new"
    r = post(admin_client, page, {"title": "", "body": "x", "date": "2026-11-20"}, page=page)
    assert r.status_code == 400 and not db.t["site_content"]
    r = post(admin_client, page, {"title": "পুনর্মিলনী", "cat": "ইভেন্ট", "date": "2026-11-20", "body": "বিস্তারিত", "pin": "on", "published": "on", "sort": "3"}, page=page)
    assert r.status_code == 302
    row = db.t["site_content"][0]
    assert row["kind"] == "notice" and row["data"]["pin"] is True and row["sort"] == 3 and row["published"] is True and row["created_by"]
    edit = f"/admin/content/notice/{row['id']}"
    post(admin_client, edit, {"title": "নতুন শিরোনাম", "cat": "সাধারণ", "date": "2026-11-21", "body": "b"}, page=edit)
    assert db.t["site_content"][0]["data"]["title"] == "নতুন শিরোনাম" and db.t["site_content"][0]["published"] is False
    post(admin_client, edit + "/toggle", page="/admin/content/notice")
    assert db.t["site_content"][0]["published"] is True
    post(admin_client, edit + "/delete", page="/admin/content/notice")
    assert not db.t["site_content"]


def test_event_datetime_becomes_bd_time(admin_client, db):
    page = "/admin/content/event/new"
    post(admin_client, page, {"title": "পুনর্মিলনী", "date": "2027-01-22T16:00", "published": "on"}, page=page)
    assert db.t["site_content"][0]["data"]["date"] == "2027-01-22T16:00:00+06:00"
    assert "2027-01-22T16:00" in admin_client.get(f"/admin/content/event/{db.t['site_content'][0]['id']}").get_data(as_text=True)


def test_validation_of_number_and_select(admin_client, db):
    page = "/admin/content/report/new"
    r = post(admin_client, page, {"title": "t", "type": "হ্যাক", "year": "20xx"}, page=page)
    assert r.status_code == 400 and not db.t["site_content"]


def test_upload_accepts_real_files_only(admin_client, db):
    page = "/admin/content/report/new"
    ok = post(admin_client, page, {"title": "বার্ষিক", "type": "বার্ষিক প্রতিবেদন", "year": "2025", "file": (io.BytesIO(PDF), "x.pdf")}, page=page, content_type="multipart/form-data")
    assert ok.status_code == 302
    url = db.t["site_content"][0]["data"]["file"]
    assert url.endswith(".pdf") and any(p.endswith(".pdf") for p in db.files)
    fake = post(admin_client, page, {"title": "x", "type": "আয়-ব্যয়", "year": "2025", "file": (io.BytesIO(b"<script>alert(1)</script>"), "evil.pdf")}, page=page, content_type="multipart/form-data")
    assert fake.status_code == 400 and len(db.t["site_content"]) == 1
    big = post(admin_client, page, {"title": "x", "type": "আয়-ব্যয়", "year": "2025", "file": (io.BytesIO(PDF + b"0" * (4 * 1024 * 1024)), "big.pdf")}, page=page, content_type="multipart/form-data")
    assert big.status_code in (400, 413)


def test_replacing_a_file_removes_the_old_one(admin_client, db):
    page = "/admin/content/committee/new"
    post(admin_client, page, {"role": "সভাপতি", "name": "ক", "photo": (io.BytesIO(PNG), "a.png"), "published": "on"}, page=page, content_type="multipart/form-data")
    row = db.t["site_content"][0]
    old = db.path_from_url(row["data"]["photo"])
    edit = f"/admin/content/committee/{row['id']}"
    post(admin_client, edit, {"role": "সভাপতি", "name": "ক", "photo": (io.BytesIO(PNG + b"1"), "b.png"), "published": "on"}, page=edit, content_type="multipart/form-data")
    assert old not in db.files and len(db.files) == 1


def test_unknown_kind_404(admin_client):
    assert admin_client.get("/admin/content/hack").status_code == 404
    assert admin_client.get("/admin/content/notice/nope").status_code == 404


def test_xss_is_escaped_in_lists(admin_client, db):
    page = "/admin/content/notice/new"
    post(admin_client, page, {"title": "<script>alert(1)</script>", "date": "2026-11-20", "body": "b", "published": "on"}, page=page)
    html = admin_client.get("/admin/content/notice").get_data(as_text=True)
    assert "<script>alert(1)</script>" not in html and "&lt;script&gt;" in html


# ---------------------------------------------------------------- photos, members, messages, settings
def test_photo_approve_and_delete(admin_client, db):
    db.t["photos"].append({"id": "22222222-2222-4222-8222-222222222222", "name": "ক", "batch": 1995, "category": "ক্লাসরুম", "caption": "", "path": "u/1.jpg", "url": "https://x/u/1.jpg", "status": "pending"})
    db.files["u/1.jpg"] = (b"x", "image/jpeg")
    post(admin_client, "/admin/photos/22222222-2222-4222-8222-222222222222/approve", page="/admin/photos")
    assert db.t["photos"][0]["status"] == "approved" and db.t["photos"][0]["approved_at"]
    post(admin_client, "/admin/photos/22222222-2222-4222-8222-222222222222/delete", page="/admin/photos")
    assert not db.t["photos"] and "u/1.jpg" not in db.files


def test_admin_adds_gallery_photo(admin_client, db):
    r = post(admin_client, "/admin/photos/add", {"name": "ক", "batch": "1990", "category": "পুনর্মিলনী", "file": (io.BytesIO(PNG), "a.png")}, page="/admin/photos", content_type="multipart/form-data")
    assert r.status_code == 302 and db.t["photos"][0]["status"] == "approved" and db.t["photos"][0]["user_id"] is None


def test_members_ban_unban_delete(admin_client, super_client, db):
    uid = "33333333-3333-4333-8333-333333333333"
    db.users.append({"id": uid, "email": "m@x.com", "created_at": "2026-01-01T00:00:00Z"})
    post(admin_client, f"/admin/members/{uid}/ban", page="/admin/members")
    assert uid in db.banned
    post(admin_client, f"/admin/members/{uid}/unban", page="/admin/members")
    assert uid not in db.banned
    assert post(admin_client, f"/admin/members/{uid}/delete", page="/admin/members").status_code == 403
    post(super_client, f"/admin/members/{uid}/delete", page="/admin/members")
    assert not db.users


def test_messages_flow(admin_client, db):
    mid = "44444444-4444-4444-8444-444444444444"
    db.t["contact_messages"].append({"id": mid, "name": "ক", "batch": "95", "message": "হ্যালো", "handled": False, "created_at": "2026-11-01T00:00:00+00:00"})
    assert "হ্যালো" in admin_client.get("/admin/messages").get_data(as_text=True)
    post(admin_client, f"/admin/messages/contact/{mid}/handled", page="/admin/messages")
    assert db.t["contact_messages"][0]["handled"] is True
    post(admin_client, f"/admin/messages/contact/{mid}/delete", page="/admin/messages")
    assert not db.t["contact_messages"]


def test_settings_and_seed(super_client, db):
    r = post(super_client, "/admin/settings", {"email": "a@b.org", "phone": "017", "address": "ময়মনসিংহ", "facebook": "https://fb.com/x", "youtube": "javascript:alert(1)", "goal": "500000", "raised": "1000", "general": "৫০০"}, page="/admin/settings")
    assert r.status_code == 302
    s = {x["key"]: x["value"] for x in db.t["site_settings"]}
    assert s["contact"]["email"] == "a@b.org" and s["contact"]["youtube"] == "" and s["contact"]["facebook"] == "https://fb.com/x"
    assert s["fund"] == {"goal": 500000, "raised": 1000}
    post(super_client, "/admin/settings/seed", page="/admin/settings")
    assert db.t["site_content"] and all(r["published"] is False for r in db.t["site_content"])
    n = len(db.t["site_content"])
    post(super_client, "/admin/settings/seed", page="/admin/settings")
    assert len(db.t["site_content"]) == n                                  # never duplicates


def test_audit_log_records_actions(admin_client, super_client, db):
    page = "/admin/content/notice/new"
    post(admin_client, page, {"title": "t", "date": "2026-11-20", "body": "b"}, page=page)
    html = super_client.get("/admin/audit").get_data(as_text=True)
    assert "notice.create" in html and "login" in html


def test_dashboard_counts(admin_client, db):
    import re
    _profile(db)
    html = admin_client.get("/admin/").get_data(as_text=True)
    assert re.search(r"<b>1</b>সদস্য প্রোফাইল", html)


# ---------------------------------------------------------------- CSV, edit, search, registrations, chat
def test_members_csv_download_and_formula_guard(admin_client, db):
    _profile(db, "approved", name="=HYPERLINK(\"x\")")
    db.t["profiles"][0]["published"] = {"name": "=HYPERLINK(\"x\")", "batch": 2006, "prof": "ডাক্তার", "city": "ঢাকা"}
    r = admin_client.get("/admin/members/export.csv")
    assert r.status_code == 200 and r.mimetype == "text/csv" and "attachment" in r.headers["Content-Disposition"]
    text = r.get_data(as_text=True)
    assert text.startswith("﻿") and "ডাক্তার" in text and "'=HYPERLINK" in text
    assert "export" in " ".join(a["action"] for a in db.t["audit_log"]).lower()


def test_profiles_search_and_batch_filter(admin_client, db):
    _profile(db, "pending")
    html = admin_client.get("/admin/profiles?status=all&q=মাজহার").get_data(as_text=True)
    assert "মাজহারুল" in html
    assert "মাজহারুল" not in admin_client.get("/admin/profiles?status=all&q=অন্যকেউ").get_data(as_text=True)
    assert "মাজহারুল" not in admin_client.get("/admin/profiles?status=all&batch=1999").get_data(as_text=True)
    assert "মাজহারুল" in admin_client.get("/admin/profiles?status=all&batch=2006").get_data(as_text=True)


def test_edit_profile_updates_all_copies(admin_client, db):
    row = _profile(db)
    row["published"] = {"name": "পুরনো", "batch": 2006, "bio": "x"}
    url = f"/admin/profiles/{row['id']}/edit"
    assert admin_client.get(url).status_code == 200
    r = post(admin_client, url, {"name": "নতুন নাম", "batch": "2007", "prof": "শিক্ষক", "city": "ঢাকা", "bio": "ঠিক করা"}, page=url)
    assert r.status_code == 302
    p = db.t["profiles"][0]
    for col in ("draft", "submitted", "published"):
        assert p[col]["name"] == "নতুন নাম" and p[col]["batch"] == 2007
    assert p["draft"]["phone"] == "017"                                    # untouched private data stays
    bad = post(admin_client, url, {"name": "", "batch": "abc"}, page=url)
    assert bad.status_code == 400 and db.t["profiles"][0]["draft"]["name"] == "নতুন নাম"


def test_photo_and_content_filters(admin_client, db):
    db.t["photos"] += [{"id": "a" * 8 + "-aaaa-4aaa-8aaa-" + "a" * 12, "name": "ক", "batch": 1990, "category": "ক্লাসরুম", "caption": "", "path": "p", "url": "https://x/1.jpg", "status": "approved"},
                       {"id": "b" * 8 + "-bbbb-4bbb-8bbb-" + "b" * 12, "name": "খ", "batch": 2000, "category": "পুনর্মিলনী", "caption": "", "path": "q", "url": "https://x/2.jpg", "status": "approved"}]
    html = admin_client.get("/admin/photos?status=approved&batch=1990").get_data(as_text=True)
    assert "https://x/1.jpg" in html and "https://x/2.jpg" not in html
    page = "/admin/content/notice/new"
    post(admin_client, page, {"title": "আলফা", "date": "2026-11-20", "body": "b", "published": "on"}, page=page)
    post(admin_client, page, {"title": "বিটা", "date": "2026-11-20", "body": "b", "published": "on"}, page=page)
    html = admin_client.get("/admin/content/notice?q=আলফা").get_data(as_text=True)
    assert "আলফা" in html and "বিটা" not in html


def test_event_registrations_list_csv_delete(admin_client, db):
    page = "/admin/content/event/new"
    post(admin_client, page, {"title": "পুনর্মিলনী", "date": "2027-01-22T16:00", "published": "on"}, page=page)
    eid = db.t["site_content"][0]["id"]
    rid = "55555555-5555-4555-8555-555555555555"
    db.t["event_registrations"] += [{"id": rid, "event_id": eid, "name": "রহিম", "batch": "95", "phone": "01711111111", "guests": 2, "created_at": "2026-11-28T10:00:00+00:00"}]
    assert "নিবন্ধন (1)" in admin_client.get("/admin/content/event").get_data(as_text=True)
    html = admin_client.get(f"/admin/events/{eid}/registrations").get_data(as_text=True)
    assert "রহিম" in html and "মোট 3 জন" in html
    csvt = admin_client.get(f"/admin/events/{eid}/registrations.csv").get_data(as_text=True)
    assert "01711111111" in csvt
    post(admin_client, f"/admin/registrations/{rid}/delete", page="/admin/")
    assert not db.t["event_registrations"]
    assert admin_client.get("/admin/events/not-a-uuid/registrations").status_code == 404


def test_chat_inbox_reply_and_seen(admin_client, db):
    mid = "66666666-6666-4666-8666-666666666666"
    db.t["profiles"].append({"id": mid, "status": "draft", "draft": {"name": "সদস্য ক"}, "submitted": None, "published": None})
    db.insert("chat_messages", {"member_id": mid, "sender": "member", "body": "ব্যাচ বদলাতে চাই"})
    assert "১" in "১" and "1" in admin_client.get("/admin/").get_data(as_text=True)
    inbox = admin_client.get("/admin/chat").get_data(as_text=True)
    assert "সদস্য ক" in inbox and "1 নতুন" in inbox
    thread = f"/admin/chat/{mid}"
    assert "ব্যাচ বদলাতে চাই" in admin_client.get(thread).get_data(as_text=True)
    assert db.t["chat_messages"][0]["seen"] is True                       # opening the thread marks it read
    assert "নতুন" not in admin_client.get("/admin/chat").get_data(as_text=True).split("সদস্য ক")[1].split("</tr>")[0]
    post(admin_client, thread, {"body": "ঠিক করে দিচ্ছি"}, page=thread)
    last = db.t["chat_messages"][-1]
    assert last["sender"] == "staff" and last["staff_name"] == "এডমিন" and last["body"] == "ঠিক করে দিচ্ছি"
    post(admin_client, thread, {"body": "   "}, page=thread)
    assert len(db.t["chat_messages"]) == 2
    assert admin_client.get("/admin/chat/77777777-7777-4777-8777-777777777777").status_code == 404


def test_new_pages_need_login(make_client):
    for u in ("/admin/chat", "/admin/members/export.csv", "/admin/events/11111111-1111-4111-8111-111111111111/registrations"):
        assert make_client().get(u).status_code == 302


def test_chat_attachments_both_ways(admin_client, db):
    mid = "88888888-8888-4888-8888-888888888888"
    db.t["profiles"].append({"id": mid, "status": "draft", "draft": {"name": "সদস্য খ"}, "submitted": None, "published": None})
    db.insert("chat_messages", {"member_id": mid, "sender": "member", "body": "📎 ছবি", "file_path": f"{mid}/chat-abc.jpg", "file_name": "me.jpg", "file_kind": "image"})
    db.insert("chat_messages", {"member_id": mid, "sender": "member", "body": "evil", "file_path": "other-user/secret.jpg", "file_name": "x", "file_kind": "image"})
    db.insert("chat_messages", {"member_id": mid, "sender": "member", "body": "evil2", "file_path": "javascript:alert(1)", "file_name": "x", "file_kind": "file"})
    thread = f"/admin/chat/{mid}"
    html = admin_client.get(thread).get_data(as_text=True)
    assert f"/media/{mid}/chat-abc.jpg" in html                              # own folder: shown
    assert "other-user/secret.jpg" not in html and "javascript:" not in html  # anything else: ignored
    # staff reply with a PDF
    r = post(admin_client, thread, {"body": "", "file": (io.BytesIO(PDF), "ফর্ম.pdf")}, page=thread, content_type="multipart/form-data")
    assert r.status_code == 302
    last = db.t["chat_messages"][-1]
    assert last["sender"] == "staff" and last["file_kind"] == "file" and last["file_path"].startswith("admin/chat/") and last["file_path"].endswith(".pdf") and last["body"] == "📎 ফাইল"
    assert "ফর্ম.pdf" in admin_client.get(thread).get_data(as_text=True)
    # nothing at all, and a fake file, are refused
    n = len(db.t["chat_messages"])
    post(admin_client, thread, {"body": ""}, page=thread, content_type="multipart/form-data")
    post(admin_client, thread, {"body": "x", "file": (io.BytesIO(b"<html>"), "a.png")}, page=thread, content_type="multipart/form-data")
    assert len(db.t["chat_messages"]) == n


def test_faq_and_plan_content(admin_client, db):
    page = "/admin/content/faq/new"
    assert post(admin_client, page, {"q": "", "a": "x"}, page=page).status_code == 400
    assert post(admin_client, page, {"q": "ফি কত?", "a": "ফি ০ টাকা।", "published": "on"}, page=page).status_code == 302
    page = "/admin/content/plan/new"
    r = post(admin_client, page, {"name": "আজীবন", "fee": "১০,০০০", "per": "একবার", "perks": "সনদ\nবিশেষ আসন", "featured": "on", "published": "on"}, page=page)
    assert r.status_code == 302
    plan = [x for x in db.t["site_content"] if x["kind"] == "plan"][0]
    assert plan["data"]["featured"] is True and plan["data"]["perks"] == "সনদ\nবিশেষ আসন"
    html = admin_client.get("/admin/content/plan").get_data(as_text=True)
    assert "আজীবন" in html and "১০,০০০" in html


def test_seed_includes_faq_and_plans(super_client, db):
    post(super_client, "/admin/settings/seed", page="/admin/settings")
    kinds = {r["kind"] for r in db.t["site_content"]}
    assert {"faq", "plan", "notice"} <= kinds and all(r["published"] is False for r in db.t["site_content"])


def test_admins_cannot_reach_batch_group_chats(admin_client, super_client, db):
    db.insert("group_messages", {"batch": 2006, "member_id": "99999999-9999-4999-8999-999999999999", "body": "গোপন আড্ডা"})
    for cl in (admin_client, super_client):
        for url in ("/admin/groups", "/admin/groups/2006", "/admin/chat/group", "/admin/groups/msg/x/delete"):
            assert cl.get(url).status_code == 404
        assert "গোপন আড্ডা" not in cl.get("/admin/").get_data(as_text=True)
        assert "গ্রুপ" not in cl.get("/admin/").get_data(as_text=True)


def test_map_settings_are_validated(super_client, db):
    iframe = '<iframe src="https://www.google.com/maps/embed?pb=!1m18!1m12!1d3&amp;hl=bn" width="600"></iframe>'
    r = post(super_client, "/admin/settings", {"address": "ময়মনসিংহ", "map_link": "https://maps.app.goo.gl/abc123", "map_embed": iframe, "goal": "0", "raised": "0"}, page="/admin/settings")
    c = {x["key"]: x["value"] for x in db.t["site_settings"]}["contact"]
    assert r.status_code == 302 and c["map_link"] == "https://maps.app.goo.gl/abc123"
    assert c["map_embed"] == "https://www.google.com/maps/embed?pb=!1m18!1m12!1d3&hl=bn"
    post(super_client, "/admin/settings", {"map_link": "javascript:alert(1)", "map_embed": '<iframe src="https://evil.example/x"></iframe>', "goal": "0", "raised": "0"}, page="/admin/settings")
    c = {x["key"]: x["value"] for x in db.t["site_settings"]}["contact"]
    assert c["map_link"] == "" and c["map_embed"] == ""
    post(super_client, "/admin/settings", {"map_link": "https://evil.example/maps", "goal": "0", "raised": "0"}, page="/admin/settings")
    assert {x["key"]: x["value"] for x in db.t["site_settings"]}["contact"]["map_link"] == ""


def test_contact_photo_upload_replace_remove(super_client, db):
    def save(extra, files=None):
        data = {"goal": "0", "raised": "0", **extra, **(files or {})}
        return post(super_client, "/admin/settings", data, page="/admin/settings", content_type="multipart/form-data")
    contact = lambda: {x["key"]: x["value"] for x in db.t["site_settings"]}["contact"]
    assert save({"photo": (io.BytesIO(PNG), "a.png")}).status_code == 302
    first = contact()["photo"]
    assert first.endswith(".png") and db.path_from_url(first) in db.files
    save({"photo": (io.BytesIO(PNG + b"1"), "b.png")})
    assert contact()["photo"] != first and db.path_from_url(first) not in db.files        # old file cleaned up
    save({})                                                                              # no new file → kept
    kept = contact()["photo"]
    assert kept
    save({"photo__remove": "on"})
    assert contact()["photo"] == "" and not db.files
    save({"photo": (io.BytesIO(b"<html>"), "x.png")})
    assert contact()["photo"] == ""


def _chat_fixture(admin_client, db):
    mid = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
    me = [s for s in db.t["staff"] if s["email"] == "ad@x.com"][0]
    db.t["profiles"].append({"id": mid, "status": "draft", "draft": {"name": "সদস্য"}, "submitted": None, "published": None})
    member = db.insert("chat_messages", {"member_id": mid, "sender": "member", "body": "📎 ছবি", "file_path": f"{mid}/c.jpg", "file_name": "c.jpg", "file_kind": "image"})
    mine = db.insert("chat_messages", {"member_id": mid, "sender": "staff", "staff_id": me["id"], "staff_name": me["name"], "body": "আমার উত্তর", "file_path": "admin/chat/" + "a" * 32 + ".png", "file_name": "x.png", "file_kind": "image"})
    other = db.insert("chat_messages", {"member_id": mid, "sender": "staff", "staff_id": "00000000-0000-4000-8000-000000000000", "staff_name": "অন্য এডমিন", "body": "অন্যজনের উত্তর"})
    legacy = db.insert("chat_messages", {"member_id": mid, "sender": "staff", "staff_name": me["name"], "body": "পুরনো উত্তর"})      # written before staff_id existed
    db.files[f"{mid}/c.jpg"] = (b"x", "image/jpeg")
    db.files["admin/chat/" + "a" * 32 + ".png"] = (b"x", "image/png")
    return mid, member, mine, other, legacy


def test_admin_selects_only_own_replies(admin_client, db):
    mid, member, mine, other, legacy = _chat_fixture(admin_client, db)
    html = admin_client.get(f"/admin/chat/{mid}").get_data(as_text=True)
    assert html.count('name="ids"') == 2                                   # my reply + my legacy reply, nothing else
    assert member["id"] not in html and other["id"] not in html and mine["id"] in html and legacy["id"] in html


def test_admin_cannot_delete_members_or_other_admins_messages(admin_client, db):
    mid, member, mine, other, legacy = _chat_fixture(admin_client, db)
    thread = f"/admin/chat/{mid}"
    post(admin_client, thread + "/delete-selected", {"ids": [member["id"], other["id"], mine["id"]]}, page=thread)
    left = {m["id"] for m in db.t["chat_messages"]}
    assert member["id"] in left and other["id"] in left and mine["id"] not in left          # only my own went
    assert post(admin_client, f"/admin/chat/msg/{member['id']}/delete", page=thread).status_code == 403
    assert post(admin_client, f"/admin/chat/msg/{other['id']}/delete", page=thread).status_code == 403
    assert post(admin_client, f"/admin/chat/msg/{legacy['id']}/delete", page=thread).status_code == 302
    assert db.files.get(f"{mid}/c.jpg") and "admin/chat/" + "a" * 32 + ".png" not in db.files   # the member's file is untouched
    assert post(admin_client, "/admin/chat/msg/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/delete", page="/admin/").status_code == 404
    assert admin_client.c.post(f"/admin/chat/msg/{member['id']}/delete", data={}).status_code == 400   # CSRF required


def test_reply_records_which_admin_wrote_it(admin_client, db):
    mid = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"
    db.t["profiles"].append({"id": mid, "status": "draft", "draft": {"name": "সদস্য"}, "submitted": None, "published": None})
    db.insert("chat_messages", {"member_id": mid, "sender": "member", "body": "প্রশ্ন"})
    post(admin_client, f"/admin/chat/{mid}", {"body": "উত্তর"}, page=f"/admin/chat/{mid}")
    last = db.t["chat_messages"][-1]
    assert last["sender"] == "staff" and last["staff_id"] == [s for s in db.t["staff"] if s["email"] == "ad@x.com"][0]["id"]
