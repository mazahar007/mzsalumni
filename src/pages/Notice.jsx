import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import './Notice.css';
import Page from '../components/Page.jsx';
import { PageHero, Reveal } from '../components/Fx.jsx';
import { Empty, Loading } from '../components/Bits.jsx';
import { useContent } from '../lib/content.js';
import { dateParts } from '../lib/util.js';

export default function Notice() {
  const { items, loading } = useContent('notice'), { hash } = useLocation();
  const [cat, setCat] = useState('সব'), [q, setQ] = useState(''), [open, setOpen] = useState({});
  const list = useMemo(() => [...items].sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || String(b.date || '').localeCompare(String(a.date || ''))), [items]);
  const cats = ['সব', ...new Set(list.map(n => n.cat).filter(Boolean))];
  useEffect(() => {
    const id = hash.slice(1); if (!id || !list.some(n => n.id === id)) return;
    setOpen(o => ({ ...o, [id]: true }));
    setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'center' }), 500);
  }, [hash, list.length]);                                   // eslint-disable-line react-hooks/exhaustive-deps
  const s = q.trim().toLowerCase();
  return (
    <Page name="notice" title="নোটিশ">
      <PageHero crumb="নোটিশ" title="নোটিশ বোর্ড">পরিষদের সর্বশেষ ঘোষণা, ইভেন্ট ও মেধাবৃত্তির খবর। শিরোনামে ক্লিক করলে বিস্তারিত খুলবে।</PageHero>
      <main className="wrap sec">
        {loading ? <Loading /> : !list.length ? <Empty /> : <>
          <Reveal className="tools"><label className="search"><input type="search" placeholder="নোটিশ খুঁজুন…" aria-label="নোটিশ খুঁজুন" value={q} onChange={e => setQ(e.target.value)} /></label>
            <div className="chips">{cats.map(c => <button key={c} className={'chip' + (c === cat ? ' on' : '')} onClick={() => setCat(c)}>{c}</button>)}</div></Reveal>
          <div className="nlist">{list.map(n => {
            const dp = dateParts(n.date), hide = !((cat === 'সব' || n.cat === cat) && (!s || `${n.title} ${n.body} ${n.cat}`.toLowerCase().includes(s)));
            return (
              <Reveal as="article" key={n.id} id={n.id} className={'note' + (n.pin ? ' pin' : '') + (open[n.id] ? ' open' : '') + (hide ? ' hide' : '')}>
                <button aria-expanded={!!open[n.id]} aria-controls={'b-' + n.id} onClick={() => setOpen(o => ({ ...o, [n.id]: !o[n.id] }))}>
                  <time>{dp.d}<small>{dp.m} {dp.y}</small></time>
                  <div>{n.cat && <span className="cat">{n.cat}</span>}{n.pin && <span className="badge-pin">পিন করা</span>}<h3>{n.title}</h3></div><span className="pm" aria-hidden="true"></span></button>
                <div className="body" id={'b-' + n.id}><div><p style={{ whiteSpace: 'pre-line' }}>{n.body}</p></div></div>
              </Reveal>);
          })}</div></>}
      </main>
    </Page>
  );
}
