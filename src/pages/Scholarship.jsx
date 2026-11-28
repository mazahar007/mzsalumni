import { useEffect, useRef, useState } from 'react';
import './Scholarship.css';
import Page from '../components/Page.jsx';
import { PageHero, Reveal, Split } from '../components/Fx.jsx';
import { TLink, Empty } from '../components/Bits.jsx';
import { useContent, useSettings } from '../lib/content.js';
import { sb } from '../lib/supabase.js';
import { bn, portrait } from '../lib/util.js';

const money = n => '৳ ' + bn(Number(n || 0).toLocaleString('en-IN'));

export default function Scholarship() {
  const { settings } = useSettings(), fund = settings.fund || {};
  const goal = Number(fund.goal) || 0, raised = Number(fund.raised) || 0;
  const { items: rec } = useContent('recipient');
  const bar = useRef(), [shown, setShown] = useState(0), [w, setW] = useState(0);
  useEffect(() => {
    const el = bar.current; if (!el || !goal) return;
    const o = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return; o.disconnect(); setW(Math.min(100, raised / goal * 100));
      const t0 = performance.now(); (function tick(now) { const k = Math.min(1, (now - t0) / 2000); setShown(Math.round(raised * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(tick); })(t0);
    }), { threshold: .4 });
    o.observe(el); return () => o.disconnect();
  }, [goal, raised]);

  const [f, setF] = useState({ name: '', cls: '', roll: '', phone: '', why: '' }), [st, setSt] = useState('');
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const send = async e => {
    e.preventDefault(); setSt('sending');
    const { error } = await sb.from('scholarship_applications').insert({ name: f.name, class: f.cls, roll: f.roll, phone: f.phone, reason: f.why });
    if (error) { setSt('error'); return; }
    setSt('sent'); setF({ name: '', cls: '', roll: '', phone: '', why: '' });
  };
  return (
    <Page name="scholarship" title="মেধাবৃত্তি">
      <PageHero crumb="মেধাবৃত্তি" title="মেধার পাশে প্রাক্তনরা">আর্থিক প্রয়োজনে থাকা মেধাবী শিক্ষার্থীদের জন্য অ্যালামনাই পরিষদের মেধাবৃত্তি। আবেদন করুন বা তহবিলে অবদান রাখুন।</PageHero>
      <main>
        {goal > 0 && <section className="wrap sec">
          <Reveal variant="zoom" className="fund">
            <div className="eyebrow" style={{ color: 'var(--brick-light)' }}>মেধাবৃত্তি তহবিল {bn(new Date().getFullYear())}</div>
            <h2>লক্ষ্য পূরণে আর একটু বাকি</h2>
            <div className="bar"><i ref={bar} style={{ width: w + '%' }}></i></div>
            <div className="fundnums"><span>সংগৃহীত <b>{money(shown)}</b></span><span>লক্ষ্য <b>{money(goal)}</b></span></div>
            <p style={{ marginTop: 22 }}><TLink className="btn light" to="/contact">অবদান রাখুন →</TLink></p>
          </Reveal>
        </section>}
        <section className="wrap sec two" style={{ paddingTop: 0 }}>
          <div>
            <Reveal className="eyebrow">যোগ্যতা</Reveal><Split className="title">কারা আবেদন করতে পারবে</Split>
            <ul className="elig">
              {['ময়মনসিংহ জিলা স্কুলের বর্তমান শিক্ষার্থী (ষষ্ঠ থেকে দশম শ্রেণি)।', 'আগের বার্ষিক পরীক্ষায় ভালো ফলাফল।', 'পরিবারের আর্থিক প্রয়োজন (শ্রেণি শিক্ষকের সুপারিশসহ)।', 'নিয়মিত উপস্থিতি ও ভালো আচরণ।'].map(t => <Reveal as="li" key={t}>{t}</Reveal>)}
            </ul>
          </div>
          <Reveal as="form" className="form" onSubmit={send}>
            <h3>আবেদন ফর্ম</h3>
            <div className="field"><input id="s-name" placeholder=" " required value={f.name} onChange={set('name')} /><label htmlFor="s-name">শিক্ষার্থীর নাম</label></div>
            <div className="field"><select id="s-cls" required value={f.cls} onChange={set('cls')}><option value="" disabled hidden></option>{['ষষ্ঠ', 'সপ্তম', 'অষ্টম', 'নবম', 'দশম'].map(c => <option key={c}>{c} শ্রেণি</option>)}</select><label htmlFor="s-cls">শ্রেণি</label></div>
            <div className="field"><input id="s-roll" placeholder=" " required value={f.roll} onChange={set('roll')} /><label htmlFor="s-roll">রোল নম্বর</label></div>
            <div className="field"><input id="s-phone" type="tel" placeholder=" " required value={f.phone} onChange={set('phone')} /><label htmlFor="s-phone">অভিভাবকের মোবাইল</label></div>
            <div className="field"><textarea id="s-why" placeholder=" " value={f.why} onChange={set('why')}></textarea><label htmlFor="s-why">কেন বৃত্তি দরকার (সংক্ষেপে)</label></div>
            <div><button className="btn" type="submit" disabled={st === 'sending'}>আবেদন জমা দিন →</button>{' '}
              {st === 'sent' && <span className="ok" style={{ display: 'inline' }}>✓ আবেদন জমা হয়েছে</span>}
              {st === 'error' && <span style={{ color: 'var(--brick)' }}>জমা হয়নি, পরে আবার চেষ্টা করুন।</span>}</div>
          </Reveal>
        </section>
        <section className="wrap sec" style={{ paddingTop: 0 }}>
          <Reveal className="eyebrow">বৃত্তিপ্রাপ্ত</Reveal><Split className="title">যারা বৃত্তি পেয়েছে</Split>
          {rec.length ? <div className="recips">{rec.map((r, i) => <Reveal className="rc" key={r.id}><img src={r.photo || portrait(null, i)} alt="" /><b>{r.name}</b><br /><span>{r.cls} · {r.year}</span></Reveal>)}</div> : <Empty />}
        </section>
      </main>
    </Page>
  );
}
