import { createContext, forwardRef, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { reduced } from '../lib/util.js';

const Ctx = createContext(null);
export const useGo = () => useContext(Ctx);

/** page curtain: covers the screen, switches route, lifts again */
export function TransitionProvider({ children }) {
  const nav = useNavigate(), loc = useLocation();
  const [cover, setCover] = useState(false), [run, setRun] = useState(0);
  const busy = useRef(false);
  const go = useCallback(to => {
    if (busy.current) return;
    if (reduced()) { nav(to); return; }
    busy.current = true; setCover(true);
    setTimeout(() => { nav(to); window.scrollTo(0, 0); setCover(false); setRun(n => n + 1); busy.current = false; }, 520);
  }, [nav]);
  // plain hash jumps on the same page
  useEffect(() => {
    if (!loc.hash) return;
    const t = setTimeout(() => { const el = document.getElementById(loc.hash.slice(1)); if (el) el.scrollIntoView({ behavior: 'smooth' }); }, 700);
    return () => clearTimeout(t);
  }, [loc.pathname, loc.hash]);
  return (
    <Ctx.Provider value={go}>
      <div className={'curtain' + (cover ? ' in' : '')} key={run}><div className="seal">১৮৫৩</div></div>
      {children}
    </Ctx.Provider>
  );
}

/** internal link that plays the curtain; same-page hash links just scroll */
export const TLink = forwardRef(function TLink({ to, children, onClick, ...rest }, ref) {
  const go = useGo(), loc = useLocation();
  const [path, hash] = String(to).split('#');
  const click = e => {
    onClick && onClick(e);
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || rest.target === '_blank') return;
    e.preventDefault();
    if ((path || '/') === loc.pathname || path === '') {
      if (hash) { const el = document.getElementById(hash); if (el) el.scrollIntoView({ behavior: 'smooth' }); }
      else window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    go(to);
  };
  return <Link ref={ref} to={to} onClick={click} {...rest}>{children}</Link>;
});
