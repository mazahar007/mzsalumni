import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

// Tests (vite build --mode test) may inject a fake client; this branch is removed from production builds.
const fake = import.meta.env.MODE === 'test' && typeof window !== 'undefined' ? window.__SB_FAKE__ : null;

export const sb = fake || createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});
// where supabase-js keeps the session; lets the menu know a member is signed in before the network answers
export const SESSION_KEY = fake ? 'sb-fake-auth-token' : `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`;
