import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import './Upload.css';
import Page from '../components/Page.jsx';
import { PageHero, Reveal, Split } from '../components/Fx.jsx';
import { TLink } from '../components/Transition.jsx';
import { useAuth } from '../lib/auth.jsx';
import { addPhoto, approvedPhotos, myProfile } from '../lib/api.js';
import { PHOTO_CATS } from '../data/constants.js';
import { bn, shrink } from '../lib/util.js';

const YEARS = Array.from({ length: new Date().getFullYear() - 1940 + 1 }, (_, i) => new Date().getFullYear() - i);
const DRAFT = 'mzs.uploadDraft';

export default function Upload() {
  const { loggedIn, ready } = useAuth(), nav = useNavigate(), [Q] = useSearchParams();
  const [meta, setMeta] = useState({ name: '', batch: Q.get('batch') || '', category: PHOTO_CATS[0], caption: '' });
  const [ok, setOk] = useState(false), [files, setFiles] = useState([]), [msg, setMsg] = useState(null), [busy, setBusy] = useState(false), [over, setOver] = useState(false);
  const [recent, setRecent] = useState(null), auto = useRef(false);
  const set = k => e => setMeta(m => ({ ...m, [k]: e.target.value }));

  const loadRecent = () => approvedPhotos().then(l => setRecent(l.slice(0, 12))).catch(() => setRecent([]));
  useEffect(() => { loadRecent(); }, []);
  // prefill from the member's profile
  useEffect(() => {
    if (!loggedIn) return;
    myProfile().then(r => { const d = r && r.draft; if (d) setMeta(m => ({ ...m, name: m.name || d.name || '', batch: m.batch || d.batch || '' })); }).catch(() => {});
  }, [loggedIn]);
  // back from the login page: restore what was filled in
  useEffect(() => {
    let d = null; try { d = JSON.parse(sessionStorage.getItem(DRAFT) || 'null'); } catch { /* ignore */ }
    if (!d) return;
    setMeta(m => ({ ...m, ...d.meta })); setOk(true); setFiles((d.files || []).map(data => ({ data, st: '' })));
    if (loggedIn) { try { sessionStorage.removeItem(DRAFT); } catch { /* ignore */ } auto.current = !!d.auto; }
    else setMsg({ t: 'ছবি পাঠাতে লগইন করুন। আপনার দেওয়া তথ্য রাখা আছে।' });
  }, [loggedIn]);

  const add = async list => {
    const picked = [...list].filter(f => /^image\/(jpeg|png|webp)$/.test(f.type)).slice(0, 10 - files.length);
    const out = []; for (const f of picked) out.push({ data: await shrink(f, 1600, .82), st: '' });
    setFiles(fs => [...fs, ...out]);
  };

  const submit = async e => {
    e && e.preventDefault();
    const m = { ...meta, batch: +meta.batch, name: meta.name.trim(), caption: meta.caption.trim() };
    if (!m.name) return setMsg({ t: 'আপনার নাম লিখুন।', c: 'err' });
    if (!m.batch) return setMsg({ t: 'ছবিটি কোন ব্যাচের, বেছে নিন।', c: 'err' });
    if (!files.length) return setMsg({ t: 'অন্তত একটি ছবি দিন।', c: 'err' });
    if (!ok) return setMsg({ t: 'ছবি প্রকাশের অনুমতির ঘরে টিক দিন।', c: 'err' });
    if (!loggedIn) {
      try { sessionStorage.setItem(DRAFT, JSON.stringify({ meta: m, files: files.filter(f => f.st !== 'ok').map(f => f.data), auto: true })); } catch { /* ignore */ }
      setMsg({ t: 'ছবি পাঠাতে আগে লগইন করুন। লগইন পাতায় নিয়ে যাচ্ছি…' });
      setTimeout(() => nav('/login?next=' + encodeURIComponent('/upload')), 900); return;
    }
    setBusy(true); setMsg({ t: 'পাঠানো হচ্ছে…' });
    let good = 0; const list = [...files];
    for (let i = 0; i < list.length; i++) {
      if (list[i].st === 'ok') continue;
      list[i] = { ...list[i], label: 'পাঠানো হচ্ছে…' }; setFiles([...list]);
      try { await addPhoto(m, list[i].data); list[i] = { ...list[i], st: 'ok', label: '✓ জমা হয়েছে' }; good++; }
      catch (x) { list[i] = { ...list[i], st: 'err', label: x.message }; }
      setFiles([...list]);
    }
    setBusy(false);
    if (good) {
      setMsg({ t: `✓ ${bn(good)}টি ছবি জমা হয়েছে। কমিটি অনুমোদন দিলে ব্যাচ ${bn(m.batch)}-এর "${m.category}" ক্যাটাগরিতে গ্যালারিতে দেখা যাবে।`, c: 'ok' });
      setTimeout(() => setFiles(fs => fs.filter(f => f.st !== 'ok')), 2500); loadRecent();
    } else setMsg({ t: 'ছবি পাঠানো যায়নি। আবার চেষ্টা করুন।', c: 'err' });
  };
  useEffect(() => { if (auto.current && files.length && loggedIn && meta.name) { auto.current = false; setTimeout(() => submit(), 500); } });   // eslint-disable-line

  return (
    <Page name="upload" title="ছবি পাঠান">
      <PageHero crumb={<><TLink to="/gallery">গ্যালারি</TLink> / ছবি পাঠান</>} title="স্মৃতির ছবি পাঠান">আপনার ব্যাচের পুরনো ছবি দিন। কমিটি অনুমোদন দিলে ব্যাচ আর ক্যাটাগরি অনুযায়ী ছবিগুলো আপনা থেকে স্মৃতির সুড়ঙ্গে সেই ব্যাচের দেয়ালে যুক্ত হয়ে যাবে।</PageHero>
      <main className="wrap sec" style={{ paddingTop: 0 }}>
        <div className="up">
          <Reveal as="form" className="form" onSubmit={submit} noValidate>
            <div className="field"><input id="u-name" placeholder=" " maxLength={80} autoComplete="name" required value={meta.name} onChange={set('name')} /><label htmlFor="u-name">আপনার নাম</label></div>
            <div className="field"><select id="u-batch" required value={meta.batch} onChange={set('batch')}><option value="" disabled hidden></option>{YEARS.map(y => <option key={y} value={y}>{bn(y)}</option>)}</select><label htmlFor="u-batch">ছবিটি কোন ব্যাচের</label></div>
            <div className="full"><p style={{ fontSize: 14, color: 'var(--muted)', marginBottom: 8 }}>ক্যাটাগরি</p>
              <div className="cats" role="radiogroup" aria-label="ক্যাটাগরি">{PHOTO_CATS.map(c => <label key={c}><input type="radio" name="cat" value={c} checked={meta.category === c} onChange={set('category')} /><span>{c}</span></label>)}</div></div>
            <div className="field full"><textarea id="u-cap" placeholder=" " maxLength={200} value={meta.caption} onChange={set('caption')}></textarea><label htmlFor="u-cap">ছবির বিবরণ (ঐচ্ছিক, যেমন: ১৯৯৫ সালের বিদায় অনুষ্ঠান)</label></div>
            <div className="full">
              <label className={'drop' + (over ? ' over' : '')} onDragOver={e => { e.preventDefault(); setOver(true); }} onDragEnter={e => { e.preventDefault(); setOver(true); }} onDragLeave={e => { e.preventDefault(); setOver(false); }} onDrop={e => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}>
                <svg viewBox="0 0 24 24"><path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" /></svg>
                <b>ছবি টেনে আনুন বা ক্লিক করে বেছে নিন</b><span>একবারে সর্বোচ্চ ১০টি · JPG, PNG বা WEBP</span>
                <input type="file" id="u-files" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={e => { add(e.target.files); e.target.value = ''; }} /></label>
              <div className="thumbs">{files.map((f, i) => (
                <div key={i} className={'th ' + (f.st || '')} style={{ backgroundImage: `url(${f.data})` }}>
                  {!f.st && <button type="button" aria-label="ছবি সরান" onClick={() => setFiles(fs => fs.filter((_, k) => k !== i))}>×</button>}{f.label && <span className="st">{f.label}</span>}</div>))}</div>
            </div>
            <label className="full" style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14, color: 'var(--muted)' }}><input type="checkbox" id="u-ok" checked={ok} onChange={e => setOk(e.target.checked)} style={{ marginTop: 4, accentColor: 'var(--brick)' }} /> ছবিগুলো আমার তোলা অথবা প্রকাশের অনুমতি আমার আছে।</label>
            <div className="full"><button className="btn" type="submit" id="send" disabled={busy}>{ready && !loggedIn ? 'লগইন করে ছবি পাঠান →' : 'ছবি পাঠান →'}</button></div>
            <div className={'msg ' + (msg?.c || '')} role="status" aria-live="polite" id="msg">{msg?.t}</div>
          </Reveal>
          <aside>
            <Reveal className="eyebrow">নিয়ম</Reveal><Split className="title">যা মনে রাখবেন</Split>
            <ul className="rules">{['কার্যনির্বাহী কমিটি ছবি দেখে অনুমোদন দিলে তবেই গ্যালারিতে আপনার ব্যাচের দেয়ালে দেখা যাবে।', 'যে ক্যাটাগরি বেছে নেবেন, ছবির কার্ডে সেই নাম দেখাবে।', 'বড় ছবি আপনা থেকে ছোট করে পাঠানো হয়, তাই মোবাইল ডেটা কম লাগে।', 'অনুপযুক্ত বা অন্যের অনুমতি ছাড়া তোলা ছবি বাতিল হতে পারে।'].map(t => <Reveal as="li" key={t}>{t}</Reveal>)}</ul>
            <Reveal as="p" style={{ marginTop: 22 }}><TLink className="btn ghost" to="/gallery">স্মৃতির সুড়ঙ্গে যান →</TLink></Reveal>
          </aside>
        </div>
        <section style={{ marginTop: 70 }}>
          <Reveal className="eyebrow">সাম্প্রতিক</Reveal><Split className="title">সদ্য অনুমোদিত ছবি</Split>
          <div className="recent">{recent === null ? <p className="empty">লোড হচ্ছে…</p> : recent.length ? recent.map(p => (
            <TLink className="rc" key={p.id} to={`/gallery?batch=${+p.batch}`} style={{ textDecoration: 'none' }}><div style={{ backgroundImage: `url('${encodeURI(p.url)}')` }}></div><p><b>{p.category} · ব্যাচ {bn(+p.batch)}</b>{p.name}</p></TLink>))
            : <p className="empty">এখনো কেউ ছবি দেয়নি। প্রথম ছবিটি আপনিই দিন!</p>}</div>
        </section>
      </main>
    </Page>
  );
}
