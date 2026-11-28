import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { sb, SESSION_KEY } from './supabase.js';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined);              // undefined = still checking
  const [hint] = useState(() => { try { return !!localStorage.getItem(SESSION_KEY); } catch { return false; } });
  useEffect(() => {
    let on = true;
    sb.auth.getSession().then(({ data }) => on && setSession(data.session || null)).catch(() => on && setSession(null));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s || null));
    return () => { on = false; data.subscription.unsubscribe(); };
  }, []);
  const value = useMemo(() => ({
    session, user: session ? session.user : null, ready: session !== undefined,
    loggedIn: session === undefined ? hint : !!session,
    signOut: async () => { try { await sb.auth.signOut(); } catch { /* ignore */ } setSession(null); }
  }), [session, hint]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
