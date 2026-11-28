/* Supabase data layer. Used only when assets/config.js has SUPABASE_URL and SUPABASE_ANON_KEY;
   otherwise DB.on is false and the pages keep their demo behaviour (data in this browser). */
(() => {
  const URL_ = (window.SUPABASE_URL || '').replace(/\/+$/, ''), KEY = window.SUPABASE_ANON_KEY || '';
  const on = !!(URL_ && KEY);
  const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.10/dist/umd/supabase.js';
  const BUCKET = 'media';
  let clientP = null;

  const client = () => clientP || (clientP = new Promise((res, rej) => {
    const go = () => res(window.supabase.createClient(URL_, KEY, { auth: { persistSession: true, autoRefreshToken: true } }));
    if (window.supabase && window.supabase.createClient) return go();
    const s = document.createElement('script'); s.src = LIB; s.onload = go; s.onerror = () => rej(new Error('Supabase লাইব্রেরি লোড হয়নি'));
    document.head.append(s);
  }));
  // a stored session exists (checked without waiting for the network, so the menu can draw at once)
  const sessionSync = () => {
    if (!on) return false;
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^sb-.*-auth-token$/.test(k)) return !!localStorage.getItem(k); } } catch (e) {}
    return false;
  };
  const must = ({ data, error }) => { if (error) throw new Error(error.message || 'সার্ভারে সমস্যা'); return data; };
  const uid = async () => { const { data } = await (await client()).auth.getUser(); return data.user ? data.user.id : null; };

  /* ---------- files ---------- */
  async function upload(dataUrl, name){
    const sb = await client(), id = await uid(); if (!id) throw new Error('লগইন করুন');
    const blob = await (await fetch(dataUrl)).blob();
    const ext = ({ 'image/png': 'png', 'image/webp': 'webp' })[blob.type] || 'jpg';
    const path = `${id}/${name}-${Date.now().toString(36)}.${ext}`;
    must(await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: false }));
    return { path, url: sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl };
  }
  const isData = v => typeof v === 'string' && v.startsWith('data:');
  // replace every picture still held as a data: URL by an uploaded file URL
  async function uploadImages(obj){
    const out = { ...obj };
    for (const k of Object.keys(out)) {
      if (isData(out[k])) out[k] = (await upload(out[k], k)).url;
      else if (Array.isArray(out[k]) && out[k].some(isData)) out[k] = await Promise.all(out[k].map((v, i) => (isData(v) ? upload(v, k + i).then(r => r.url) : v)));
    }
    return out;
  }

  /* ---------- sign in (one-time code) ---------- */
  const method = () => (window.LOGIN_METHOD === 'phone' ? 'phone' : 'email');
  const target = t => (method() === 'phone' ? { phone: t } : { email: t });
  // the email carries both a 6-digit code (if the template shows {{ .Token }}) and a link;
  // the link brings the member back to login.html, which finishes the sign-in
  async function sendCode(t, create = true, next = ''){
    const sb = await client();
    const back = new URL('login.html', location.href); if (next) back.searchParams.set('next', next);
    must(await sb.auth.signInWithOtp({ ...target(t), options: { shouldCreateUser: create, emailRedirectTo: back.href } }));
  }
  // arrived from the email link? (Supabase puts the session or an error in the address)
  const fromLink = () => /[#&](access_token|error_description)=|[?&]code=/.test(location.href);
  async function linkLogin(){
    const sb = await client();                          // creating the client reads the session from the address
    const err = new URLSearchParams(location.hash.slice(1)).get('error_description');
    if (err) throw new Error(err);
    for (let i = 0; i < 20; i++) { const { data } = await sb.auth.getSession(); if (data.session) return true; await new Promise(r => setTimeout(r, 150)); }
    return false;
  }
  async function verifyCode(t, code){
    const sb = await client();
    must(await sb.auth.verifyOtp({ ...target(t), token: code, type: method() === 'phone' ? 'sms' : 'email' }));
  }
  async function signOut(){ try { await (await client()).auth.signOut(); } catch (e) {} }

  /* ---------- my profile ---------- */
  async function myProfile(){
    const sb = await client(), id = await uid(); if (!id) return null;
    const rows = must(await sb.from('profiles').select('draft,status,published,draft_updated_at,submitted_at,approved_at').eq('id', id).limit(1));
    return rows[0] || null;
  }
  async function saveDraft(draft){
    const sb = await client(), id = await uid(); if (!id) throw new Error('লগইন করুন');
    const clean = await uploadImages(draft);
    const { error } = await sb.from('profiles').update({ draft: clean }).eq('id', id).select('id').single();
    if (error) must(await sb.from('profiles').insert({ id, draft: clean }));   // first save creates the row
    return clean;
  }
  async function submitProfile(){ return must(await (await client()).rpc('submit_profile')); }

  /* ---------- public lists ---------- */
  async function publicProfiles(){
    const rows = must(await (await client()).from('public_profiles').select('id,profile,approved_at').order('approved_at', { ascending: false }));
    return rows.map(r => ({ ...r.profile, id: r.id, at: r.approved_at }));
  }
  async function approvedPhotos(){
    return must(await (await client()).from('photos').select('id,name,batch,category,caption,url,created_at').eq('status', 'approved').order('created_at', { ascending: false }));
  }
  async function addPhoto(meta, dataUrl){
    const f = await upload(dataUrl, 'gallery');
    must(await (await client()).from('photos').insert({ name: meta.name, batch: meta.batch, category: meta.category, caption: meta.caption || '', path: f.path, url: f.url }));
  }

  /* ---------- committee ---------- */
  async function isAdmin(){ return !!must(await (await client()).rpc('is_admin')); }
  async function adminList(type, status){
    const sb = await client();
    if (type === 'photos') return must(await sb.from('photos').select('*').eq('status', status).order('created_at', { ascending: false }))
      .map(p => ({ ...p, at: p.created_at, _path: p.id }));
    const q = sb.from('profiles').select('id,submitted,published,status,submitted_at,approved_at');
    const rows = must(await (status === 'pending' ? q.eq('status', 'pending') : q.not('published', 'is', null)));
    return rows.map(r => ({ ...(status === 'pending' ? r.submitted : r.published), at: status === 'pending' ? r.submitted_at : r.approved_at, _path: r.id }));
  }
  async function adminAct(type, action, id){
    const sb = await client();
    if (type === 'photos') {
      if (action === 'approve') return must(await sb.from('photos').update({ status: 'approved', approved_at: new Date().toISOString() }).eq('id', id));
      const row = must(await sb.from('photos').select('path').eq('id', id).single());
      must(await sb.from('photos').delete().eq('id', id));
      if (row && row.path) await sb.storage.from(BUCKET).remove([row.path]);
      return;
    }
    const fn = { approve: 'approve_profile', reject: 'reject_profile', remove: 'unpublish_profile' }[action];
    return must(await sb.rpc(fn, { uid: id }));
  }

  window.DB = { on, client, sessionSync, method, sendCode, verifyCode, fromLink, linkLogin, signOut, upload, uploadImages,
    myProfile, saveDraft, submitProfile, publicProfiles, approvedPhotos, addPhoto, isAdmin, adminList, adminAct };
})();
