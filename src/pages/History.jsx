import { useEffect, useRef, useState } from 'react';
import './History.css';
import Page from '../components/Page.jsx';
import { PageHero, Reveal } from '../components/Fx.jsx';
import { useContent } from '../lib/content.js';
import { DEFAULT_HISTORY } from '../data/constants.js';
import { bn, clamp } from '../lib/util.js';

export default function History() {
  const { items } = useContent('history');
  const list = (items.length ? [...items].sort((a, b) => a.year - b.year) : DEFAULT_HISTORY);
  const tl = useRef(), fill = useRef(), [big, setBig] = useState(list[0].year), [on, setOn] = useState({});
  useEffect(() => {
    const evs = [...tl.current.querySelectorAll('.ev')];
    const io = new IntersectionObserver(es => es.forEach(e => setOn(o => ({ ...o, [e.target.dataset.i]: e.isIntersecting }))), { rootMargin: '-40% 0px -40% 0px' });
    evs.forEach(e => io.observe(e));
    const f = () => {
      const r = tl.current.getBoundingClientRect(), k = clamp((innerHeight * .5 - r.top) / r.height);
      fill.current.style.transform = `scaleY(${k})`;
      let y = list[0].year; evs.forEach(e => { if (e.getBoundingClientRect().top < innerHeight * .55) y = +e.dataset.y; });
      setBig(y);
    };
    addEventListener('scroll', f, { passive: true }); f();
    return () => { io.disconnect(); removeEventListener('scroll', f); };
  }, [list.length]);                                        // eslint-disable-line react-hooks/exhaustive-deps
  const pos = ['50% 30%', '30% 45%', '70% 40%', '20% 60%', '60% 70%', '50% 55%'];
  return (
    <Page name="history" title="স্কুলের ইতিহাস">
      <PageHero crumb="স্কুলের ইতিহাস" title="১৮৫৩ থেকে আজ">প্রতিষ্ঠার বছর থেকে আজ পর্যন্ত ময়মনসিংহ জিলা স্কুলের পথচলা। স্ক্রল করে সময়ের ভেতর দিয়ে এগিয়ে চলুন।</PageHero>
      <main className="wrap sec"><div className="tl" id="tl" ref={tl}><span className="fill" ref={fill}></span>
        {list.map((h, i) => (
          <article key={h.id || h.year} className={'ev' + (on[i] ? ' in' : '')} data-y={h.year} data-i={i}>
            <Reveal className="txt"><div className="yr">{bn(h.year)}</div><h3>{h.title}</h3><p>{h.text}</p></Reveal>
            <Reveal variant="zoom" className="pic" style={{ backgroundPosition: pos[i % pos.length] }}></Reveal>
          </article>))}
      </div></main>
      <div className="bigyear" aria-hidden="true">{bn(big)}</div>
    </Page>
  );
}
