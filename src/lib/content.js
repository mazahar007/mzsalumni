import { useEffect, useState } from 'react';
import { contentRows, settingRows } from './api.js';

// tiny cache: the first page that asks fetches; later pages reuse and refresh quietly
const cache = new Map();
const subs = new Map();
function load(key, fn) {
  const p = fn().then(v => { cache.set(key, { ok: true, v }); return cache.get(key); },
                      e => { console.warn(key, e.message); cache.set(key, { ok: false, v: null }); return cache.get(key); });
  return p;
}
function useCached(key, fn, empty) {
  const [st, setSt] = useState(() => cache.get(key) || { loading: true, ok: true, v: empty });
  useEffect(() => {
    let on = true;
    load(key, fn).then(r => on && setSt({ loading: false, ok: r.ok, v: r.ok ? r.v : empty }));
    return () => { on = false; };
  }, [key]);                                                  // eslint-disable-line react-hooks/exhaustive-deps
  return st;
}
/** rows of one kind: { items, loading, failed } */
export function useContent(kind) {
  const st = useCached('c:' + kind, () => contentRows(kind), []);
  return { items: st.v || [], loading: !!st.loading, failed: !st.ok };
}
/** site settings: { contact:{…}, fund:{…}, membership:{…} } */
export function useSettings() {
  const st = useCached('settings', settingRows, {});
  return { settings: st.v || {}, loading: !!st.loading };
}
export const resetContentCache = () => cache.clear();
