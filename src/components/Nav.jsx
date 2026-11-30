import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { NAV } from '../data/constants.js';
import { TLink, useGo } from './Transition.jsx';
import { useAuth } from '../lib/auth.jsx';
import { useSettings } from '../lib/content.js';
import { finePointer } from '../lib/util.js';

const Ic = {
  mail: <svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg>,
  phone: <svg viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" /></svg>,
  pin: <svg viewBox="0 0 24 24"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z" /><circle cx="12" cy="10" r="2.5" /></svg>,
  fb: <svg viewBox="0 0 24 24"><path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v7h4v-7h3l1-4h-4V8z" /></svg>,
  yt: <svg viewBox="0 0 24 24"><rect x="2.5" y="5.5" width="19" height="13" rx="4" /><path d="m10 9 5 3-5 3z" /></svg>
};

export default function Nav({ wait }) {
  const { pathname } = useLocation(), go = useGo();
  const { loggedIn, signOut } = useAuth();
  const { settings } = useSettings();
  const I = settings.contact || {};
  const [open, setOpen] = useState(false), [sub, setSub] = useState(null);
  const navRef = useRef(), menuRef = useRef();
  const here = to => (to.split('#')[0] || '/') === pathname && !to.includes('#');

  // classes are toggled directly (the home hero and the scroll-tuck also change them)
  useLayoutEffect(() => { const n = navRef.current; n.classList.toggle('wait', !!wait); n.classList.toggle('hidden-top', !!wait); if (!wait) n.classList.remove('tuck'); }, [wait]);
  useEffect(() => { navRef.current.classList.toggle('menu-open', open); }, [open]);
  // the member dashboard shows the site menu in its own left column instead
  useLayoutEffect(() => { navRef.current.classList.toggle('compact', pathname === '/dashboard'); }, [pathname]);
  // close the mobile menu / dropdown when the route changes
  useEffect(() => { setOpen(false); setSub(null); }, [pathname]);
  useEffect(() => { document.body.style.overflow = open ? 'hidden' : ''; return () => { document.body.style.overflow = ''; }; }, [open]);
  useEffect(() => {
    const click = e => { if (!e.target.closest('.has-sub')) setSub(null); };
    const key = e => { if (e.key === 'Escape') setSub(null); };
    document.addEventListener('click', click); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('click', click); document.removeEventListener('keydown', key); };
  }, []);
  // slide the bar away while scrolling down
  useEffect(() => {
    let last = scrollY;
    const f = () => {
      const n = navRef.current;
      if (n && !n.classList.contains('hidden-top') && !document.body.dataset.noTuck) {
        n.classList.toggle('tuck', scrollY > last && scrollY > 400 && !menuRef.current?.classList.contains('open'));
      }
      last = scrollY;
    };
    addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f);
  }, []);

  const hover = (k, on) => e => { if (e.pointerType === 'mouse' && innerWidth > 1280) setSub(on ? k : null); };
  const logout = async e => { e.preventDefault(); await signOut(); go('/'); };
  let n = 0;
  const delay = () => ({ animationDelay: (.15 + n++ * .06).toFixed(2) + 's' });

  return (
    <header className="nav" id="nav" ref={navRef}>
      <div className="topbar">
        <div className="tb-l">
          {I.email && <span className="tb-item">{Ic.mail}{I.email}</span>}
          {I.phone && <span className="tb-item">{Ic.phone}{I.phone}</span>}
          {!I.email && !I.phone && <span className="tb-item">{Ic.pin}ময়মনসিংহ জিলা স্কুল · স্থাপিত ১৮৫৩</span>}
          <TLink className="tb-item" to="/contact">যোগাযোগ</TLink>
        </div>
        <div className="tb-r">
          {(I.facebook || I.youtube) && <><span className="tb-follow">আমাদের অনুসরণ করুন
            {I.facebook && <a href={I.facebook} target="_blank" rel="noopener noreferrer" aria-label="ফেসবুক">{Ic.fb}</a>}
            {I.youtube && <a href={I.youtube} target="_blank" rel="noopener noreferrer" aria-label="ইউটিউব">{Ic.yt}</a>}</span><span className="tb-sep"></span></>}
          {loggedIn
            ? <><a className="tb-link" href="#logout" onClick={logout}>লগআউট</a><TLink className="tb-cta" to="/dashboard" aria-current={pathname === '/dashboard' ? 'page' : undefined}>ড্যাশবোর্ড <span aria-hidden="true">→</span></TLink></>
            : <><TLink className="tb-link" to="/login" aria-current={pathname === '/login' ? 'page' : undefined}>লগইন</TLink><TLink className="tb-cta" to="/membership" aria-current={pathname === '/membership' ? 'page' : undefined}>সদস্য হোন <span aria-hidden="true">→</span></TLink></>}
        </div>
      </div>
      <TLink className="brand" to="/#welcome"><span className="seal">১৮৫৩</span>ময়মনসিংহ জিলা স্কুল অ্যালামনাই</TLink>
      <button className={'burger' + (open ? ' x' : '')} id="burger" aria-label="মেনু খুলুন" aria-expanded={open} onClick={() => setOpen(o => !o)}><i></i><i></i><i></i></button>
      <ul className={'menu' + (open ? ' open' : '')} id="menu" ref={menuRef}>
        {NAV.map(item => item.items ? (
          <li key={item.label} className={'has-sub' + (item.items.some(i => here(i.to)) ? ' here' : '') + (sub === item.label ? ' open' : '')} style={delay()}
              onPointerEnter={hover(item.label, true)} onPointerLeave={hover(item.label, false)}>
            <button className="sub-btn" aria-expanded={sub === item.label} onClick={() => setSub(s => (s === item.label ? null : item.label))}>{item.label}
              <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" /></svg></button>
            <ul className="sub">{item.items.map((i, k) => <li key={i.to} style={{ '--k': k }}><TLink to={i.to} aria-current={here(i.to) ? 'page' : undefined}>{i.label}</TLink></li>)}</ul>
          </li>
        ) : (
          <li key={item.to} style={delay()}><TLink to={item.skip ? '/#welcome' : item.to} aria-current={here(item.to) ? 'page' : undefined}>{item.label}</TLink></li>
        ))}
      </ul>
    </header>
  );
}
