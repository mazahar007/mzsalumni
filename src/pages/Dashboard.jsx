import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import './Dashboard.css';
import Page from '../components/Page.jsx';
import { Reveal } from '../components/Fx.jsx';
import { TLink, useGo } from '../components/Transition.jsx';
import { useAuth } from '../lib/auth.jsx';
import { myProfile, saveDraft, submitProfile } from '../lib/api.js';
import { cutOut, renderCover, segmenter, COVER_W, COVER_H } from '../lib/imaging.js';
import { bn, loadImg, portrait, shrink } from '../lib/util.js';
import { NAV } from '../data/constants.js';

const YEARS = Array.from({ length: new Date().getFullYear() - 1940 + 1 }, (_, i) => new Date().getFullYear() - i);
const TABS = [['basic', 'মৌলিক তথ্য'], ['work', 'পেশা ও কর্মজীবন'], ['photos', 'ছবি ও স্মৃতি'], ['privacy', 'যোগাযোগ ও গোপনীয়তা'], ['account', 'অ্যাকাউন্ট']];
const CHECK = { basic: ['photo', 'name', 'batch', 'city', 'bio'], work: ['prof', 'org', 'designation', 'career'], photos: ['photos'], privacy: ['phone', 'email'], account: [] };
const SKIP = ['reviewState', 'photoCut', 'photoCutTried'];
const filled = (me, k) => (Array.isArray(me[k]) ? me[k].length > 0 : !!String(me[k] ?? '').trim());
const STATE = {
  draft: ['খসড়া', 'প্রোফাইল এখনো জমা দেওয়া হয়নি', 'তথ্য পূরণ শেষ হলে কমিটির অনুমোদনের জন্য জমা দিন। অনুমোদনের পর ডিরেক্টরিতে সবাই দেখতে পাবে।', 'অনুমোদনের জন্য জমা দিন →'],
  pending: ['অনুমোদনের অপেক্ষায়', 'কমিটির অনুমোদনের অপেক্ষায়', 'জমা দেওয়া হয়েছে। কমিটি যাচাই করলে ডিরেক্টরিতে প্রকাশ হবে।', 'আবার জমা দিন'],
  approved: ['অনুমোদিত', '✓ প্রোফাইল অনুমোদিত', 'আপনার প্রোফাইল ডিরেক্টরিতে সবার জন্য দেখা যাচ্ছে।', 'ডিরেক্টরিতে দেখুন →'],
  changed: ['পরিবর্তন জমা হয়নি', 'নতুন পরিবর্তন জমা দেওয়া হয়নি', 'অনুমোদনের পর তথ্য বদলেছেন। পরিবর্তনগুলো প্রকাশ করতে আবার জমা দিন।', 'পরিবর্তন জমা দিন →']
};

/* ---------- a floating-label field ---------- */
function Field({ id, label, me, set, full, type = 'text', options, fmt, textarea, max, hint, auto }) {
  const v = me[id] ?? '', cls = full ? 'field full' : 'field';
  if (textarea) return <div className={cls}><textarea id={'d-' + id} placeholder=" " maxLength={max || 1200} value={v} onChange={e => set(id, e.target.value)}></textarea><label htmlFor={'d-' + id}>{label}</label>{hint && <div className="hint">{hint}</div>}</div>;
  if (options) return <div className={cls}><select id={'d-' + id} value={v} onChange={e => set(id, id === 'batch' ? +e.target.value : e.target.value)}><option value="" disabled hidden></option>{options.map(o => <option key={o} value={o}>{fmt ? fmt(o) : o}</option>)}</select><label htmlFor={'d-' + id}>{label}</label></div>;
  return <div className={cls}><input id={'d-' + id} type={type} value={v} placeholder=" " autoComplete={auto} onChange={e => set(id, e.target.value)} /><label htmlFor={'d-' + id}>{label}</label>{hint && <div className="hint">{hint}</div>}</div>;
}

/* ---------- round cropper (Facebook style) ---------- */
function CropDialog({ src, onDone }) {
  const area = useRef(), [im, setIm] = useState(null), [z, setZ] = useState(1), [t, setT] = useState({ x: 0, y: 0 }), [W, setW] = useState(0), drag = useRef(null);
  useEffect(() => { loadImg(src).then(i => { setIm(i); requestAnimationFrame(() => { const w = area.current.clientWidth, s = Math.max(w / i.width, w / i.height); setW(w); setT({ x: (w - i.width * s) / 2, y: Math.min(0, (w - i.height * s) * .25) }); area.current.focus(); }); }); }, [src]);
  const base = im && W ? Math.max(W / im.width, W / im.height) : 1, s = base * z;
  const clampT = (x, y, sc = s) => im ? { x: Math.min(0, Math.max(W - im.width * sc, x)), y: Math.min(0, Math.max(W - im.height * sc, y)) } : { x, y };
  const tc = clampT(t.x, t.y);
  const zoom = nz => {   // zoom around the centre of the circle
    const cx = (W / 2 - tc.x) / s, cy = (W / 2 - tc.y) / s, ns = base * nz;
    setZ(nz); setT(clampT(W / 2 - cx * ns, W / 2 - cy * ns, ns));
  };
  useEffect(() => { const k = e => { if (e.key === 'Escape') onDone(null); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [onDone]);
  const down = e => { drag.current = { x: e.clientX, y: e.clientY, tx: tc.x, ty: tc.y }; area.current.setPointerCapture(e.pointerId); area.current.classList.add('drag'); };
  const move = e => { const d = drag.current; if (d) setT({ x: d.tx + e.clientX - d.x, y: d.ty + e.clientY - d.y }); };
  const up = () => { drag.current = null; area.current.classList.remove('drag'); };
  const key = e => { const k = { ArrowLeft: [10, 0], ArrowRight: [-10, 0], ArrowUp: [0, 10], ArrowDown: [0, -10] }[e.key]; if (!k) return; e.preventDefault(); setT(clampT(tc.x + k[0], tc.y + k[1])); };
  const save = () => { const size = W / s, o = document.createElement('canvas'); o.width = o.height = 600; o.getContext('2d').drawImage(im, -tc.x / s, -tc.y / s, size, size, 0, 0, 600, 600); onDone(o.toDataURL('image/jpeg', .88)); };
  useEffect(() => { const a = area.current; const w = e => { e.preventDefault(); setZ(v => Math.min(3, Math.max(1, v - e.deltaY * .002))); }; a.addEventListener('wheel', w, { passive: false }); return () => a.removeEventListener('wheel', w); }, []);
  return (
    <div className="crop on" id="crop" role="dialog" aria-modal="true" aria-label="প্রোফাইল ছবি ক্রপ করুন">
      <div className="crop-card">
        <header><b>প্রোফাইল ছবি ক্রপ করুন</b><button type="button" onClick={() => onDone(null)} aria-label="বন্ধ করুন">×</button></header>
        <div className="crop-area" ref={area} tabIndex={0} aria-label="ছবি টেনে সরান" onPointerDown={down} onPointerMove={move} onPointerUp={up} onKeyDown={key}>
          <img src={src} alt="" style={{ transform: `translate(${tc.x}px,${tc.y}px) scale(${s})` }} /></div>
        <div className="crop-zoom"><span>−</span><input type="range" min="1" max="3" step="0.01" value={z} onChange={e => zoom(+e.target.value)} aria-label="জুম" /><span>+</span></div>
        <p>ছবি টেনে বা তীর চিহ্ন দিয়ে সরান, স্লাইডার দিয়ে ছোট-বড় করুন। গোলের ভেতরের অংশটাই প্রোফাইলে দেখাবে।</p>
        <footer><button className="btn ghost" type="button" onClick={() => onDone(null)}>বাতিল</button><button className="btn" type="button" onClick={save}>সংরক্ষণ করুন</button></footer>
      </div>
    </div>
  );
}

/* ---------- cover photo with drag-to-reposition ---------- */
function Cover({ me, patch, toast }) {
  const box = useRef(), root = useRef(), [repo, setRepo] = useState(null), [busy, setBusy] = useState(false), [shown, setShown] = useState(false), drag = useRef(null);
  useEffect(() => { const n = document.getElementById('nav'); const f = () => n && root.current && root.current.style.setProperty('--navh', n.offsetHeight + 'px'); f(); addEventListener('resize', f); requestAnimationFrame(() => setShown(true)); return () => removeEventListener('resize', f); }, []);
  const url = me.coverSrc || me.cover || '/art/campus-1.webp';
  const [x, y] = repo ? repo.pos : (me.coverPos || [50, 50]);
  const start = (src, isNew) => loadImg(src).then(im => { setRepo({ src, im, pos: (isNew ? [50, 50] : (me.coverPos || [50, 50])).slice() }); box.current.focus({ preventScroll: true }); });
  const move = (dx, dy) => setRepo(r => {
    if (!r) return r;
    const R = box.current.getBoundingClientRect(), s = Math.max(R.width / r.im.width, R.height / r.im.height), ox = r.im.width * s - R.width, oy = r.im.height * s - R.height, pos = r.pos.slice();
    if (ox > 1) pos[0] = Math.min(100, Math.max(0, pos[0] - dx / ox * 100));
    if (oy > 1) pos[1] = Math.min(100, Math.max(0, pos[1] - dy / oy * 100));
    return { ...r, pos };
  });
  const save = async () => {
    if (!repo) return; setBusy(true);
    const pos = repo.pos.map(v => Math.round(v * 10) / 10);
    const cover = await renderCover(repo.src, pos);
    patch({ coverSrc: repo.src, coverPos: pos, cover }); setBusy(false); setRepo(null); toast('কভার ছবি সংরক্ষণ হয়েছে');
  };
  const down = e => { if (!repo || e.target.closest('button')) return; drag.current = { x: e.clientX, y: e.clientY }; box.current.setPointerCapture(e.pointerId); box.current.classList.add('drag'); };
  const mv = e => { if (!drag.current) return; move(e.clientX - drag.current.x, e.clientY - drag.current.y); drag.current = { x: e.clientX, y: e.clientY }; };
  const up = () => { drag.current = null; box.current.classList.remove('drag'); };
  const key = e => {
    if (!repo) return; const k = { ArrowLeft: [8, 0], ArrowRight: [-8, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[e.key];
    if (k) { e.preventDefault(); move(k[0], k[1]); } else if (e.key === 'Enter') save(); else if (e.key === 'Escape') setRepo(null);
  };
  const pic = me.avatar ? `url(${me.avatar})` : me.photo ? `url(${me.photo})` : `url("${portrait(null, 0)}")`;
  return (
    <section className={'cover wrap' + (busy ? ' busy' : '')} id="cover" ref={root}>
      <div className={'cover-box' + (repo ? ' repo' : '')} id="coverBox" tabIndex={-1} ref={box} onPointerDown={down} onPointerMove={mv} onPointerUp={up} onKeyDown={key}>
        <div className={'cover-img' + (shown ? ' in' : '')} style={{ backgroundImage: `url("${repo ? repo.src : url}")`, backgroundPosition: `${x}% ${y}%` }}></div>
        <div className="repo-hint"><svg viewBox="0 0 24 24"><path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3" /></svg>টেনে বা তীর চিহ্ন দিয়ে ছবি সরিয়ে বসান</div>
        <div className="repo-bar"><button className="cbtn2" type="button" onClick={() => setRepo(null)}>বাতিল</button><button className="cbtn2 save" type="button" onClick={save}>সংরক্ষণ করুন</button></div>
        <div className="cover-acts">
          <span className="chint">সেরা মাপ {bn(COVER_W)} × {bn(COVER_H)} পিক্সেল</span>
          <label className="cbtn2" htmlFor="coverIn" aria-label="কভার ছবি"><svg viewBox="0 0 24 24"><path d="M4 7h3l2-3h6l2 3h3v12H4z" /><circle cx="12" cy="13" r="3.5" /></svg><span>{me.cover ? 'কভার ছবি বদলান' : 'কভার ছবি দিন'}</span></label>
          {me.cover && <button className="cbtn2" type="button" onClick={() => start(url, false)}>সরিয়ে বসান</button>}
          {me.cover && <button className="cbtn2" type="button" onClick={() => { patch({ cover: undefined, coverSrc: undefined, coverPos: undefined }); toast('কভার ছবি সরানো হয়েছে'); }}>সরান</button>}
          <input type="file" id="coverIn" accept="image/*" hidden onChange={async e => { const f = e.target.files[0]; e.target.value = ''; if (f) start(await shrink(f, 1600, .82), true); }} />
        </div>
      </div>
      <div className="idrow"><div className="bigav" style={{ backgroundImage: pic, backgroundPosition: me.avatar ? 'center' : '50% 12%' }}></div><div><h1>{me.name || 'আপনার নাম'}</h1><p>{[me.batch ? 'ব্যাচ ' + bn(me.batch) : '', me.prof, me.city].filter(Boolean).join(' · ')}</p></div></div>
    </section>
  );
}

/* the site menu: in the left page margin on wide screens, inside the sidebar on narrower ones */
function SiteMenu({ className }) {
  return (
    <nav className={className} aria-label="সাইট মেনু">
      <h4>সাইট মেনু</h4>
      {NAV.map(item => item.items
        ? <details key={item.label}><summary>{item.label}</summary><div>{item.items.map(i => <TLink key={i.to} to={i.to}>{i.label}</TLink>)}</div></details>
        : <TLink key={item.to} to={item.skip ? '/#welcome' : item.to}>{item.label}</TLink>)}
    </nav>
  );
}

/* Facebook "Manage Page"-style left panel for wide screens: full height, flush with the screen edge */
const IC = {
  home: <path d="M3 11 12 3l9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9Z" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6" /></>,
  cal: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  bell: <><path d="M6 17V11a6 6 0 1 1 12 0v6l2 2H4l2-2Z" /><path d="M10 21a2 2 0 0 0 4 0" /></>,
  img: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="m21 16-5-5-8 8" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  group: <><path d="M4 5h16v11H9l-5 4V5Z" /><path d="M8 9h8M8 12h5" /></>,
  out: <><path d="M14 4h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-5M10 8l-4 4 4 4M6 12h10" /></>
};
const ICON_OF = { '/': 'home', 'পরিচিতি': 'info', 'কার্যক্রম': 'grid', '/directory': 'users', '/events': 'cal', '/notice': 'bell', 'গ্যালারি': 'img', '/contact': 'mail' };
const Ico = ({ n }) => <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">{IC[n]}</svg>;

function SidePanel({ me, pic, onLogout }) {
  return (
    <aside className="fbpanel" aria-label="সদস্য মেনু">
      <h3>সদস্য মেনু</h3>
      <TLink className="who" to="/profile/me"><span className="av" style={{ backgroundImage: pic }}></span><b>{me.name || 'আপনার নাম'}</b></TLink>
      <hr />
      <nav>
        {NAV.map(item => item.items
          ? <details key={item.label}><summary><Ico n={ICON_OF[item.label]} />{item.label}</summary><div>{item.items.map(i => <TLink key={i.to} to={i.to}>{i.label}</TLink>)}</div></details>
          : <TLink key={item.to} to={item.skip ? '/#welcome' : item.to}><Ico n={ICON_OF[item.to] || 'home'} />{item.label}</TLink>)}
      </nav>
      <hr />
      <nav>
        <TLink to="/profile/me"><Ico n="user" />আমার প্রোফাইল দেখুন</TLink>
        <TLink to="/group"><Ico n="group" />ব্যাচ গ্রুপ চ্যাট</TLink>
        <a href="#logout" onClick={onLogout}><Ico n="out" />লগআউট</a>
      </nav>
      <TLink className="cta" to="/chat"><i></i>লাইভ চ্যাট<span aria-hidden="true">→</span></TLink>
    </aside>
  );
}

export default function Dashboard() {
  const { loggedIn, ready, signOut } = useAuth(), nav = useNavigate(), go = useGo(), { hash } = useLocation();
  const [me, setMe] = useState(null), [err, setErr] = useState(''), [tab, setTab] = useState('basic');
  const [saved, setSaved] = useState('ok'), [toastT, setToastT] = useState(''), [cropSrc, setCropSrc] = useState(null), [busyPhoto, setBusyPhoto] = useState(false), [drop, setDrop] = useState(false), [subm, setSubm] = useState(false);
  const meRef = useRef(null), saveT = useRef(), pushing = useRef(Promise.resolve()), cropRes = useRef(null), toastTm = useRef();
  meRef.current = me;
  const toast = useCallback(t => { setToastT(t); clearTimeout(toastTm.current); toastTm.current = setTimeout(() => setToastT(''), 2600); }, []);

  useEffect(() => { if (ready && !loggedIn) nav('/login?next=' + encodeURIComponent('/dashboard'), { replace: true }); }, [ready, loggedIn, nav]);
  useEffect(() => {
    if (!ready || !loggedIn) return;
    myProfile().then(server => {
      const d = { ...(server ? server.draft : {}) }; d.career = d.career || []; d.photos = d.photos || [];
      const st = server ? server.status : 'draft';
      d.reviewState = st === 'pending' ? 'pending' : st === 'approved' ? (new Date(server.draft_updated_at) - new Date(server.approved_at) > 5000 ? 'changed' : 'approved') : 'draft';
      d.createdAt = d.createdAt || (server && server.draft_updated_at);
      setMe(d);
    }).catch(e => setErr(e.message));
    const t = setTimeout(() => segmenter().catch(() => {}), 1500);        // warm up the cut-out model
    return () => clearTimeout(t);
  }, [ready, loggedIn]);
  useEffect(() => { if (me && hash === '#welcome') setTimeout(() => toast('নিবন্ধন সম্পন্ন! এবার আপনার প্রোফাইল পূরণ করুন।'), 900); }, [!!me]);   // eslint-disable-line

  // ---- saving: the draft goes to the database a moment after the last edit ----
  const push = useCallback(() => {
    pushing.current = pushing.current.catch(() => {}).then(async () => {
      const snap = {}; Object.keys(meRef.current).forEach(k => { if (!SKIP.includes(k) && meRef.current[k] !== undefined) snap[k] = meRef.current[k]; });
      const out = await saveDraft(snap);
      setMe(m => { const n = { ...m }; Object.keys(out).forEach(k => { if (JSON.stringify(m[k]) === JSON.stringify(snap[k])) n[k] = out[k]; }); return n; });   // keep newer edits
    });
    return pushing.current;
  }, []);
  const queueSave = useCallback(() => {
    setSaved('busy'); clearTimeout(saveT.current);
    saveT.current = setTimeout(() => push().then(() => setSaved('ok')).catch(e => { setSaved('fail'); toast('সংরক্ষণ হয়নি: ' + e.message); }), 900);
  }, [push, toast]);
  const patch = useCallback(p => {
    setMe(m => { const n = { ...m, ...p }; if (n.reviewState === 'approved' || n.reviewState === 'pending') n.reviewState = 'changed'; return n; });
    queueSave();
  }, [queueSave]);
  const set = (k, v) => patch({ [k]: v });

  // ---- profile photo: crop → cut the person out → same frame for everyone ----
  const askCrop = src => new Promise(res => { cropRes.current = res; setCropSrc(src); });
  const doneCrop = useCallback(out => { setCropSrc(null); const r = cropRes.current; cropRes.current = null; r && r(out); }, []);
  const setPhoto = async (file, fromSrc) => {
    const full = fromSrc || await shrink(file, 1100, .85);
    const sq = await askCrop(full); if (!sq) return;
    patch({ photoSrc: full, avatar: sq }); toast('ছবির ব্যাকগ্রাউন্ড সরানো হচ্ছে…'); setBusyPhoto(true);
    try {
      const r = await cutOut(sq);
      patch({ photoOriginal: r.original, photo: r.photo, photoCut: r.cut, photoCutTried: false });
      toast(r.cut ? 'ব্যাকগ্রাউন্ড সরিয়ে ছবি যুক্ত হয়েছে' : 'ছবিতে মানুষ খুঁজে পাওয়া যায়নি, ছবিটা যেমন আছে তেমন রাখা হলো');
    } catch (e) { toast('ছবি প্রক্রিয়া করা যায়নি'); }
    setBusyPhoto(false);
  };
  const addPhotos = async list => {
    const out = [...meRef.current.photos];
    for (const f of [...list].slice(0, 6 - out.length)) out.push(await shrink(f, 1000, .72));
    patch({ photos: out }); toast('ছবি যুক্ত হয়েছে');
  };
  const career = me ? me.career : [];
  const setStep = (i, j, v) => patch({ career: career.map((r, k) => (k === i ? (j ? [r[0], v] : [v, r[1]]) : r)) });

  const submit = async () => {
    if (me.reviewState === 'approved') { go('/directory'); return; }
    if (!me.name || !me.batch) { toast('আগে নাম আর ব্যাচ পূরণ করুন'); return; }
    setSubm(true);
    try { clearTimeout(saveT.current); await push(); await submitProfile(); setMe(m => ({ ...m, reviewState: 'pending' })); toast('জমা হয়েছে। কমিটি অনুমোদন দিলে ডিরেক্টরিতে দেখাবে।'); setSaved('ok'); }
    catch (e) { toast('জমা দেওয়া যায়নি: ' + e.message); }
    setSubm(false);
  };

  const prog = useMemo(() => {
    if (!me) return { pct: 0, per: {} }; let all = 0, done = 0; const per = {};
    Object.entries(CHECK).forEach(([t, ks]) => { const n = ks.filter(k => filled(me, k)).length; all += ks.length; done += n; per[t] = ks.length ? (n === ks.length ? '✓' : bn(n) + '/' + bn(ks.length)) : ''; });
    return { pct: Math.round(done / all * 100), per };
  }, [me]);

  if (!ready || (!me && !err)) return <Page name="dashboard" title="ড্যাশবোর্ড"><main className="wrap"><p style={{ padding: '160px 0', textAlign: 'center', color: 'var(--muted)' }}>লোড হচ্ছে…</p></main></Page>;
  if (err) return <Page name="dashboard" title="ড্যাশবোর্ড"><main className="wrap"><p style={{ padding: '160px 0', textAlign: 'center', color: 'var(--brick)' }}>{err}</p></main></Page>;

  const st = me.reviewState || 'draft', [chip, title, text, btn] = STATE[st];
  const pic = me.avatar ? `url(${me.avatar})` : me.photo ? `url(${me.photo})` : `url("${portrait(null, 0)}")`;
  const F = p => <Field me={me} set={set} {...p} />;
  const logout = async e => { e.preventDefault(); await signOut(); go('/'); };
  const statusCls = 'status' + (st === 'pending' ? ' s-pending' : st === 'approved' ? ' s-approved' : '');
  return (
    <Page name="dashboard" title="ড্যাশবোর্ড" noTuck>
      <SidePanel me={me} pic={pic} onLogout={logout} />
      <Cover me={me} patch={patch} toast={toast} />
      <main className="wrap">
        <div className="dash">
          <Reveal as="aside" variant="from-l" className="side">
            <div className="me"><div className="avatar" style={{ backgroundImage: pic }}></div><div><b>{me.name || 'আপনার নাম'}</b><small>{me.batch ? 'ব্যাচ ' + bn(me.batch) : ''}</small><br /><span className={statusCls}>{chip}</span></div></div>
            <div className="ring"><svg viewBox="0 0 80 80"><circle className="bgc" cx="40" cy="40" r="36" /><circle className="fgc" cx="40" cy="40" r="36" style={{ strokeDashoffset: 226 - 226 * prog.pct / 100 }} /></svg><div><b>{bn(prog.pct)}%</b><small>প্রোফাইল সম্পূর্ণ</small></div></div>
            <ul className="tabs">{TABS.map(([k, l]) => <li key={k}><button className={tab === k ? 'on' : ''} aria-controls={'t-' + k} onClick={() => setTab(k)}>{l}<span className="ok">{prog.per[k]}</span></button></li>)}</ul>
            <SiteMenu className="sitemenu inside" />
            <div className="links"><TLink to="/profile/me">আমার প্রোফাইল দেখুন →</TLink><TLink className="chatlink" to="/chat"><i></i>লাইভ চ্যাট<span aria-hidden="true">→</span></TLink><TLink className="chatlink" to="/group"><i></i>ব্যাচ গ্রুপ চ্যাট<span aria-hidden="true">→</span></TLink><TLink to="/directory">ডিরেক্টরিতে যান →</TLink><a href="#logout" onClick={logout}>লগআউট</a></div>
          </Reveal>

          <Reveal as="section" className="panel">
            <div className="ph"><div><h1>স্বাগতম, {(me.name || '').split(' ')[0] || 'বন্ধু'}!</h1><p>তথ্য লেখার সাথে সাথেই সংরক্ষণ হয়ে যায়।</p></div>
              <span className={'saved' + (saved === 'ok' ? ' ok' : '')}>{saved === 'busy' ? '● সংরক্ষণ হচ্ছে…' : saved === 'fail' ? 'সংরক্ষণ হয়নি' : '✓ সংরক্ষিত'}</span></div>
            <div className={'review ' + st}><div><b>{title}</b><span>{text}</span></div><button className="btn" type="button" disabled={subm} onClick={submit}>{subm ? 'জমা হচ্ছে…' : btn}</button></div>

            <div className={'sec-tab' + (tab === 'basic' ? ' on' : '')} id="t-basic">
              <label className={'drop' + (drop ? ' over' : '')} onDragOver={e => { e.preventDefault(); setDrop(true); }} onDragEnter={e => { e.preventDefault(); setDrop(true); }} onDragLeave={e => { e.preventDefault(); setDrop(false); }}
                onDrop={e => { e.preventDefault(); setDrop(false); const f = e.dataTransfer.files[0]; if (f && f.type.startsWith('image/')) setPhoto(f); }}>
                <span className={'pv' + (busyPhoto ? ' busy' : '')} style={{ backgroundImage: pic, backgroundPosition: me.avatar ? 'center' : '' }}></span>
                <span><b>প্রোফাইল ছবি</b><span className="hint">ছবি টেনে আনুন বা ক্লিক করে বেছে নিন। যেকোনো ব্যাকগ্রাউন্ড আপনা থেকে সরে যাবে, আর সব প্রোফাইলে ছবি একই মাপে দেখাবে।</span></span>
                <input type="file" id="photoIn" accept="image/*" onChange={e => { const f = e.target.files[0]; e.target.value = ''; if (f) setPhoto(f); }} /></label>
              <p className="hint" style={{ marginTop: 8 }}>{me.photoOriginal && (me.photoCut
                ? <>✓ ব্যাকগ্রাউন্ড সরানো হয়েছে · <button type="button" onClick={() => patch({ photo: me.photoOriginal, photoCut: false, photoCutTried: true })}>আসল ছবি রাখুন</button>{me.photoSrc && <> · <button type="button" className="recrop" onClick={() => setPhoto(null, me.photoSrc)}>আবার ক্রপ করুন</button></>}</>
                : (me.photoCutTried ? 'আসল ছবি রাখা হয়েছে' : 'ছবিতে মানুষ স্পষ্ট বোঝা যায়নি, তাই ব্যাকগ্রাউন্ড সরানো যায়নি। সামনে থেকে তোলা ছবি দিন।'))}</p>
              <div className="grid2" style={{ marginTop: 16 }}>
                {F({ id: 'name', label: 'পুরো নাম', full: true, auto: 'name' })}
                {F({ id: 'batch', label: 'এসএসসি ব্যাচ', options: YEARS, fmt: bn })}
                {F({ id: 'section', label: 'শাখা (যেমন বিজ্ঞান)', options: ['বিজ্ঞান', 'মানবিক', 'ব্যবসায় শিক্ষা'] })}
                {F({ id: 'city', label: 'বর্তমান শহর' })}
                {F({ id: 'country', label: 'দেশ' })}
                {F({ id: 'blood', label: 'রক্তের গ্রুপ', options: ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'] })}
                {F({ id: 'dob', label: 'জন্মতারিখ', type: 'date' })}
                {F({ id: 'bio', label: 'নিজের সম্পর্কে কিছু কথা', textarea: true, full: true, hint: 'প্রোফাইলের "পরিচিতি" অংশে এই লেখাটা দেখাবে।' })}
              </div>
            </div>

            <div className={'sec-tab' + (tab === 'work' ? ' on' : '')} id="t-work">
              <div className="grid2">
                {F({ id: 'prof', label: 'পেশা (যেমন চিকিৎসক)' })}
                {F({ id: 'designation', label: 'পদবি' })}
                {F({ id: 'org', label: 'প্রতিষ্ঠান', full: true })}
                {F({ id: 'university', label: 'উচ্চশিক্ষা (বিশ্ববিদ্যালয়/কলেজ)', full: true })}
              </div>
              <h3 style={{ margin: '26px 0 6px' }}>কর্মজীবনের ধাপ</h3>
              <p className="hint" style={{ marginBottom: 12 }}>প্রোফাইলের "কর্মজীবন" অংশে এই ধাপগুলো ক্রমানুসারে দেখাবে।</p>
              <div className="tl">{career.map(([a, b], i) => (
                <div className="tlrow" key={i}>
                  <div className="field"><input id={'cs-a' + i} value={a} placeholder=" " onChange={e => setStep(i, 0, e.target.value)} /><label htmlFor={'cs-a' + i}>শিরোনাম</label></div>
                  <div className="field"><input id={'cs-b' + i} value={b} placeholder=" " onChange={e => setStep(i, 1, e.target.value)} /><label htmlFor={'cs-b' + i}>বিবরণ</label></div>
                  <button className="del" type="button" aria-label="ধাপ সরান" onClick={() => patch({ career: career.filter((_, k) => k !== i) })}>×</button></div>))}</div>
              <button className="addbtn" type="button" onClick={() => {
                const c = !career.length && me.batch ? [['এসএসসি', `${bn(me.batch)} সালে ময়মনসিংহ জিলা স্কুল থেকে মাধ্যমিক পাস।`]] : [...career];
                patch({ career: [...c, ['', '']] });
                setTimeout(() => { const ins = document.querySelectorAll('.tl .tlrow:last-child input'); ins[0] && ins[0].focus(); }, 50);
              }}>+ নতুন ধাপ যোগ করুন</button>
            </div>

            <div className={'sec-tab' + (tab === 'photos' ? ' on' : '')} id="t-photos">
              <p className="hint">স্কুলজীবন, বন্ধু বা পুনর্মিলনীর ছবি দিন (সর্বোচ্চ ৬টি)। প্রোফাইলের "স্মৃতি" অংশে দেখাবে।</p>
              <div className="gallery">{me.photos.map((src, i) => <div className="g" key={i} style={{ backgroundImage: `url(${src})` }}><button aria-label="ছবি সরান" onClick={() => patch({ photos: me.photos.filter((_, k) => k !== i) })}>×</button></div>)}
                {me.photos.length < 6 && <button className="g add" type="button" onClick={() => document.getElementById('galIn').click()}>+ ছবি যোগ করুন<br /><small>{bn(6 - me.photos.length)}টি বাকি</small></button>}</div>
              <input type="file" id="galIn" accept="image/*" multiple hidden onChange={e => { addPhotos(e.target.files); e.target.value = ''; }} />
            </div>

            <div className={'sec-tab' + (tab === 'privacy' ? ' on' : '')} id="t-privacy">
              <div className="grid2">
                {F({ id: 'phone', label: 'মোবাইল নম্বর', type: 'tel', auto: 'tel' })}
                {F({ id: 'email', label: 'ইমেইল', type: 'email', auto: 'email' })}
                {F({ id: 'facebook', label: 'ফেসবুক প্রোফাইল লিংক', full: true })}
                {F({ id: 'linkedin', label: 'লিংকডইন প্রোফাইল লিংক', full: true })}
              </div>
              <div style={{ marginTop: 14 }}>
                {[['showPhone', 'প্রোফাইলে মোবাইল নম্বর দেখাবে', 'বন্ধ থাকলে শুধু অ্যালামনাই অফিস দেখতে পাবে।', !!me.showPhone], ['showEmail', 'প্রোফাইলে ইমেইল দেখাবে', 'অন্য সদস্যরা সরাসরি যোগাযোগ করতে পারবেন।', !!me.showEmail], ['news', 'ইভেন্টের খবর পাব', 'পুনর্মিলনী ও অনুষ্ঠানের বার্তা।', me.news !== false]].map(([k, b, s, on]) => (
                  <div className="toggle" key={k}><div><b>{b}</b><span>{s}</span></div><label className="sw"><input type="checkbox" checked={on} onChange={e => set(k, e.target.checked)} aria-label={b} /><i></i></label></div>))}
              </div>
            </div>

            <div className={'sec-tab' + (tab === 'account' ? ' on' : '')} id="t-account">
              <div className="toggle"><div><b>নিবন্ধনের তারিখ</b><span>{me.createdAt ? new Date(me.createdAt).toLocaleDateString('bn-BD', { day: 'numeric', month: 'long', year: 'numeric' }) : '—'}</span></div></div>
              <div className="toggle"><div><b>অবস্থা</b><span>কমিটি অনুমোদন দিলে প্রোফাইল ডিরেক্টরিতে সবার জন্য প্রকাশ হবে।</span></div><span className={statusCls}>{chip}</span></div>
              <div className="actions"><TLink className="btn" to="/profile/me">আমার প্রোফাইল দেখুন</TLink><a className="btn ghost" href="#logout" onClick={logout}>লগআউট</a></div>
            </div>
          </Reveal>
        </div>
      </main>
      {cropSrc && <CropDialog src={cropSrc} onDone={doneCrop} />}
      <div className={'toast' + (toastT ? ' on' : '')} role="status" aria-live="polite">{toastT}</div>
    </Page>
  );
}
