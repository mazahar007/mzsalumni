// Shared helpers for the API functions (files starting with "_" are not deployed as endpoints).
import { put, list, del } from '@vercel/blob';
import { timingSafeEqual, createHash } from 'node:crypto';

export const CATS = ['ক্লাসরুম', 'খেলার মাঠ', 'বিদায় অনুষ্ঠান', 'পুনর্মিলনী', 'বিজ্ঞান মেলা', 'বার্ষিক ক্রীড়া', 'সাংস্কৃতিক সন্ধ্যা', 'শিক্ষা সফর'];
export const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const sha = s => createHash('sha256').update(String(s)).digest('hex');
export const body = req => (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}));

const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
/** data URL → { buf, type, ext } or null */
export function image(dataUrl, maxBytes = 3 * 1024 * 1024) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || '');
  if (!m) return null;
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > maxBytes) return null;
  return { buf, type: m[1], ext: TYPES[m[1]] };
}
export const putFile = (path, data, type) => put(path, data, { access: 'public', contentType: type, addRandomSuffix: false });
export const putJson = (path, obj) => putFile(path, JSON.stringify(obj), 'application/json');
export { del };

/** every JSON blob under a prefix, parsed, with its blob url/pathname attached */
export async function listJson(prefix) {
  const blobs = []; let cursor;
  do { const r = await list({ prefix, cursor, limit: 1000 }); blobs.push(...r.blobs); cursor = r.hasMore ? r.cursor : null; } while (cursor);
  const js = blobs.filter(b => b.pathname.endsWith('.json'));
  const out = await Promise.all(js.map(b => fetch(b.url).then(r => (r.ok ? r.json() : null)).then(o => o && Object.assign(o, { _blob: b.url, _path: b.pathname })).catch(() => null)));
  return out.filter(Boolean).sort((a, b) => (b.at || '').localeCompare(a.at || ''));
}

/** committee login: header "x-admin-key" must equal the ADMIN_PASSWORD environment variable */
export function isAdmin(req) {
  const want = process.env.ADMIN_PASSWORD || '';
  const got = String(req.headers['x-admin-key'] || '');
  if (!want || !got) return false;
  const a = Buffer.from(sha(want)), b = Buffer.from(sha(got));
  return timingSafeEqual(a, b);
}

export const strip = o => { const { _blob, _path, keyHash, ...rest } = o; return rest; };
export async function handle(res, fn) {
  try { return await fn(); }
  catch (err) { console.error(err); return res.status(500).json({ error: 'সার্ভারে সমস্যা হয়েছে। একটু পরে আবার চেষ্টা করুন।' }); }
}
