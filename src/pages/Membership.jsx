import { useState } from 'react';
import './Membership.css';
import Page from '../components/Page.jsx';
import { PageHero, Reveal, Split } from '../components/Fx.jsx';
import { TLink } from '../components/Bits.jsx';
import { useContent } from '../lib/content.js';
import { MEMBERSHIP_PLANS } from '../data/constants.js';
import { bn } from '../lib/util.js';

const DEFAULT_FAQ = [['কারা সদস্য হতে পারবেন?', 'ময়মনসিংহ জিলা স্কুলের যেকোনো প্রাক্তন শিক্ষার্থী, যিনি এই স্কুল থেকে এসএসসি বা সমমানের পরীক্ষা দিয়েছেন বা কিছুদিন পড়েছেন।'],
  ['ফি কীভাবে দেব?', 'অনলাইন পেমেন্ট (bKash বা কার্ড) চালু হলে ড্যাশবোর্ড থেকেই দেওয়া যাবে। ততদিন অ্যালামনাই অফিসে যোগাযোগ করুন।'],
  ['সদস্যপদ কতদিনে নিশ্চিত হয়?', 'ফি জমা ও তথ্য যাচাইয়ের পর কমিটি সাধারণত কয়েক দিনের মধ্যে নিশ্চিত করে।'],
  ['আমার তথ্য কি সবাই দেখতে পাবে?', 'নাম, ব্যাচ, পেশা ও শহর ডিরেক্টরিতে দেখা যায়। ফোন ও ইমেইল দেখাবে কিনা আপনি ড্যাশবোর্ড থেকে ঠিক করবেন।']];

function Plan({ m }) {
  const [t, setT] = useState('');
  const move = e => { const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; setT(`rotateY(${x * 10}deg) rotateX(${-y * 10}deg) translateY(-6px)`); };
  return (
    <Reveal as="article" className={'plan' + (m.featured ? ' feat' : '')} style={{ transform: t }} onPointerMove={move} onPointerLeave={() => setT('')}>
      <h3>{m.name}</h3><div className="fee">৳ {m.fee}</div><div className="per">{m.per}</div>
      <ul>{m.perks.map(p => <li key={p}>{p}</li>)}</ul>
      <TLink className={'btn' + (m.featured ? '' : ' ghost')} to="/register">এই সদস্যপদ নিন →</TLink>
    </Reveal>
  );
}

export default function Membership() {
  const { items: planRows } = useContent('plan'), { items: faqRows } = useContent('faq');
  const plans = planRows.length ? planRows.map(p => ({ key: p.id, name: p.name, fee: p.fee ? bn(p.fee) : '০', per: p.per, featured: !!p.featured, perks: String(p.perks || '').split('\n').map(x => x.trim()).filter(Boolean) })) : MEMBERSHIP_PLANS;
  const FAQ = faqRows.length ? faqRows.map(f => [f.q, f.a]) : DEFAULT_FAQ;
  const [open, setOpen] = useState(-1);
  return (
    <Page name="membership" title="সদস্যপদ">
      <PageHero crumb="সদস্যপদ" title="অ্যালামনাই পরিবারে যোগ দিন">সদস্যপদের ধরন, ফি আর সুবিধা।</PageHero>
      <main>
        <section className="wrap sec"><div className="plans">{plans.map(m => <Plan key={m.key} m={m} />)}</div></section>
        <section className="wrap sec" style={{ paddingTop: 0 }}>
          <Reveal className="eyebrow">যেভাবে</Reveal><Split className="title">কীভাবে সদস্য হবেন</Split>
          <div className="steps">
            <Reveal className="step"><h3>নিবন্ধন করুন</h3><p>নাম, ব্যাচ ও মোবাইল নম্বর দিয়ে নিবন্ধন ফর্ম পূরণ করুন।</p></Reveal>
            <Reveal className="step"><h3>প্রোফাইল পূরণ করুন</h3><p>ড্যাশবোর্ডে ছবি, পেশা ও অন্যান্য তথ্য দিন।</p></Reveal>
            <Reveal className="step"><h3>ফি দিন ও অনুমোদন</h3><p>ফি জমা হলে কমিটি যাচাই করে সদস্যপদ নিশ্চিত করবে।</p></Reveal>
          </div>
        </section>
        <section className="wrap sec" style={{ paddingTop: 0 }}>
          <Reveal className="eyebrow">প্রশ্ন</Reveal><Split className="title">সাধারণ জিজ্ঞাসা</Split>
          <div className="faq">{FAQ.map(([q, a], i) => (
            <Reveal className={'q' + (open === i ? ' open' : '')} key={q}><button aria-expanded={open === i} aria-controls={'fa' + i} onClick={() => setOpen(open === i ? -1 : i)}>{q}<span>+</span></button>
              <div className="a" id={'fa' + i}><div><p>{a}</p></div></div></Reveal>))}</div>
        </section>
      </main>
    </Page>
  );
}
