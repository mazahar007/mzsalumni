import { useEffect, useRef } from 'react';
import { NAV, FLAT_NAV } from '../data/constants.js';
import { TLink, useGo } from './Transition.jsx';
import { useAuth } from '../lib/auth.jsx';

const Col = ({ title, list }) => (
  <div><h5>{title}</h5><p>{list.map((l, i) => <span key={l.to + i}>{i > 0 && <br />}{l.to === '#logout' ? l.node : <TLink to={l.to}>{l.label}</TLink>}</span>)}</p></div>
);

export default function Footer() {
  const { loggedIn, signOut } = useAuth(), go = useGo();
  const big = useRef();
  // the giant name always fills the width
  useEffect(() => {
    const fb = big.current; if (!fb) return;
    const span = fb.firstElementChild;
    const fit = () => { span.style.fontSize = '100px'; const cs = getComputedStyle(fb); const w = fb.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); if (span.offsetWidth) span.style.fontSize = (100 * w / span.offsetWidth * .995) + 'px'; };
    fit(); document.fonts && document.fonts.ready.then(fit); addEventListener('resize', fit);
    const o = new IntersectionObserver((es, ob) => es.forEach(e => { if (e.isIntersecting) { fb.classList.add('in'); ob.disconnect(); } }), { threshold: .3 });
    o.observe(fb);
    return () => { removeEventListener('resize', fit); o.disconnect(); };
  }, []);
  const cta = loggedIn ? { to: '/dashboard', label: 'ড্যাশবোর্ড' } : { to: '/membership', label: 'সদস্য হোন' };
  const auth = loggedIn
    ? { to: '#logout', node: <a href="#logout" onClick={async e => { e.preventDefault(); await signOut(); go('/'); }}>লগআউট</a> }
    : { to: '/login', label: 'লগইন' };
  return (
    <footer className="site" id="contact-foot">
      <div className="fband" aria-hidden="true"><div className="fstrip"></div></div>
      <div className="big" id="footBig" ref={big}><span>ময়মনসিংহ জিলা স্কুল · ১৮৫৩</span></div>
      <div className="wrap">
        <div className="cols">
          <div><h5>জিলা স্কুল অ্যালামনাই</h5><p>ময়মনসিংহ জিলা স্কুল<br />স্থাপিত ১৮৫৩ · ময়মনসিংহ, বাংলাদেশ</p></div>
          <Col title="পরিচিতি" list={NAV[1].items} />
          <Col title="কার্যক্রম" list={[...NAV[2].items, cta, auth]} />
          <Col title="আরও" list={FLAT_NAV.slice(-5)} />
        </div>
        <div className="copy">© ময়মনসিংহ জিলা স্কুল অ্যালামনাই · <a href="/admin">কমিটি অ্যাডমিন</a></div>
      </div>
    </footer>
  );
}
