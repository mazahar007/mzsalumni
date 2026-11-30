import { createElement, useEffect, useRef, useState } from 'react';
import { bn, clamp, reduced, finePointer } from '../lib/util.js';
import { TLink } from './Transition.jsx';

// one shared observer: calls back the first time an element is visible.
// (The "in" state lives in React, so re-rendering a revealed element never hides it again.)
let io;
const cbs = new WeakMap();
const watch = (el, onIn) => {
  if (!io) io = new IntersectionObserver(es => {
    let k = 0;
    es.forEach(e => {
      if (!e.isIntersecting) return;
      if (e.target.classList.contains('reveal') && e.target.dataset.stagger !== 'off') e.target.style.transitionDelay = (k++ * .1) + 's';
      const f = cbs.get(e.target); f && f(); io.unobserve(e.target);
    });
  }, { threshold: .15, rootMargin: '0px 0px -5% 0px' });
  cbs.set(el, onIn); io.observe(el);
};

/** fade/slide in on scroll. variant: '', 'from-l', 'from-r', 'zoom' */
export function Reveal({ as = 'div', variant = '', className = '', children, ...rest }) {
  const ref = useRef(), [seen, setSeen] = useState(false);
  useEffect(() => { ref.current && watch(ref.current, () => setSeen(true)); }, []);
  return createElement(as, { ref, className: `reveal ${variant} ${className}${seen ? ' in' : ''}`.replace(/\s+/g, ' ').trim(), ...rest }, children);
}

/** headline that reveals word by word; text-only children */
export function Split({ as = 'h2', className = '', children, ...rest }) {
  const ref = useRef(), [seen, setSeen] = useState(false);
  useEffect(() => { ref.current && watch(ref.current, () => setSeen(true)); }, []);
  const words = String(children).split(/(\s+)/).filter(Boolean);
  let i = 0;
  return createElement(as, { ref, className: `split ${className}${seen ? ' in' : ''}`.trim(), ...rest },
    words.map((w, k) => /^\s+$/.test(w) ? w : <span className="w" key={k}><span style={{ transitionDelay: (i++ * .07) + 's' }}>{w}</span></span>));
}

/** number that counts up when it scrolls into view */
export function CountUp({ to, suffix = '', className = '' }) {
  const ref = useRef(), [v, setV] = useState(0);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const o = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return; o.disconnect();
      const t0 = performance.now(), dur = 1600;
      const tick = now => { const k = clamp((now - t0) / dur); setV(Math.round(to * (1 - Math.pow(1 - k, 4)))); if (k < 1) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    }), { threshold: .6 });
    o.observe(el); return () => o.disconnect();
  }, [to]);
  return <span ref={ref} className={className}>{bn(v)}{suffix}</span>;
}

/** element that leans toward the pointer */
export function useMagnet(ref, pad = 60, strength = 4) {
  useEffect(() => {
    const el = ref.current; if (!el || reduced() || !finePointer()) return;
    let active = false;
    const mv = e => {
      const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const inside = e.clientX > r.left - pad && e.clientX < r.right + pad && e.clientY > r.top - pad && e.clientY < r.bottom + pad;
      if (inside) { if (!active) { active = true; el.style.transition = 'transform .3s ease-out'; } el.style.transform = `translate3d(${(e.clientX - cx) / strength}px,${(e.clientY - cy) / strength}px,0)`; }
      else if (active) { active = false; el.style.transition = 'transform .6s ease-in-out'; el.style.transform = ''; }
    };
    addEventListener('pointermove', mv, { passive: true });
    return () => removeEventListener('pointermove', mv);
  }, [ref, pad, strength]);
}
export function Magnet({ as = 'a', pad, strength, children, ...rest }) {
  const ref = useRef(); useMagnet(ref, pad, strength);
  return createElement(as, { ref, ...rest }, children);
}

/** inner-page title band with a slow parallax */
export function PageHero({ crumb, title, children }) {
  const bg = useRef();
  useEffect(() => {
    if (reduced()) return;
    const f = () => { if (bg.current) bg.current.style.transform = `translateY(${scrollY * .3}px) scale(1.05)`; };
    addEventListener('scroll', f, { passive: true }); f();
    return () => removeEventListener('scroll', f);
  }, []);
  return (
    <header className="phero"><div className="bg" ref={bg}></div><span className="orb a"></span><span className="orb b"></span>
      <div className="wrap">
        <Reveal className="crumb"><TLink to="/">হোম</TLink> / {crumb}</Reveal>
        <Split as="h1">{title}</Split>
        {children && <Reveal as="p">{children}</Reveal>}
      </div>
    </header>
  );
}
