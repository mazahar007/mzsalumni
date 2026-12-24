# ময়মনসিংহ জিলা স্কুল অ্যালামনাই (১৮৫৩)

স্ক্রল করলে খুলে যাওয়া গেট, রিয়েল-টাইম ৩D ক্যাম্পাসে হাঁটা, ৩D স্মৃতির সুড়ঙ্গ, সদস্য ডিরেক্টরি ও প্রোফাইল, ইভেন্ট, নোটিশ, মেধাবৃত্তি — আর কমিটির জন্য Python অ্যাডমিন প্যানেল।

| | |
|---|---|
| **ওয়েবসাইট** | React 18 + Vite + React Router (পরিষ্কার ঠিকানা, `.html` নেই) — `src/` |
| **অ্যাডমিন প্যানেল** | Python (Flask) — `admin_panel/`, ঠিকানা `/admin`, Vercel-এ `api/index.py` |
| **ডেটাবেস / লগইন / ছবি** | Supabase — `supabase/schema.sql` |
| **হোস্টিং** | Vercel (`vercel.json`) |

চালু করার ধাপ, এনভায়রনমেন্ট ভেরিয়েবল, সুপার এডমিন তৈরি, ডোমেইন বদলানো: **[DEPLOY.md](DEPLOY.md)**।

```
src/            React ওয়েবসাইট (pages/, components/, lib/)
public/         ছবি, ৩D স্কুল (school3d), গেটের শব্দ, MediaPipe (ব্যাকগ্রাউন্ড সরানোর মডেল)
admin_panel/    Flask অ্যাডমিন প্যানেল (views, templates, নিরাপত্তা)
api/index.py    Vercel-এ /admin-এর প্রবেশপথ
supabase/       schema.sql — ডেটাবেসের টেবিল ও নিয়ম
tests/          অ্যাডমিন প্যানেলের টেস্ট
source/         আসল ছবি ও ছবি বানানোর স্ক্রিপ্ট (সাইটে যায় না)
```

গেটের শব্দ: CC0 রেকর্ডিং, বিবরণ `public/sounds/CREDITS.txt`-এ। ৩D স্কুলের টেক্সচার ও আকাশ: CC0, বিবরণ `public/school3d/CREDITS.txt`-এ। ক্যাম্পাসের ছবি: Himel Photography।
পুরনো স্ট্যাটিক HTML সংস্করণ রাখা আছে ব্র্যাঞ্চ `static-html-backup`-এ।
