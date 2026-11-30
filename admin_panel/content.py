"""What the committee can post: one definition per kind, used for the forms, validation and the lists."""
import re
import uuid

MAX_UPLOAD = 4 * 1024 * 1024          # Vercel functions accept at most ~4.5 MB per request
IMAGE_TYPES = {"jpg": "image/jpeg", "png": "image/png", "webp": "image/webp"}
FILE_TYPES = {**IMAGE_TYPES, "pdf": "application/pdf"}

REPORT_TYPES = ["বার্ষিক প্রতিবেদন", "আয়-ব্যয়", "মেধাবৃত্তি", "অন্যান্য"]
NOTICE_CATS = ["সাধারণ", "ইভেন্ট", "মেধাবৃত্তি", "নিবন্ধন"]


def F(name, label, type="text", required=False, max=200, help="", options=None):
    return {"name": name, "label": label, "type": type, "required": required, "max": max, "help": help, "options": options or []}


KINDS = {
    "notice": {"label": "নোটিশ", "plural": "নোটিশ", "fields": [
        F("title", "শিরোনাম", required=True, max=150),
        F("cat", "ধরন", "select", options=NOTICE_CATS),
        F("date", "তারিখ", "date", required=True),
        F("body", "বিস্তারিত", "textarea", required=True, max=4000),
        F("pin", "উপরে পিন করুন", "checkbox")]},
    "event": {"label": "ইভেন্ট", "plural": "ইভেন্ট", "fields": [
        F("title", "ইভেন্টের নাম", required=True, max=150),
        F("place", "স্থান", max=150),
        F("date", "তারিখ ও সময়", "datetime", required=True, help="তারিখ পেরিয়ে গেলে ইভেন্টটি আপনা থেকে \"বিগত\"-তে চলে যায়।"),
        F("photo", "ছবি (ঐচ্ছিক)", "image", help="হোমের \"পরবর্তী ইভেন্ট\" কার্ডে, ইভেন্ট তালিকায় আর বিগত ইভেন্টের ছবি হিসেবে দেখাবে। আড়াআড়ি ছবি ভালো।")]},
    "report": {"label": "প্রতিবেদন", "plural": "প্রতিবেদন", "fields": [
        F("title", "শিরোনাম", required=True, max=150),
        F("type", "ধরন", "select", required=True, options=REPORT_TYPES),
        F("year", "সাল", "number", required=True),
        F("file", "PDF ফাইল", "file", help="৪ মেগাবাইটের বেশি নয়। না দিলে \"শীঘ্রই আসছে\" দেখাবে।")]},
    "committee": {"label": "কমিটি সদস্য", "plural": "কার্যনির্বাহী কমিটি", "fields": [
        F("role", "পদ", required=True, max=80),
        F("name", "নাম", required=True, max=80),
        F("batch", "ব্যাচ", "number"),
        F("prof", "পেশা", max=80),
        F("photo", "ছবি", "image"),
        F("profileId", "সদস্য প্রোফাইল (ঐচ্ছিক)", "profile", help="দিলে কার্ড থেকে প্রোফাইলে যাওয়া যাবে।")]},
    "leader": {"label": "সাবেক নেতৃত্ব", "plural": "সাবেক নেতৃবৃন্দ", "fields": [
        F("term", "মেয়াদ (যেমন ২০২৩–২০২৫)", required=True, max=40),
        F("president", "সভাপতি", required=True, max=80),
        F("secretary", "সাধারণ সম্পাদক", required=True, max=80),
        F("presidentPhoto", "সভাপতির ছবি", "image"),
        F("secretaryPhoto", "সম্পাদকের ছবি", "image")]},
    "history": {"label": "ইতিহাসের ঘটনা", "plural": "স্কুলের ইতিহাস", "fields": [
        F("year", "সাল", "number", required=True),
        F("title", "শিরোনাম", required=True, max=120),
        F("text", "বিবরণ", "textarea", max=1500)]},
    "faq": {"label": "প্রশ্ন-উত্তর", "plural": "সাধারণ জিজ্ঞাসা (FAQ)", "fields": [
        F("q", "প্রশ্ন", required=True, max=200),
        F("a", "উত্তর", "textarea", required=True, max=1500)]},
    "plan": {"label": "সদস্যপদ", "plural": "সদস্যপদের ধরন ও ফি", "fields": [
        F("name", "নাম (যেমন সাধারণ সদস্য)", required=True, max=60),
        F("fee", "ফি (টাকা)", max=20, help="যেমন ৫০০ বা ১০,০০০ বা ৫০,০০০+। ফাঁকা রাখলে ০ দেখাবে।"),
        F("per", "কত সময়ের জন্য", max=40, help="যেমন: প্রতি বছর, একবার"),
        F("perks", "সুবিধাগুলো", "textarea", max=1000, help="প্রতি লাইনে একটা সুবিধা লিখুন।"),
        F("featured", "বিশেষ (হাইলাইট) করুন", "checkbox")]},
    "recipient": {"label": "বৃত্তিপ্রাপ্ত", "plural": "বৃত্তিপ্রাপ্ত শিক্ষার্থী", "fields": [
        F("name", "নাম", required=True, max=80),
        F("cls", "শ্রেণি", max=40),
        F("year", "সাল", max=10),
        F("photo", "ছবি", "image")]},
}

# default order in the list pages
ORDER = {"notice": "sort.asc,created_at.desc", "event": "created_at.desc", "report": "sort.asc,created_at.desc",
         "committee": "sort.asc,created_at.asc", "leader": "sort.asc,created_at.desc", "history": "sort.asc,created_at.asc",
         "recipient": "sort.asc,created_at.desc", "faq": "sort.asc,created_at.asc", "plan": "sort.asc,created_at.asc"}


def summary(kind, d):
    g = d.get
    return {"notice": (g("title"), f"{g('cat', '')} · {g('date', '')}"),
            "event": (g("title"), f"{g('place', '')} · {str(g('date', ''))[:16].replace('T', ' ')}"),
            "report": (g("title"), f"{g('type', '')} · {g('year', '')}"),
            "committee": (g("name"), g("role")),
            "leader": (g("term"), f"{g('president', '')} / {g('secretary', '')}"),
            "history": (f"{g('year', '')} — {g('title', '')}", ""),
            "recipient": (g("name"), f"{g('cls', '')} · {g('year', '')}"),
            "faq": (g("q"), (g("a") or "")[:70]),
            "plan": (g("name"), f"৳ {g('fee') or '০'} · {g('per', '')}")}[kind]


def sniff(data):
    """Detect the real file type from its first bytes (the file name is never trusted)."""
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    if data[:5] == b"%PDF-":
        return "pdf"
    return None


def store_upload(db, storage, folder, fs, allowed):
    """Validate and upload one werkzeug FileStorage; returns its public URL."""
    data = fs.read(MAX_UPLOAD + 1)
    if len(data) > MAX_UPLOAD:
        raise ValueError("ফাইলটি ৪ মেগাবাইটের বেশি বড়।")
    kind = sniff(data)
    if kind not in allowed:
        raise ValueError("শুধু " + ", ".join(sorted(allowed)).upper() + " ফাইল দেওয়া যাবে।")
    return db.upload(f"{folder}/{uuid.uuid4().hex}.{kind}", data, allowed[kind])


def parse_form(db, kind, form, files, old=None):
    """→ (data, errors). Uploads happen here, so call it only after the CSRF check."""
    old = old or {}
    data, errors = {}, []
    for f in KINDS[kind]["fields"]:
        n, label, t = f["name"], f["label"], f["type"]
        if t == "checkbox":
            data[n] = form.get(n) == "on"
            continue
        if t in ("image", "file"):
            fs = files.get(n)
            cur = old.get(n, "")
            if form.get(n + "__remove") == "on" and cur:
                data[n] = ""
            else:
                data[n] = cur
            if fs and fs.filename:
                try:
                    data[n] = store_upload(db, "media", f"admin/{kind}", fs, IMAGE_TYPES if t == "image" else FILE_TYPES)
                except ValueError as e:
                    errors.append(f"{label}: {e}")
            if f["required"] and not data[n]:
                errors.append(f"{label} দিন।")
            continue
        v = (form.get(n) or "").strip()
        if f["required"] and not v:
            errors.append(f"{label} লিখুন।")
        if len(v) > f["max"] and t not in ("number",):
            errors.append(f"{label} {f['max']} অক্ষরের বেশি হয়েছে।")
            v = v[: f["max"]]
        if t == "number":
            if v and not re.fullmatch(r"\d{1,4}", v):
                errors.append(f"{label} শুধু সংখ্যা হবে।")
                v = ""
            data[n] = int(v) if v else None
        elif t == "date":
            if v and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", v):
                errors.append(f"{label} ঠিক নয়।")
                v = ""
            data[n] = v
        elif t == "datetime":
            if v and not re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}", v):
                errors.append(f"{label} ঠিক নয়।")
                v = ""
            data[n] = (v + ":00+06:00") if v else ""            # the school is in Bangladesh time
        elif t == "select":
            if v and f["options"] and v not in f["options"]:
                errors.append(f"{label} তালিকার বাইরের।")
                v = ""
            data[n] = v
        elif t == "profile":
            if v and not re.fullmatch(r"[0-9a-f\-]{36}", v):
                errors.append(f"{label} ঠিক নয়।")
                v = ""
            data[n] = v
        else:
            data[n] = v
    return data, errors


def used_files(data):
    return [v for v in data.values() if isinstance(v, str) and "/storage/v1/object/public/" in v]
