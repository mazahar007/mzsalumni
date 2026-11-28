import { useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Nav from './Nav.jsx';
import Footer from './Footer.jsx';
import { TransitionProvider } from './Transition.jsx';
import { reduced, finePointer } from '../lib/util.js';

function Progress() {
  const ref = useRef();
  useEffect(() => {
    const f = () => { const max = document.documentElement.scrollHeight - innerHeight; if (ref.current) ref.current.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`; };
    addEventListener('scroll', f, { passive: true }); addEventListener('resize', f); f();
    const t = setInterval(f, 800);
    return () => { removeEventListener('scroll', f); removeEventListener('resize', f); clearInterval(t); };
  }, []);
  return <div className="progress" ref={ref}></div>;
}
function Cursor() {
  const ref = useRef();
  useEffect(() => {
    if (reduced() || !finePointer()) return;
    const c = ref.current; let x = 0, y = 0, cx = 0, cy = 0, raf;
    const mv = e => { x = e.clientX; y = e.clientY; c.classList.add('on'); c.classList.toggle('big', !!e.target.closest?.('a,button,.tcard,.person,[data-cursor]')); };
    const lv = () => c.classList.remove('on');
    addEventListener('pointermove', mv, { passive: true }); document.addEventListener('pointerleave', lv);
    (function loop() { cx += (x - cx) * .2; cy += (y - cy) * .2; c.style.transform = `translate(${cx}px,${cy}px)`; raf = requestAnimationFrame(loop); })();
    return () => { removeEventListener('pointermove', mv); document.removeEventListener('pointerleave', lv); cancelAnimationFrame(raf); };
  }, []);
  return <div className="cursor" ref={ref}></div>;
}

export default function Layout() {
  const { pathname } = useLocation();
  const home = pathname === '/';
  return (
    <TransitionProvider>
      <Progress /><Cursor />
      {!pathname.startsWith('/profile') && <Nav wait={home} />}
      <Outlet />
      <Footer />
    </TransitionProvider>
  );
}
