import { useEffect, useMemo, useRef } from 'react';
import './Alumni.css';
import Page from '../components/Page.jsx';
import { PageHero, Reveal, Split, Magnet } from '../components/Fx.jsx';
import { TLink, Empty } from '../components/Bits.jsx';
import { useContent } from '../lib/content.js';
import { bn, clamp, portrait } from '../lib/util.js';

const WORDS = '১৮৫৩ সাল থেকে এই স্কুলের গেট দিয়ে হাজারো শিক্ষার্থী বেরিয়ে দেশ ও বিদেশে ছড়িয়ে পড়েছে। এই পরিষদ তাদের আবার এক ছাদের নিচে আনে, যাতে পুরনো বন্ধুত্ব ফিরে আসে আর নতুন প্রজন্ম এগিয়ে যাওয়ার পথ পায়।'.split(/\s+/);
const PANELS = [['পুনর্মিলনী', 'প্রতি বছর সব ব্যাচকে নিয়ে স্কুল মাঠে মিলনমেলা।', '50% 60%'], ['মেধাবৃত্তি', 'আর্থিক প্রয়োজনে থাকা মেধাবী শিক্ষার্থীদের বৃত্তি।', '20% 40%'],
  ['মেন্টরশিপ', 'বিভিন্ন পেশার প্রাক্তনরা বর্তমান শিক্ষার্থীদের পথ দেখান।', '80% 30%'], ['সমাজসেবা', 'শীতবস্ত্র বিতরণ, বৃক্ষরোপণ ও দুর্যোগে সহায়তা।', '40% 75%'],
  ['স্মৃতি সংরক্ষণ', 'পুরনো ছবি ও গল্প সংগ্রহ করে গ্যালারিতে রাখা।', '65% 50%']];
const WHY = [['বন্ধুদের খুঁজে পাওয়া', 'ডিরেক্টরিতে ব্যাচ ধরে সহপাঠীদের খুঁজুন।'], ['ইভেন্টের আমন্ত্রণ', 'পুনর্মিলনী ও অনুষ্ঠানের খবর সবার আগে।'], ['পেশাগত নেটওয়ার্ক', 'নানা পেশার প্রাক্তনদের সাথে পরিচয়।'], ['স্কুলের পাশে থাকা', 'মেধাবৃত্তি ও উন্নয়নে অবদান রাখার সুযোগ।']];

export default function Alumni() {
  const { items: committee } = useContent('committee');
  const bw = useRef(), hs = useRef(), ht = useRef();
  const sorted = useMemo(() => [...committee], [committee]);
  useEffect(() => {
    const ws = [...bw.current.children];
    const size = () => { hs.current.style.height = (ht.current.scrollWidth - innerWidth + innerHeight * 1.2) + 'px'; };
    const onS = () => {
      const r = bw.current.getBoundingClientRect(), pr = clamp((innerHeight * .85 - r.top) / (innerHeight * .6 + r.height));
      ws.forEach((w, i) => { w.style.opacity = (.18 + .82 * clamp(pr * ws.length - i)).toFixed(2); });
      const hr = hs.current.getBoundingClientRect(), k = clamp(-hr.top / (hs.current.offsetHeight - innerHeight));
      ht.current.style.transform = `translateX(${-k * (ht.current.scrollWidth - innerWidth + 40)}px)`;
    };
    size(); onS();
    addEventListener('resize', size); addEventListener('scroll', onS, { passive: true });
    return () => { removeEventListener('resize', size); removeEventListener('scroll', onS); };
  }, []);
  return (
    <Page name="alumni" title="আমাদের সম্পর্কে">
      <PageHero crumb="অ্যালামনাই" title="প্রাক্তনদের পরিবার">ময়মনসিংহ জিলা স্কুলের প্রাক্তন শিক্ষার্থীদের সংগঠন। আমরা স্কুলের ঐতিহ্য ধরে রাখি, বন্ধুত্ব জাগিয়ে রাখি আর বর্তমান শিক্ষার্থীদের পাশে দাঁড়াই।</PageHero>
      <main>
        <section className="wrap sec mission">
          <div><Reveal className="eyebrow">আমাদের লক্ষ্য</Reveal><Split className="title">কেন এই পরিষদ</Split></div>
          <p className="bigwords" ref={bw}>{WORDS.map((w, i) => <span key={i}>{w}{' '}</span>)}</p>
        </section>
        <section className="hscroll" ref={hs}>
          <div className="hsticky">
            <div className="wrap hhead"><div className="eyebrow">আমাদের কাজ</div><h2 className="title" style={{ marginBottom: 0 }}>যা আমরা করি</h2></div>
            <div className="htrack" ref={ht}>{PANELS.map(([h, p, pos], i) => (
              <article className="panel" key={h}><div className="ph" style={{ backgroundPosition: pos }}></div><span className="k">{bn('০' + (i + 1))}</span><div className="in"><h3>{h}</h3><p>{p}</p></div></article>))}</div>
          </div>
        </section>
        <section className="wrap sec">
          <Reveal className="eyebrow">যুক্ত হলে</Reveal><Split className="title">সদস্য হওয়ার সুবিধা</Split>
          <div className="why">{WHY.map(([h, p]) => <Reveal key={h}><h3>{h}</h3><p>{p}</p></Reveal>)}</div>
        </section>
        <section className="wrap sec" style={{ paddingTop: 0 }} id="committee">
          <Reveal className="eyebrow">কমিটি</Reveal><Split className="title">কার্যনির্বাহী কমিটি</Split>
          {sorted.length ? <>
            <Reveal as="p" className="lead">সদস্যের কার্ডে ক্লিক করলে বিস্তারিত প্রোফাইল দেখবেন।</Reveal>
            <div className="committee">{sorted.map((c, i) => {
              const inner = <><img src={portrait({ photo: c.photo }, i)} alt={c.name} /><span className="role">{c.role}</span><b>{c.name}</b><span>{[c.batch && 'ব্যাচ ' + bn(c.batch), c.prof].filter(Boolean).join(' · ')}</span>{c.profileId && <em>প্রোফাইল দেখুন →</em>}</>;
              return c.profileId ? <Reveal key={c.id} as={TLink} className="member" to={`/profile/${c.profileId}`}>{inner}</Reveal> : <Reveal key={c.id} className="member">{inner}</Reveal>;
            })}</div></> : <Empty />}
          <Reveal as="p" style={{ marginTop: 36 }}><span className="magnet"><Magnet as={TLink} className="btn" to="/register" pad={60} strength={4}>সদস্য হোন →</Magnet></span></Reveal>
        </section>
      </main>
    </Page>
  );
}
