# সাইট চালু করা — Vercel + Supabase

সাইটের তিনটা অংশ:

| অংশ | প্রযুক্তি | কোথায় |
|---|---|---|
| **ওয়েবসাইট** (সদস্যরা যা দেখে) | React (Vite) | `https://mzsalumni.vercel.app` |
| **অ্যাডমিন প্যানেল** | Python (Flask) | `https://mzsalumni.vercel.app/admin` |
| **ডেটাবেস, লগইন, ছবির স্টোরেজ** | Supabase | supabase.com |

দুটোই একই Vercel প্রজেক্টে একই ডোমেইনে চলে। ডোমেইন কিনলে (`mzsalumni.org`) অ্যাডমিন প্যানেল আপনা থেকেই `mzsalumni.org/admin` হয়ে যাবে — কোড বদলাতে হবে না।
ওয়েবসাইটের কোনো পাতার ঠিকানায় `.html` নেই (`/directory`, `/notice`, `/gallery` …)।

---

## ধাপ ১ — Supabase ডেটাবেস

1. Supabase → **SQL Editor → New query** → `supabase/schema.sql` ফাইলের **পুরো লেখা** পেস্ট করে **Run**।
   (আগে একবার চালিয়ে থাকলেও আবার চালানো নিরাপদ — যা নেই শুধু সেটাই যোগ হয়। **নতুন অংশ (PART 2) না চালালে অ্যাডমিন প্যানেল ও নোটিশ/ইভেন্ট কাজ করবে না।**)

## ধাপ ২ — সদস্যদের লগইন (ইমেইল কোড/লিংক)

1. **Authentication → Sign In / Providers → Email** চালু রাখুন।
2. **Authentication → URL Configuration**
   - **Site URL:** `https://mzsalumni.vercel.app`
   - **Redirect URLs** এ যোগ করুন: `https://mzsalumni.vercel.app/**` (ডোমেইন কেনার পর `https://mzsalumni.org/**`ও)।
3. **Custom SMTP (বাধ্যতামূলক):** Supabase-এর নিজের ইমেইল সার্ভিস শুধু আপনার টিমের সদস্যদের ইমেইলে পাঠায় আর ঘণ্টায় খুব কম পাঠায়।
   বাকি সবার কাছে কোড/লিংক পাঠাতে **Authentication → Emails → SMTP Settings**-এ নিজের SMTP দিন (Brevo, Resend, Gmail ইত্যাদি)।
   SMTP চালু করলে **Email Templates → Magic Link/Confirm signup**-এ `{{ .Token }}` যোগ করে ৬ অঙ্কের কোডও পাঠাতে পারবেন (না দিলে শুধু লিংক যাবে — সেটাও লগইনে কাজ করে)।

## ধাপ ৩ — API কী

**Project Settings → API**-তে দুটো কী আছে:

- **anon / public** key — ওয়েবসাইটে ইতিমধ্যে বসানো আছে (`src/lib/config.js`)। এটা প্রকাশ্য থাকার জন্যই; তথ্য সুরক্ষিত রাখে `schema.sql`-এর নিয়ম।
- **service_role** key — **গোপন।** এটা দিয়ে ডেটাবেসের সব নিয়ম পেরিয়ে যাওয়া যায়। **কোডে, গিটে বা কাউকে পাঠাবেন না।** শুধু Vercel-এর Environment Variable-এ রাখবেন (ধাপ ৪)। কখনো ফাঁস হলে Supabase-এ **Reset** করে নতুন কী Vercel-এ দিন।

## ধাপ ৪ — Vercel

1. vercel.com → **Add New → Project** → GitHub রিপোজিটরি `mzsalumni` Import। Framework **Vite** আপনা থেকে ধরা পড়ে (`vercel.json` সব ঠিক করে দেয়)।
2. **Settings → Environment Variables** এ চারটা দিন (Production-এ):

   | নাম | মান |
   |---|---|
   | `SUPABASE_URL` | `https://vqnhdahtyajekarimpej.supabase.co` (আপনার Project URL) |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase-এর **service_role** key |
   | `FLASK_SECRET_KEY` | যেকোনো লম্বা এলোমেলো লেখা (৪০+ অক্ষর) — লগইন সেশন সই করতে লাগে। বানাতে: `python3 -c "import secrets;print(secrets.token_hex(32))"` |
   | `ADMIN_SETUP_KEY` | নিজের বানানো একটা গোপন শব্দ — শুধু প্রথম সুপার এডমিন তৈরির সময় লাগবে |

3. **Deploy** (বা Environment Variable দেওয়ার পর **Redeploy**)।

## ধাপ ৫ — সুপার এডমিন তৈরি

1. `https://mzsalumni.vercel.app/admin/setup` খুলুন।
2. `ADMIN_SETUP_KEY`, নিজের নাম, ইমেইল আর পাসওয়ার্ড (অন্তত ১০ অক্ষর, অক্ষর + সংখ্যা) দিন।
3. সুপার এডমিন **একজনই** হয় — তৈরির পর `/admin/setup` চিরতরে বন্ধ। চাইলে তখন Vercel থেকে `ADMIN_SETUP_KEY` মুছে দিতে পারেন।

## ধাপ ৬ — বাকি এডমিনরা

- নতুন এডমিন `/admin/register`-এ আবেদন করেন → অবস্থা **অপেক্ষায়**।
- সুপার এডমিন **এডমিন তালিকা** পাতা থেকে **অনুমোদন** দিলে তিনি লগইন করতে পারেন। সুপার এডমিন চাইলে স্থগিত বা মুছতে পারেন।

### কে কী করতে পারেন

| কাজ | এডমিন | সুপার এডমিন |
|---|---|---|
| সদস্য প্রোফাইল অনুমোদন/ফেরত/নামানো | ✓ | ✓ |
| গ্যালারির ছবি অনুমোদন, মোছা, সরাসরি যোগ | ✓ | ✓ |
| নোটিশ, ইভেন্ট, প্রতিবেদন, কমিটি, সাবেক নেতৃবৃন্দ, ইতিহাস, বৃত্তিপ্রাপ্ত — যোগ/সম্পাদনা/প্রকাশ/মোছা | ✓ | ✓ |
| সদস্য অ্যাকাউন্টের লগইন বন্ধ/চালু | ✓ | ✓ |
| সদস্য তালিকা CSV ডাউনলোড, প্রোফাইলের তথ্য সম্পাদনা, সার্চ/ফিল্টার | ✓ | ✓ |
| ইভেন্ট নিবন্ধনের তালিকা ও CSV | ✓ | ✓ |
| সাধারণ জিজ্ঞাসা (FAQ) ও সদস্যপদের ধরন-ফি-সুবিধা সম্পাদনা | ✓ | ✓ |
| সদস্যদের চ্যাটে উত্তর দেওয়া | ✓ | ✓ |
| যোগাযোগ বার্তা ও বৃত্তির আবেদন দেখা | ✓ | ✓ |
| সদস্য অ্যাকাউন্ট চিরতরে মোছা | — | ✓ |
| এডমিন অনুমোদন/স্থগিত/মোছা | — | ✓ |
| সাইটের সেটিংস (যোগাযোগ, তহবিল, ফি), নমুনা তথ্য বসানো | — | ✓ |
| কাজের লগ (কে কী করেছে) | — | ✓ |

## ধাপ ৭ — প্রথম কনটেন্ট

অ্যাডমিন প্যানেলে ঢুকে **সেটিংস** পাতায় ইমেইল/ফোন/ফেসবুক আর তহবিলের সংখ্যা দিন। তারপর নোটিশ, ইভেন্ট, কমিটি ইত্যাদি যোগ করুন।
নতুন সাইটে **সেটিংস → নমুনা তথ্য বসান** চাপলে প্রতিটি তালিকায় কয়েকটা নমুনা **লুকানো** অবস্থায় যোগ হয় — সম্পাদনা করে নিজে প্রকাশ করুন।
যা **প্রকাশিত** শুধু সেটাই ওয়েবসাইটে দেখা যায়।

> ফাইল আপলোড (ছবি/PDF) সর্বোচ্চ **৪ মেগাবাইট** — এটা Vercel-এর সীমা। বড় ছবি আগে ছোট করে নিন।

---

## ডোমেইন কিনলে (`mzsalumni.org`)

1. Vercel → **Settings → Domains** → `mzsalumni.org` যোগ করে ডোমেইনের DNS-এ Vercel যা বলে তা বসান।
2. Supabase → **Authentication → URL Configuration**-এ Site URL বদলে `https://mzsalumni.org` দিন আর Redirect URLs-এ `https://mzsalumni.org/**` যোগ করুন।
3. ব্যস। অ্যাডমিন প্যানেল এখন `https://mzsalumni.org/admin`। অ্যাডমিন লগইন কুকি ডোমেইন-ভিত্তিক, তাই নতুন ডোমেইনে একবার আবার লগইন করতে হবে।

---

## নিজের কম্পিউটারে চালানো (ডেভেলপারদের জন্য)

```bash
npm install
npm run dev                                   # ওয়েবসাইট: http://localhost:5173
```

অ্যাডমিন প্যানেল আলাদা টার্মিনালে:

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
export SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... FLASK_SECRET_KEY=dev-secret ADMIN_SETUP_KEY=dev-key
export ADMIN_DEV=1                            # শুধু লোকাল http-এর জন্য (কুকি Secure বন্ধ); Vercel-এ কখনো দেবেন না
flask --app api.index run --port 5000         # http://localhost:5000/admin
```

`npm run dev` আপনা থেকে `/admin` লোকাল Flask-এ পাঠায় (`vite.config.js`)।

টেস্ট (অ্যাডমিন প্যানেল, নকল ডেটাবেসে):

```bash
pip install pytest && python -m pytest tests -q
```

---

## নিরাপত্তা — কী কী আছে

- পাসওয়ার্ড **PBKDF2-SHA256 (৬ লক্ষ ধাপ)** দিয়ে হ্যাশ করে রাখা হয়; আসল পাসওয়ার্ড কোথাও থাকে না।
- ৫ বার ভুল পাসওয়ার্ড দিলে অ্যাকাউন্ট ১৫ মিনিট বন্ধ।
- লগইন কুকি `HttpOnly`, `Secure`, `SameSite=Lax`, শুধু `/admin` পথে, ৮ ঘণ্টার মেয়াদ। প্রতিটি অনুরোধে ডেটাবেসে আবার যাচাই হয় — স্থগিত করলে বা পাসওয়ার্ড বদলালে পুরনো সেশন সাথে সাথে বাতিল।
- প্রতিটি ফর্মে **CSRF টোকেন**; কড়া **CSP** (ইনলাইন স্ক্রিপ্ট শুধু নন্স দিয়ে), `X-Frame-Options: DENY`।
- সুপার এডমিন ডেটাবেস-স্তরেই একজনের বেশি হতে পারে না (ইউনিক ইনডেক্স)।
- ফাইল আপলোডে ফাইলের আসল ধরন বাইট দেখে যাচাই হয় (নাম নয়) — শুধু JPG/PNG/WEBP/PDF।
- সদস্যের ফোন, ইমেইল, জন্মতারিখ, রক্তের গ্রুপ — প্রকাশিত কপিতে যায় না (ফোন/ইমেইল শুধু সদস্য নিজে "দেখাব" বললে)।
- `staff` আর `audit_log` টেবিলে কোনো পাবলিক নিয়মই নেই — শুধু service_role পারে।

## যা না জানলে ঝামেলা হতে পারে

- **`/admin` খুললে "সেটআপ বাকি"** — Vercel-এর Environment Variable তিনটা (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `FLASK_SECRET_KEY`) দেওয়া হয়নি বা দেওয়ার পর Redeploy হয়নি।
- **"ডেটাবেস সমস্যা … Could not find the table"** — `schema.sql`-এর নতুন অংশ চালানো হয়নি।
- **সদস্যের কাছে লগইন ইমেইল যাচ্ছে না** — Custom SMTP বসেনি (ধাপ ২.৩)।
- **সুপার এডমিনের পাসওয়ার্ড ভুলে গেলে** — Supabase **Table Editor → staff**-এ ওই সারির `password_hash` ফাঁকা করা যায় না; সবচেয়ে সহজ: সারিটা মুছে `ADMIN_SETUP_KEY` ফিরিয়ে দিয়ে `/admin/setup` আবার করুন।
