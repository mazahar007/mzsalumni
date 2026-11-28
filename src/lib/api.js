import { sb } from './supabase.js';
import { LOGIN_METHOD, STORAGE_BUCKET } from './config.js';

const must = ({ data, error }) => { if (error) throw new Error(error.message || 'সার্ভারে সমস্যা হয়েছে'); return data; };
export const loginByEmail = LOGIN_METHOD !== 'phone';
const target = t => (loginByEmail ? { email: t } : { phone: t });

/* ---------- sign in (link or one-time code) ---------- */
export async function sendCode(to, create = true, next = '') {
  const back = new URL('/login', location.origin); if (next) back.searchParams.set('next', next);
  must(await sb.auth.signInWithOtp({ ...target(to), options: { shouldCreateUser: create, emailRedirectTo: back.href } }));
}
export async function verifyCode(to, token) {
  must(await sb.auth.verifyOtp({ ...target(to), token, type: loginByEmail ? 'email' : 'sms' }));
}
export const currentUser = async () => (await sb.auth.getUser()).data.user;

/* ---------- files ---------- */
const isData = v => typeof v === 'string' && v.startsWith('data:');
export async function uploadFile(file, name = 'file') {
  const u = await currentUser(); if (!u) throw new Error('লগইন করুন');
  const blob = typeof file === 'string' ? await (await fetch(file)).blob() : file;
  const ext = ({ 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' })[blob.type] || 'jpg';
  const path = `${u.id}/${name}-${Date.now().toString(36)}.${ext}`;
  must(await sb.storage.from(STORAGE_BUCKET).upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: false }));
  return { path, url: sb.storage.from(STORAGE_BUCKET).getPublicUrl(path).data.publicUrl };
}
// every picture still held as a data: URL is uploaded and replaced by its file link
export async function uploadImages(obj) {
  const out = { ...obj };
  for (const k of Object.keys(out)) {
    if (isData(out[k])) out[k] = (await uploadFile(out[k], k)).url;
    else if (Array.isArray(out[k]) && out[k].some(isData)) out[k] = await Promise.all(out[k].map((v, i) => (isData(v) ? uploadFile(v, k + i).then(r => r.url) : v)));
  }
  return out;
}

/* ---------- my profile ---------- */
export async function myProfile() {
  const u = await currentUser(); if (!u) return null;
  const rows = must(await sb.from('profiles').select('draft,status,published,draft_updated_at,submitted_at,approved_at,review_note').eq('id', u.id).limit(1));
  return rows[0] || null;
}
export async function saveDraft(draft) {
  const u = await currentUser(); if (!u) throw new Error('লগইন করুন');
  const clean = await uploadImages(draft);
  const { error } = await sb.from('profiles').update({ draft: clean }).eq('id', u.id).select('id').single();
  if (error) must(await sb.from('profiles').insert({ id: u.id, draft: clean }));      // first save creates the row
  return clean;
}
export const submitProfile = async () => must(await sb.rpc('submit_profile'));

/* ---------- public data ---------- */
export async function publicProfiles() {
  const rows = must(await sb.from('public_profiles').select('id,profile,approved_at').order('approved_at', { ascending: false }));
  return rows.map(r => ({ ...r.profile, id: r.id, at: r.approved_at }));
}
export async function publicProfile(id) {
  const rows = must(await sb.from('public_profiles').select('id,profile,approved_at').eq('id', id).limit(1));
  return rows[0] ? { ...rows[0].profile, id: rows[0].id, at: rows[0].approved_at } : null;
}
export const approvedPhotos = async () =>
  must(await sb.from('photos').select('id,name,batch,category,caption,url,created_at').eq('status', 'approved').order('created_at', { ascending: false }));
export async function addPhoto(meta, dataUrl) {
  const f = await uploadFile(dataUrl, 'gallery');
  must(await sb.from('photos').insert({ name: meta.name, batch: meta.batch, category: meta.category, caption: meta.caption || '', path: f.path, url: f.url }));
}

/* ---------- content the committee posts from the admin panel ---------- */
export async function contentRows(kind) {
  const rows = must(await sb.from('site_content').select('id,data,sort,created_at').eq('kind', kind).eq('published', true)
    .order('sort', { ascending: true }).order('created_at', { ascending: false }));
  return rows.map(r => ({ ...r.data, id: r.id, sort: r.sort, created_at: r.created_at }));
}
export async function settingRows() {
  const rows = must(await sb.from('site_settings').select('key,value'));
  return Object.fromEntries(rows.map(r => [r.key, r.value]));
}

/* ---------- right after a successful sign-in ---------- */
export const safeNext = n => (typeof n === 'string' && /^\/(?!\/)[\w\-/?=&%.#]*$/.test(n) ? n : '');
// first sign-in after the registration form: that form becomes the member's draft profile
export async function finishLogin() {
  let reg = null;
  try { reg = JSON.parse(sessionStorage.getItem('mzs.reg') || localStorage.getItem('mzs.reg') || 'null'); } catch { /* ignore */ }
  const mine = await myProfile();
  if (reg) { await saveDraft({ ...(mine ? mine.draft : {}), ...reg }); try { sessionStorage.removeItem('mzs.reg'); localStorage.removeItem('mzs.reg'); } catch { /* ignore */ } }
  else if (!mine) { const u = (await currentUser()) || {}; await saveDraft({ email: u.email || '', phone: u.phone || '' }); }
}
