# সাইট চালু করা (Supabase + যেকোনো হোস্টিং)

সাইটটা পুরোপুরি **স্ট্যাটিক** (HTML/CSS/JS)। সার্ভারের সব কাজ (লগইন, প্রোফাইল, ছবি, কমিটির অনুমোদন) করে **Supabase**।
তাই সাইটের ফাইলগুলো যেকোনো হোস্টিংয়ে রাখা যায়: cPanel হোস্টিং, Vercel, Netlify, GitHub Pages — নিজের ডোমেইনসহ।

`assets/config.js` ফাঁকা থাকলে সাইট **ডেমো মোডে** চলে (তথ্য শুধু ওই ব্রাউজারে থাকে)।

---

## ধাপ ১ — Supabase প্রজেক্ট
1. https://supabase.com এ অ্যাকাউন্ট খুলে **New project** বানান (Region: Singapore কাছে হয়)।
2. বাম পাশে **SQL Editor → New query**। `supabase/schema.sql` ফাইলের পুরো লেখা পেস্ট করে **Run** চাপুন।
   এতে টেবিল, নিরাপত্তার নিয়ম আর ছবির `media` স্টোরেজ তৈরি হয়ে যায়।

## ধাপ ২ — লগইনের কোড (ইমেইল)
1. **Authentication → Sign In / Providers → Email** চালু রাখুন।
2. **Authentication → Emails (Email Templates)**-এ **Magic Link** আর **Confirm signup** দুটো টেমপ্লেটেই
   লেখার মধ্যে কোডটা যোগ করুন, যেমন:
   ```html
   <h2>আপনার লগইন কোড: {{ .Token }}</h2>
   ```
   (না দিলে ইমেইলে শুধু লিংক যাবে, ৬ অঙ্কের কোড যাবে না।)
3. Supabase-এর নিজের ইমেইল সার্ভিস ঘণ্টায় অল্প কয়েকটা ইমেইল পাঠায় — শুধু পরীক্ষার জন্য।
   সবার জন্য চালুর আগে **Authentication → Emails → SMTP Settings**-এ নিজের SMTP দিন
   (যেমন Brevo, Resend বা ডোমেইনের ইমেইল হোস্টিং)।
4. **Authentication → URL Configuration → Site URL**-এ আপনার সাইটের ঠিকানা দিন (যেমন `https://alumni.example.com`)।

> **মোবাইলে SMS কোড চাইলে:** Authentication → Providers → **Phone** চালু করে একটা SMS সার্ভিস (Twilio, Vonage ইত্যাদি) যুক্ত করুন,
> তারপর `assets/config.js`-এ `window.LOGIN_METHOD = 'phone'` দিন। SMS-এর খরচ ওই সার্ভিসে দিতে হয়।

## ধাপ ৩ — সাইটকে Supabase-এর সাথে যুক্ত করা
**Project Settings → API** থেকে **Project URL** আর **anon public** key কপি করে `assets/config.js`-এ বসান:
```js
window.SUPABASE_URL = 'https://xxxxxxxx.supabase.co';
window.SUPABASE_ANON_KEY = 'eyJhbGciOi...';
```
anon key প্রকাশ্য থাকার জন্যই তৈরি; তথ্য সুরক্ষিত রাখে `schema.sql`-এর নিয়মগুলো।
**service_role** key কখনো সাইটে বসাবেন না।

## ধাপ ৪ — কমিটির অ্যাডমিন
1. কমিটির সদস্য প্রথমে সাইটে নিবন্ধন/লগইন করবেন।
2. তারপর Supabase **SQL Editor**-এ:
   ```sql
   insert into public.admins (user_id) select id from auth.users where email = 'committee@example.com';
   ```
3. এরপর তিনি `admin.html` খুললেই অনুমোদনের পাতা দেখবেন। আলাদা পাসওয়ার্ড লাগে না।

## ধাপ ৫ — হোস্টিংয়ে তোলা
**cPanel / সাধারণ হোস্টিং:** ফোল্ডারের সব ফাইল (`source/` আর `supabase/` বাদে) `public_html`-এ আপলোড করুন। ব্যাস।

**Vercel:** GitHub রিপোজিটরি Import → Framework **Other** → Deploy। Settings → Domains-এ নিজের ডোমেইন যুক্ত করুন।

**Netlify:** রিপোজিটরি যুক্ত করুন, Build command ফাঁকা, Publish directory `.`।

ডোমেইন বদলালে Supabase-এর **Site URL**-ও বদলে দিন।

---

## কোথায় কী আছে
| জিনিস | কোথায় |
|---|---|
| সদস্যের প্রোফাইল (খসড়া, জমা, প্রকাশিত) | টেবিল `profiles` |
| গ্যালারির ছবি | টেবিল `photos` + স্টোরেজ বাকেট `media` |
| কমিটির অ্যাডমিন | টেবিল `admins` |
| প্রকাশ্য প্রোফাইল (ফোন/ইমেইল সদস্য না চাইলে বাদ) | ভিউ `public_profiles` |

ক্যাটাগরির তালিকা `assets/data.js` (`PHOTO_CATS`)-এ আছে।
নমুনা সদস্য, নোটিশ, ইভেন্ট ইত্যাদিও এখনো `assets/data.js`-এ।
