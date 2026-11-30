import { useEffect, useMemo, useRef, useState } from 'react';
import './Events.css';
import Page from '../components/Page.jsx';
import { PageHero, Reveal, Split } from '../components/Fx.jsx';
import { TLink, Empty } from '../components/Bits.jsx';
import { useContent } from '../lib/content.js';
import { bn, dateParts } from '../lib/util.js';
import { sb } from '../lib/supabase.js';

function Digit({ value }) {
  const [prev, setPrev] = useState(null), [cur, setCur] = useState(value), [go, setGo] = useState(false);
  useEffect(() => {
    if (value === cur) return;
    setPrev(cur); setCur(value); setGo(false);
    const a = requestAnimationFrame(() => requestAnimationFrame(() => setGo(true)));
    const t = setTimeout(() => { setPrev(null); setGo(false); }, 520);
    return () => { cancelAnimationFrame(a); clearTimeout(t); };
  }, [value]);                                               // eslint-disable-line react-hooks/exhaustive-deps
  const tr = go ? 'translateY(-100%)' : undefined;
  return <div className="num">{prev !== null && <span style={{ transform: tr }}>{prev}</span>}<span style={{ transform: prev !== null ? (go ? 'translateY(-100%)' : 'none') : 'none', transition: prev !== null && !go ? 'none' : undefined }}>{cur}</span></div>;
}

function Register({ ev }) {
  const [open, setOpen] = useState(false), [f, setF] = useState({ name: '', batch: '', phone: '', guests: 0 }), [st, setSt] = useState('');
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const send = async e => {
    e.preventDefault(); e.stopPropagation(); setSt('busy');
    const { error } = await sb.from('event_registrations').insert({ event_id: ev.id, name: f.name.trim(), batch: f.batch.trim(), phone: f.phone.trim(), guests: Math.max(0, Math.min(10, +f.guests || 0)) });
    setSt(!error ? 'ok' : /duplicate|23505|unique/i.test(error.message) ? 'dup' : 'err');
  };
  if (st === 'ok') return <p style={{ color: 'var(--brick)', fontWeight: 600, margin: '10px 0 0' }}>✓ নিবন্ধন হয়েছে। আসার অপেক্ষায় থাকলাম!</p>;
  if (!open) return <button className="btn ghost" style={{ marginTop: 10 }} onClick={() => setOpen(true)}>অংশগ্রহণের নিবন্ধন →</button>;
  const inp = { font: 'inherit', padding: '9px 12px', border: '1.5px solid var(--line)', borderRadius: 12, minWidth: 0 };
  return (
    <form onSubmit={send} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
      <input style={inp} required placeholder="নাম" value={f.name} onChange={set('name')} maxLength={80} />
      <input style={{ ...inp, width: 90 }} placeholder="ব্যাচ" value={f.batch} onChange={set('batch')} maxLength={20} />
      <input style={inp} required type="tel" placeholder="মোবাইল" value={f.phone} onChange={set('phone')} minLength={5} maxLength={30} />
      <input style={{ ...inp, width: 110 }} type="number" min="0" max="10" placeholder="অতিথি" value={f.guests} onChange={set('guests')} />
      <button className="btn" disabled={st === 'busy'}>নিবন্ধন করুন</button>
      {st === 'dup' && <span style={{ color: 'var(--brick)' }}>এই নম্বরে আগেই নিবন্ধন হয়েছে।</span>}
      {st === 'err' && <span style={{ color: 'var(--brick)' }}>নিবন্ধন হয়নি, পরে আবার চেষ্টা করুন।</span>}
    </form>
  );
}

function Countdown({ at }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const s = Math.max(0, Math.floor((new Date(at) - now) / 1000));
  const v = [['দিন', Math.floor(s / 86400)], ['ঘণ্টা', Math.floor(s % 86400 / 3600)], ['মিনিট', Math.floor(s % 3600 / 60)], ['সেকেন্ড', s % 60]];
  return <Reveal className="countdown">{v.map(([l, n]) => <div className="cd" key={l}><Digit value={bn(String(n).padStart(2, '0'))} /><small>{l}</small></div>)}</Reveal>;
}

export default function Events() {
  const { items } = useContent('event');
  const { up, past } = useMemo(() => {
    const now = Date.now(), t = e => new Date(e.date).getTime() || 0;
    return { up: items.filter(e => t(e) >= now).sort((a, b) => t(a) - t(b)), past: items.filter(e => t(e) < now).sort((a, b) => t(b) - t(a)) };
  }, [items]);
  const next = up[0], strip = useRef();
  useEffect(() => {
    const el = strip.current; if (!el) return;
    let down = false, sx = 0, sl = 0;
    const d = e => { if (e.pointerType !== 'mouse') return; down = true; sx = e.clientX; sl = el.scrollLeft; el.style.scrollSnapType = 'none'; };
    const u = () => { down = false; el.style.scrollSnapType = ''; };
    const m = e => { if (down) el.scrollLeft = sl - (e.clientX - sx); };
    el.addEventListener('pointerdown', d); addEventListener('pointerup', u); addEventListener('pointermove', m);
    return () => { el.removeEventListener('pointerdown', d); removeEventListener('pointerup', u); removeEventListener('pointermove', m); };
  }, [past.length]);
  return (
    <Page name="events" title="ইভেন্ট">
      <header className="phero"><div className="bg"></div><span className="orb a"></span><span className="orb b"></span>
        <div className="wrap">
          <Reveal className="crumb"><TLink to="/">হোম</TLink> / ইভেন্ট</Reveal>
          <Split as="h1">পরবর্তী পুনর্মিলনী</Split>
          {next ? <><Reveal as="p">{next.title}{next.place ? ' · ' + next.place : ''}</Reveal><Countdown at={next.date} /></> : <Reveal as="p">নতুন ইভেন্টের তারিখ শীঘ্রই জানানো হবে।</Reveal>}
        </div>
      </header>
      <main>
        <section className="wrap sec">
          <Reveal className="eyebrow">আসন্ন</Reveal><Split className="title">আসন্ন ইভেন্ট</Split>
          {up.length ? <div className="events" style={{ marginTop: 26 }}>{up.map(e => { const d = dateParts(e.date); return (
            <Reveal as="article" className="event" key={e.id}><time>{d.d}<small>{d.m}</small></time><div>{e.photo && <img className="evimg" src={e.photo} alt="" loading="lazy" />}<h3>{e.title}</h3><p>{e.place}</p><Register ev={e} /></div><span className="go">→</span></Reveal>); })}</div> : <Empty>এখন কোনো আসন্ন ইভেন্ট নেই।</Empty>}
        </section>
        {past.length > 0 && <section className="sec" style={{ paddingTop: 0 }}>
          <div className="wrap"><Reveal className="eyebrow">বিগত</Reveal><Split className="title">বিগত ইভেন্ট</Split><Reveal as="p" className="lead" style={{ marginBottom: 22 }}>পাশে টেনে দেখুন।</Reveal></div>
          <div className="wrap"><div className="past" ref={strip}>{past.map(p => (
            <Reveal variant="zoom" className="pcard" key={p.id}><div className="ph" style={p.photo ? { backgroundImage: `url(${p.photo})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}></div><div className="t">{p.title}</div></Reveal>))}</div></div>
        </section>}
      </main>
    </Page>
  );
}
