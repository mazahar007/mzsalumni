// Committee moderation. Every call needs the header  x-admin-key: <ADMIN_PASSWORD>
// GET  /api/admin?type=photos|profiles&status=pending|approved
// POST /api/admin  { type: 'photos'|'profiles', action: 'approve'|'reject'|'remove', path }
import { isAdmin, body, listJson, putJson, del, handle } from './_lib.js';

const ROOT = { photos: 'gallery', profiles: 'profiles' };

export default function handler(req, res) {
  return handle(res, async () => {
    if (!process.env.ADMIN_PASSWORD) return res.status(503).json({ error: 'সার্ভারে ADMIN_PASSWORD সেট করা হয়নি।' });
    if (!isAdmin(req)) return res.status(401).json({ error: 'পাসওয়ার্ড ভুল।' });
    res.setHeader('Cache-Control', 'no-store');

    if (req.method === 'GET') {
      const type = ROOT[req.query.type] ? req.query.type : 'photos';
      const status = req.query.status === 'approved' ? 'approved' : 'pending';
      const items = await listJson(`${ROOT[type]}/${status}/`);
      return res.status(200).json(items.map(({ keyHash, ...o }) => o));
    }
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'শুধু GET বা POST চলবে।' }); }

    const { type, action, path } = body(req);
    const root = ROOT[type];
    if (!root || !/^[a-z]+\/(pending|approved)\/[a-z0-9-]+\.json$/.test(path || '') || !path.startsWith(root + '/')) return res.status(400).json({ error: 'ভুল অনুরোধ।' });
    const [item] = (await listJson(path.replace(/\.json$/, ''))).filter(o => o._path === path);
    if (!item) return res.status(404).json({ error: 'আইটেমটি পাওয়া যায়নি (হয়তো আগেই বদলানো হয়েছে)।' });
    const { _blob, _path, ...rec } = item;
    const files = type === 'photos' ? [rec.url] : [rec.photo, rec.cover, rec.avatar, ...(rec.photos || [])];

    if (action === 'approve' && path.includes('/pending/')) {
      rec.status = 'approved'; rec.approvedAt = new Date().toISOString();
      await putJson(path.replace('/pending/', '/approved/'), rec);
      await del(_blob);
      if (type === 'profiles') {   // keep only the newest approved version of this member
        const older = (await listJson(`profiles/approved/${rec.id}-`)).filter(o => o._path !== path.replace('/pending/', '/approved/'));
        const keep = new Set([rec.photo, rec.cover, rec.avatar, ...(rec.photos || [])]);
        for (const o of older) { await del([o._blob, ...[o.photo, o.cover, o.avatar, ...(o.photos || [])].filter(u => u && !keep.has(u))]); }
      }
      return res.status(200).json({ ok: true });
    }
    if (action === 'reject' || action === 'remove') {
      let shared = new Set();
      if (type === 'profiles') {   // never delete images that another version of this profile still uses
        const others = [...await listJson(`profiles/approved/${rec.id}-`), ...await listJson(`profiles/pending/${rec.id}-`)].filter(o => o._path !== path);
        others.forEach(o => [o.photo, o.cover, o.avatar, ...(o.photos || [])].forEach(u => shared.add(u)));
      }
      await del([_blob, ...files.filter(u => u && !shared.has(u))]);
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: 'ভুল অনুরোধ।' });
  });
}
