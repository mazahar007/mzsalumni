/* =====================================================================
   Supabase connection. Fill these two values from
   Supabase → Project Settings → API  ("Project URL" and the "anon public" key).
   The anon key is meant to be public; the database rules (supabase/schema.sql) protect the data.
   Leave them empty to run the site in demo mode (data stays in this browser only).
   ===================================================================== */
window.SUPABASE_URL = 'https://vqnhdahtyajekarimpej.supabase.co';
window.SUPABASE_ANON_KEY = '';
/* 'email' = one-time code by email (free, built into Supabase)
   'phone' = one-time code by SMS (needs an SMS provider set up in Supabase → Authentication → Providers → Phone) */
window.LOGIN_METHOD = 'email';
