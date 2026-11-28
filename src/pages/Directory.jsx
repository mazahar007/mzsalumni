import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import './Directory.css';
import Page from '../components/Page.jsx';
import { PageHero, Reveal } from '../components/Fx.jsx';
import { TLink, Loading, FailNote } from '../components/Bits.jsx';
import { publicProfiles } from '../lib/api.js';
import { bn, portrait } from '../lib/util.js';

const DECADES = [['all', 'সব'], [1960, '১৯৬০–৭৯'], [1980, '১৯৮০–৯৯'], [2000, '২০০০–১৯'], [2020, '২০২০+']];

export default function Directory() {
  const { hash } = useLocation();
  const [list, setList] = useState(null), [fail, setFail] = useState(false);
  const [q, setQ] = useState(() => (hash.match(/^#b(\d{4})$/) || [])[1] || ''), [dec, setDec] = useState('all');
  useEffect(() => { publicProfiles().then(setList).catch(() => { setFail(true); setList([]); }); }, []);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (list || []).filter(p => {
      const b = +p.batch;
      return (dec === 'all' || (b >= +dec && b < +dec + 20)) && (!s || `${p.name} ${bn(p.batch)} ${p.batch} ${p.prof} ${p.city}`.toLowerCase().includes(s));
    });
  }, [list, q, dec]);
  const tilt = e => {
    const el = e.target.closest('.person'); if (!el) return;
    const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    el.style.setProperty('--mx', x * 100 + '%'); el.style.setProperty('--my', y * 100 + '%');
    el.style.transform = `perspective(800px) rotateY(${(x - .5) * 12}deg) rotateX(${(.5 - y) * 12}deg) translateY(-4px)`;
  };
  const untilt = e => { const el = e.target.closest('.person'); if (el && !el.contains(e.relatedTarget)) el.style.transform = ''; };
  return (
    <Page name="directory" title="ডিরেক্টরি">
      <PageHero crumb="ডিরেক্টরি" title="অ্যালামনাই ডিরেক্টরি">নাম, ব্যাচ, পেশা বা শহর লিখে পুরনো বন্ধুকে খুঁজুন। কার্ডে ক্লিক করলে বিস্তারিত প্রোফাইল দেখবেন।</PageHero>
      <main className="wrap" style={{ paddingBottom: 100 }}>
        <Reveal className="tools">
          <label className="search"><input type="search" placeholder="নাম, ব্যাচ, পেশা বা শহর…" aria-label="খুঁজুন" value={q} onChange={e => setQ(e.target.value)} /></label>
          <div className="chips">{DECADES.map(([v, l]) => <button key={v} className={'chip' + (dec === v ? ' on' : '')} onClick={() => setDec(v)}>{l}</button>)}</div>
        </Reveal>
        {fail && <FailNote />}
        {list === null ? <Loading /> : <>
          <p className="count">{bn(shown.length)} জন সদস্য</p>
          <div className="people" onPointerMove={tilt} onPointerOut={untilt}>{shown.map((p, i) => (
            <TLink className="person pop" key={p.id} to={`/profile/${p.id}`} style={{ animationDelay: (i * .05) + 's' }}>
              <div className="pic"><img src={portrait(p, i)} alt={p.name} /><span className="yr">ব্যাচ {bn(+p.batch)}</span></div>
              <div className="info"><h3>{p.name}</h3><div className="meta">{p.prof}{p.city ? ' · ' + p.city : ''}</div></div>
              <div className="go">প্রোফাইল দেখুন →</div>
            </TLink>))}</div>
          {!shown.length && <div className="empty" style={{ display: 'block' }}>{list.length ? 'কাউকে পাওয়া যায়নি। অন্য কিছু লিখে দেখুন।' : 'এখনো কোনো প্রোফাইল প্রকাশিত হয়নি। প্রথম সদস্য আপনি হতে পারেন!'}</div>}</>}
      </main>
    </Page>
  );
}
