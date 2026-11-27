/* =====================================================================
   Supabase connection. Fill these two values from
   Supabase → Project Settings → API  ("Project URL" and the "anon public" key).
   The anon key is meant to be public; the database rules (supabase/schema.sql) protect the data.
   Leave them empty to run the site in demo mode (data stays in this browser only).
   ===================================================================== */
window.SUPABASE_URL = 'https://vqnhdahtyajekarimpej.supabase.co';
window.SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZxbmhkYWh0eWFqZWthcmltcGVqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MDA5ODcsImV4cCI6MjExMTM3Njk4N30.Jhh17GiAWC0p4pJu5p0xEbpqjW6xRhd3EX_8ZaKenH4';
/* 'email' = one-time code by email (free, built into Supabase)
   'phone' = one-time code by SMS (needs an SMS provider set up in Supabase → Authentication → Providers → Phone) */
window.LOGIN_METHOD = 'email';
