// GET  /api/profiles          → approved member profiles (public fields only)
// GET  /api/profiles?id=ID    → { approved, pending } for one member (no private data)
// POST /api/profiles          → { id?, key?, profile } submit / resubmit for committee approval
//      The first submission returns { id, key }. The browser keeps the key; resubmissions must send it.
import { clean, newId, sha, body, image, putFile, putJson, listJson, handle } from './_lib.js';

export const PUBLIC = p => {
  const o = { id: p.id, name: p.name, batch: p.batch, section: p.section, prof: p.prof, designation: p.designation, org: p.org, university: p.university,
    city: p.city, country: p.country, bio: p.bio, career: p.career, photo: p.photo, avatar: p.avatar, photos: p.photos, cover: p.cover, facebook: p.facebook, linkedin: p.linkedin, at: p.at };
  if (p.showPhone) o.phone = p.phone;
  if (p.showEmail) o.email = p.email;
  return o;
};
const latestPerId = list => { const m = new Map(); list.forEach(p => { if (!m.has(p.id)) m.set(p.id, p); }); return [...m.values()]; };

export default function handler(req, res) {
  return handle(res, async () => {
    if (req.method === 'GET') {
      const approved = latestPerId(await listJson('profiles/approved/'));
      if (req.query.id) {
        const pending = (await listJson(`profiles/pending/${clean(req.query.id, 40)}-`)).length > 0;
        return res.status(200).json({ approved: approved.some(p => p.id === req.query.id), pending });
      }
      res.setHeader('Cache-Control', 's-maxage=20, stale-while-revalidate=120');
      return res.status(200).json(approved.map(PUBLIC));
    }
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'শুধু GET বা POST চলবে।' }); }

    const b = body(req), p = b.profile || {};
    let id = clean(b.id, 40), key = String(b.key || '');
    if (id) {   // resubmission: the key must match the one given at first submission
      const prev = [...await listJson(`profiles/approved/${id}-`), ...await listJson(`profiles/pending/${id}-`)];
      if (prev.length && prev[0].keyHash !== sha(key)) return res.status(403).json({ error: 'এই প্রোফাইল বদলানোর অনুমতি নেই।' });
    } else { id = newId(); key = newId() + newId(); }

    const name = clean(p.name, 80), batch = parseInt(p.batch, 10);
    if (!name) return res.status(400).json({ error: 'নাম লিখুন।' });
    if (!(batch >= 1940 && batch <= new Date().getFullYear())) return res.status(400).json({ error: 'সঠিক ব্যাচ দিন।' });
    const ts = Date.now().toString(36);
    const store = async (dataUrl, n) => { const img = image(dataUrl, 2 * 1024 * 1024); if (!img) return ''; return (await putFile(`profiles/img/${id}-${ts}-${n}.${img.ext}`, img.buf, img.type)).url; };
    const keepUrl = u => (/^https:\/\/[a-z0-9.-]+\.public\.blob\.vercel-storage\.com\//.test(u || '') ? u : '');
    const photo = p.photo && p.photo.startsWith('data:') ? await store(p.photo, 'p') : keepUrl(p.photo);
    const avatar = p.avatar && String(p.avatar).startsWith('data:') ? await store(p.avatar, 'a') : keepUrl(p.avatar);
    const cover = p.cover && String(p.cover).startsWith('data:') ? await store(p.cover, 'c') : keepUrl(p.cover);
    const photos = (await Promise.all((p.photos || []).slice(0, 6).map((u, i) => (String(u).startsWith('data:') ? store(u, i) : keepUrl(u))))).filter(Boolean);

    const rec = {
      id, keyHash: sha(key), status: 'pending', at: new Date().toISOString(),
      name, batch, section: clean(p.section, 30), prof: clean(p.prof, 60), designation: clean(p.designation, 60), org: clean(p.org, 100),
      university: clean(p.university, 100), city: clean(p.city, 60), country: clean(p.country, 60), bio: clean(p.bio, 1200),
      career: (Array.isArray(p.career) ? p.career : []).slice(0, 12).map(r => [clean(r[0], 60), clean(r[1], 200)]),
      phone: clean(p.phone, 30), email: clean(p.email, 100), facebook: clean(p.facebook, 200), linkedin: clean(p.linkedin, 200),
      showPhone: !!p.showPhone, showEmail: !!p.showEmail, photo, photos, cover, avatar
    };
    await putJson(`profiles/pending/${id}-${ts}.json`, rec);
    return res.status(201).json({ id, key, status: 'pending' });
  });
}
