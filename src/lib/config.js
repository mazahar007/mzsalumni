// Public values only (the anon key is meant to be public; the database rules protect the data).
// Override with VITE_* variables in Vercel → Settings → Environment Variables if the project changes.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://vqnhdahtyajekarimpej.supabase.co';
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZxbmhkYWh0eWFqZWthcmltcGVqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MDA5ODcsImV4cCI6MjExMTM3Njk4N30.Jhh17GiAWC0p4pJu5p0xEbpqjW6xRhd3EX_8ZaKenH4';
// 'email' = one-time code / link by email;  'phone' = SMS code (needs an SMS provider in Supabase)
export const LOGIN_METHOD = import.meta.env.VITE_LOGIN_METHOD || 'email';
export const STORAGE_BUCKET = 'media';
