// GET  /api/photos  → approved gallery photos (public)
// POST /api/photos  → { name, batch, category, caption, image } ; saved as PENDING until the committee approves it
import { CATS, clean, newId, body, image, putFile, putJson, listJson, strip, handle } from './_lib.js';

export default function handler(req, res) {
  return handle(res, async () => {
    if (req.method === 'GET') {
      res.setHeader('Cache-Control', 's-maxage=20, stale-while-revalidate=120');
      return res.status(200).json((await listJson('gallery/approved/')).map(strip));
    }
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'শুধু GET বা POST চলবে।' }); }
    const b = body(req);
    const name = clean(b.name, 80), caption = clean(b.caption, 200), batch = parseInt(b.batch, 10), cat = CATS.indexOf(b.category);
    if (!name) return res.status(400).json({ error: 'নাম লিখুন।' });
    if (!(batch >= 1940 && batch <= new Date().getFullYear())) return res.status(400).json({ error: 'সঠিক ব্যাচ বেছে নিন।' });
    if (cat < 0) return res.status(400).json({ error: 'ক্যাটাগরি বেছে নিন।' });
    const img = image(b.image);
    if (!img) return res.status(400).json({ error: 'ছবিটি JPG, PNG বা WEBP হতে হবে এবং ৩ MB-এর ছোট।' });
    const id = newId();
    const file = await putFile(`gallery/img/${batch}-${cat}-${id}.${img.ext}`, img.buf, img.type);
    const meta = { id, type: 'photo', name, batch, category: CATS[cat], caption, url: file.url, at: new Date().toISOString(), status: 'pending' };
    await putJson(`gallery/pending/${id}.json`, meta);
    return res.status(201).json({ id, status: 'pending' });
  });
}
