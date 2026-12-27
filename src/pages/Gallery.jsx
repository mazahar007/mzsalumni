import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './Gallery.css';
import Page from '../components/Page.jsx';
import { Reveal, Split, Magnet } from '../components/Fx.jsx';
import { TLink } from '../components/Transition.jsx';
import { approvedPhotos } from '../lib/api.js';
import { THIS_YEAR, FIRST_YEAR } from '../data/constants.js';
import { bn, reduced as isReduced, finePointer } from '../lib/util.js';

// views of the school that hang in the hall next to the newest pictures
const CAMPUS = [1, 5, 3, 4, 2].map(n => ({ id: 'campus-' + n, url: `/art/campus-${n}.webp`, campus: true, caption: 'আমাদের ক্যাম্পাস', category: 'ময়মনসিংহ জিলা স্কুল' }));
const webgl = () => { try { const c = document.createElement('canvas'), g = c.getContext('webgl2'); if (!g) return false; const l = g.getExtension('WEBGL_lose_context'); l && l.loseContext(); return true; } catch { return false; } };

/* the brass bell: a few inharmonic partials that die away, made on the spot */
let actx = null;
function ringBell() {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume(); const t = actx.currentTime + .01, out = actx.createGain(); out.gain.value = .22; out.connect(actx.destination);
    [[523, 1, 3.6], [1.5, .5, 2.8], [2.32, .55, 2.2], [2.94, .35, 1.7], [4.18, .28, 1.0], [5.43, .2, .6], [7.9, .14, .25]].forEach(([f, a, d], i) => { const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = i ? 523 * f : f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + .004); g.gain.exponentialRampToValueAtTime(.0004, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + .05); });
  } catch { /* no sound available */ }
}

const by = p => (p.name ? `ছবি দিয়েছেন ${p.name}` : '');
const titleOf = p => p.caption || p.category || 'স্মৃতি';

/** one picture, large, with its story; steps through the pictures of the same batch */
function Viewer({ list, at, onAt, onClose, back }) {
  const p = list[at], box = useRef(), touch = useRef(null);
  const go = useCallback(d => onAt((at + d + list.length) % list.length), [at, list.length, onAt]);
  useEffect(() => {
    const prev = document.activeElement; box.current.querySelector('.gv-x').focus({ preventScroll: true });
    return () => prev && prev.focus && prev.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const k = e => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); } else if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'Tab') { const f = [...box.current.querySelectorAll('button,a')], i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } }
    };
    addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true);
  }, [go, onClose]);
  return (
    <div className="gv" ref={box} role="dialog" aria-modal="true" aria-label={titleOf(p)}
      onPointerDown={e => { touch.current = e.clientX; }} onPointerUp={e => { const d = e.clientX - (touch.current ?? e.clientX); touch.current = null; if (e.pointerType !== 'mouse' && Math.abs(d) > 45 && list.length > 1) go(d < 0 ? 1 : -1); }}>
      <button className="gv-x" onClick={onClose}>← {back}</button>
      <div className="gv-pic" onClick={e => { if (e.target === e.currentTarget) onClose(); }}><img key={p.id} src={p.url} alt={titleOf(p)} draggable="false" /></div>
      <div className="gv-txt">
        {!p.campus && <p className="gv-batch">এসএসসি ব্যাচ {bn(p.batch)}{p.caption && p.category ? ' · ' + p.category : ''}</p>}
        <h3>{titleOf(p)}</h3>
        <p className="gv-by">{p.campus ? p.category : by(p)}</p>
        {!p.campus && <div className="gv-links"><TLink to={`/directory#b${p.batch}`}>এই ব্যাচের সদস্যরা →</TLink><TLink to={`/upload?batch=${p.batch}`}>ছবি পাঠান ↗</TLink></div>}
        {list.length > 1 && <div className="gv-nav"><button onClick={() => go(-1)} aria-label="আগের ছবি">←</button><span>{bn(at + 1)} / {bn(list.length)}</span><button onClick={() => go(1)} aria-label="পরের ছবি">→</button></div>}
      </div>
    </div>
  );
}

export default function Gallery() {
  const [photos, setPhotos] = useState(null), [failed, setFailed] = useState(false);
  const [state, setState] = useState('load'), [prog, setProg] = useState(0);         // load → ready (or none: no 3D here)
  const [inside, setInside] = useState(false), [where, setWhere] = useState({ wing: -1 }), [menu, setMenu] = useState(false), [help, setHelp] = useState(false), [tip, setTip] = useState(null), [view, setView] = useState(null);
  const cv = useRef(), stage = useRef(), hall = useRef(null), stick = useRef(), busy = useRef(false), live = useRef({});
  const touchy = useMemo(() => !finePointer(), []);
  const want = useMemo(() => { const y = +new URLSearchParams(location.search).get('batch'); return y >= FIRST_YEAR && y <= THIS_YEAR ? y : 0; }, []);
  live.current = { inside, view, menu };

  useEffect(() => { let on = true; approvedPhotos().then(l => on && setPhotos(l.filter(p => p && p.url && p.batch)), () => { if (on) { setPhotos([]); setFailed(true); } }); return () => { on = false; }; }, []);
  const groups = useMemo(() => { const g = {}; (photos || []).forEach(p => (g[+p.batch] ||= []).push(p)); return Object.entries(g).map(([y, l]) => [+y, l]).sort((a, b) => b[0] - a[0]); }, [photos]);
  const listOf = useCallback(p => (p.campus ? CAMPUS : (photos || []).filter(q => +q.batch === +p.batch)), [photos]);

  /* ---- the 3D hall ---- */
  useEffect(() => {
    if (!photos) return; if (!webgl()) { setState('none'); return; }
    let dead = false, raf = 0, h = null, seen = true, last = 0;
    const io = new IntersectionObserver(e => { seen = e[0].isIntersecting; }); io.observe(stage.current);
    const ro = new ResizeObserver(() => h && h.resize()), awake = () => { last = 0; h && h.wake(); };
    const lost = e => { e.preventDefault(); if (!dead) { setInside(false); setState('none'); } };
    const canvas = cv.current; canvas.addEventListener('webglcontextlost', lost);
    import('../lib/hall3d/hall.js').then(m => dead ? null : m.createHall(canvas, { photos, campus: CAMPUS, first: FIRST_YEAR, last: THIS_YEAR, onProgress: v => !dead && setProg(v), onWhere: w => !dead && setWhere(w) })).then(q => {
      if (!q) return; if (dead) { q.dispose(); return; } h = hall.current = q; if (import.meta.env.MODE === 'test') window.__hall = q; setState('ready');
      const calm = isReduced(); let first = true;
      const loop = t => { raf = requestAnimationFrame(loop); if (!seen || document.hidden || live.current.view && !live.current.moving) { last = t; return; } if (calm && !live.current.inside && !first) { last = t; return; } first = false; q.frame(last ? (t - last) / 1000 : .016); last = t; };
      raf = requestAnimationFrame(loop);
    }).catch(() => { if (!dead) setState('none'); });
    ro.observe(canvas); document.addEventListener('visibilitychange', awake);
    return () => { dead = true; cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); document.removeEventListener('visibilitychange', awake); canvas.removeEventListener('webglcontextlost', lost); hall.current = null; h && h.dispose(); };
  }, [photos]);

  /* ---- going in and out ---- */
  const travel = useCallback(p => { busy.current = true; setTip(null); return p.then(ok => { busy.current = false; return ok; }); }, []);
  const enter = () => { const h = hall.current; if (!h) return; setInside(true); setHelp(true); h.enter(); if (want) setTimeout(() => hall.current && travel(hall.current.goBatch(want)), 900); };
  const leave = useCallback(() => { setInside(false); setMenu(false); setHelp(false); setTip(null); setView(null); const h = hall.current; if (h) h.leave(); }, []);
  useEffect(() => {
    if (!inside) return; const y = scrollY; document.documentElement.classList.add('in-hall');
    const t = setTimeout(() => setHelp(false), 9000);
    return () => { document.documentElement.classList.remove('in-hall'); clearTimeout(t); scrollTo({ top: y, behavior: 'instant' }); };
  }, [inside]);

  const openPhoto = useCallback(p => { const h = hall.current, l = listOf(p), n = Math.max(0, l.findIndex(q => q.id === p.id)); if (!h || !h.has(p.id)) { setView({ list: l, at: n, wall: true }); return; } travel(h.goPhoto(p.id)).then(ok => { if (ok && live.current.inside) setTimeout(() => live.current.inside && setView({ list: l, at: n, wall: true }), 220); }); }, [listOf, travel]);
  const act = useCallback(k => {
    const h = hall.current; if (!k || !h) return;
    if (k.type === 'photo') openPhoto(k.photo); else if (k.type === 'bell') { h.ring(); ringBell(); } else if (k.type === 'sign') travel(h.goWing(k.wing)); else if (k.type === 'floor') travel(h.walkTo(k.x, k.z));
    else if (k.type === 'empty') travel(h.goBatch(k.year));
  }, [openPhoto, travel]);

  /* ---- mouse, touch and keys ---- */
  useEffect(() => {
    if (!inside) return; const c = cv.current, keys = new Set(), offs = [], on = (t, e, f, o) => { t.addEventListener(e, f, o); offs.push(() => t.removeEventListener(e, f, o)); };
    let drag = null, lastTip = 0; const h = () => hall.current;
    on(c, 'pointerdown', e => { if (drag) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: e.timeStamp, moved: false, vx: 0, vy: 0, lt: e.timeStamp }; h() && h().hold(); c.setPointerCapture(e.pointerId); setMenu(false); });
    on(c, 'pointermove', e => {
      if (drag && drag.id === e.pointerId) {
        if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 7) return; if (!drag.moved) { drag.moved = true; setTip(null); setHelp(false); }
        const k = e.pointerType === 'mouse' ? .0032 : .0052; const dx = (e.clientX - drag.x) * k, dy = (e.clientY - drag.y) * k, dt = Math.max(4, e.timeStamp - drag.lt) / 1000; h() && h().turn(dx, dy); drag.vx += (dx / dt - drag.vx) * .4; drag.vy += (dy / dt - drag.vy) * .4; drag.lt = e.timeStamp; drag.x = e.clientX; drag.y = e.clientY; return;
      }
      if (e.pointerType !== 'mouse' || busy.current || e.timeStamp - lastTip < 70 || !h()) return; lastTip = e.timeStamp;
      const k = h().pick(e.clientX, e.clientY); c.style.cursor = k && k.type !== 'floor' ? 'pointer' : 'grab';
      setTip(k && k.type === 'photo' ? { x: e.clientX, y: e.clientY, a: titleOf(k.photo), b: k.photo.campus ? '' : 'ব্যাচ ' + bn(k.photo.batch) } : k && k.type === 'bell' ? { x: e.clientX, y: e.clientY, a: 'স্কুলের ঘণ্টা', b: 'বাজাতে ক্লিক করুন' } : null);
    });
    const up = e => { if (!drag || drag.id !== e.pointerId) return; const d = drag; drag = null; if (d.moved && e.type === 'pointerup' && e.pointerType !== 'mouse' && e.timeStamp - d.lt < 90 && h()) h().fling(d.vx, d.vy); if (e.type === 'pointercancel' || d.moved || e.timeStamp - d.t > 700 || !h()) return; setHelp(false); act(h().pick(e.clientX, e.clientY, true)); };
    on(c, 'pointerup', up); on(c, 'pointercancel', up); on(c, 'pointerleave', () => setTip(null));
    on(c, 'wheel', e => { e.preventDefault(); if (!h() || busy.current) return; h().move(0, e.deltaY < 0 ? .8 : -.8); clearTimeout(c._w); c._w = setTimeout(() => !keys.size && h() && h().move(0, 0), 160); }, { passive: false });
    const MOVE = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], KeyD: [1, 0] }, TURN = { ArrowLeft: 1, ArrowRight: -1, KeyQ: 1, KeyE: -1 };
    const apply = () => { let x = 0, y = 0, t = 0; keys.forEach(k => { if (MOVE[k]) { x += MOVE[k][0]; y += MOVE[k][1]; } if (TURN[k]) t += TURN[k]; }); const l = Math.hypot(x, y) || 1; h() && (h().move(x / l, y / l, keys.has('ShiftLeft') || keys.has('ShiftRight')), h().turnRate(t)); };
    on(window, 'keydown', e => {
      if (live.current.view || e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === 'Escape') { if (live.current.menu) setMenu(false); else leave(); return; }
      if (MOVE[e.code] || TURN[e.code] || /^Shift/.test(e.code)) { if (/^Arrow/.test(e.code)) e.preventDefault(); keys.add(e.code); setHelp(false); setTip(null); apply(); }
    });
    on(window, 'keyup', e => { if (keys.delete(e.code)) apply(); }); on(window, 'blur', () => { keys.clear(); apply(); });
    return () => { offs.forEach(f => f()); clearTimeout(c._w); c.style.cursor = ''; if (h()) { h().move(0, 0); h().turnRate(0); } };
  }, [inside, act, leave]);

  // thumb stick for phones
  const joy = e => {
    const el = stick.current, r = el.getBoundingClientRect(), R = r.width / 2; if (e.type === 'pointerdown') { el.setPointerCapture(e.pointerId); el.dataset.on = '1'; setHelp(false); } if (!el.dataset.on) return;
    let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    if (e.type === 'pointerup' || e.type === 'pointercancel') { x = y = 0; delete el.dataset.on; } el.firstChild.style.transform = `translate(${x * R * .55}px,${y * R * .55}px)`; const dz = v => (Math.abs(v) < .12 ? 0 : v); hall.current && hall.current.move(dz(x) * .8, -dz(y), l > .97);
  };
  const jump = p => { setMenu(false); setHelp(false); travel(p); };
  const step = n => { const w = view; setView({ ...w, at: n }); const h = hall.current, id = w.list[n].id; if (w.wall && h && h.has(id)) { live.current.moving = true; h.goPhoto(id).then(() => { live.current.moving = false; }); } };
  const count = photos ? photos.length : 0, decades = useMemo(() => { const o = []; for (let d = Math.floor(THIS_YEAR / 10) * 10; d >= Math.floor(FIRST_YEAR / 10) * 10 && o.length < 8; d -= 10) o.push([d, groups.filter(([y]) => y >= d && y < d + 10).reduce((n, [, l]) => n + l.length, 0)]); return o; }, [groups]);

  return (
    <Page name="gallery" title="স্মৃতির হলঘর" dark noTuck>
      <div className={'hall' + (inside ? ' inside' : '') + (state === 'ready' ? ' ready' : '') + (state === 'none' ? ' none' : '')} ref={stage}>
        <canvas ref={cv} aria-label="স্মৃতির হলঘর, থ্রিডি" />
        {!inside && <div className="hall-in">
          <Split as="h1">স্মৃতির হলঘর</Split>
          <p>{state === 'none' ? 'ব্যাচ ধরে সাজানো আমাদের সবার ছবি।' : 'আট দশকের আটটি কক্ষ। হেঁটে হেঁটে দেখুন আপনার ব্যাচের ছবি।'}</p>
          <div className="hall-go">
            {state !== 'none' && <button className="btn" disabled={state !== 'ready'} onClick={enter}>{state === 'ready' ? (want ? `ব্যাচ ${bn(want)}-এর দেয়ালে যান →` : 'ভেতরে ঢুকুন →') : `সাজানো হচ্ছে… ${bn(Math.round(prog * 100))}%`}</button>}
            <a className="btn ghost" href="#all" onClick={e => { e.preventDefault(); document.getElementById('all').scrollIntoView({ behavior: isReduced() ? 'auto' : 'smooth' }); }}>সব ছবি এক পাতায়</a>
          </div>
        </div>}
        {inside && <div className="hud" aria-hidden={!!view}>
          <button className="hud-out" onClick={leave}>← বের হন</button>
          <div className="hud-where" aria-live="polite">{where.wing < 0 ? <b>মূল হলঘর</b> : <><b>{bn(where.decade)}-এর দশক</b>{where.year && <span>ব্যাচ {bn(where.year)}</span>}</>}</div>
          <div className={'hud-dec' + (menu ? ' open' : '')}>
            <button className="hud-btn" aria-expanded={menu} onClick={() => { setMenu(!menu); setHelp(false); }}>দশক বাছুন</button>
            <ul>{[<li key="h"><button className={where.wing < 0 ? 'on' : ''} onClick={() => jump(hall.current.goHome())}>মূল হলঘর</button></li>, ...decades.map(([d, n], i) => <li key={d}><button className={where.wing === i ? 'on' : ''} onClick={() => jump(hall.current.goWing(i))}>{bn(d)}-এর দশক{n > 0 && <i>{bn(n)}</i>}</button></li>)]}</ul>
          </div>
          {where.year && !groups.some(([y]) => y === where.year) && <TLink className="hud-send btn" to={`/upload?batch=${where.year}`}>ব্যাচ {bn(where.year)}-এর ছবি পাঠান</TLink>}
          {touchy && <div className="stick" ref={stick} onPointerDown={joy} onPointerMove={joy} onPointerUp={joy} onPointerCancel={joy} aria-hidden="true"><i></i></div>}
          {help && <div className="hud-help">{touchy ? <p>নিচের গোল বোতাম টেনে হাঁটুন<br />স্ক্রিনে আঙুল টেনে চারপাশ দেখুন<br />ছবিতে চাপ দিলে বড় হয়ে খুলবে</p> : <p><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> বা তীর চিহ্ন দিয়ে হাঁটুন, অথবা মেঝেতে ক্লিক করুন<br />মাউস চেপে টেনে চারপাশ দেখুন, ছবিতে ক্লিক করলে বড় হয়ে খুলবে</p>}</div>}
          {tip && <div className="hud-tip" style={{ left: tip.x, top: tip.y }}><b>{tip.a}</b>{tip.b && <span>{tip.b}</span>}</div>}
        </div>}
      </div>

      <section className="all sec" id="all"><div className="wrap">
        <Split>সব ছবি এক পাতায়</Split>
        <p className="all-sub">{photos === null ? 'লোড হচ্ছে…' : failed ? 'ছবি আনা যায়নি। পরে আবার চেষ্টা করুন।' : count ? `এ পর্যন্ত ${bn(count)}টি ছবি এসেছে` : 'এখনো কোনো ছবি আসেনি। প্রথম ছবিটা আপনিই পাঠান।'}</p>
        {groups.map(([y, l]) => <div className="all-g" key={y}><h3>ব্যাচ {bn(y)}</h3><div className="all-row">{l.map((p, i) => <button key={p.id} onClick={() => setView({ list: l, at: i })}><img src={p.url} alt={titleOf(p)} loading="lazy" /><span>{titleOf(p)}</span></button>)}</div></div>)}
      </div></section>
      <section className="after sec"><div className="wrap">
        <Split>আপনার ব্যাচের ছবি আছে?</Split>
        <Reveal as="p">পুরনো ছবি পাঠালে সেটা ফ্রেমে বাঁধাই হয়ে আপনার ব্যাচের দেয়ালে ঝুলবে।</Reveal>
        <Reveal as="span" className="magnet"><Magnet as={TLink} className="btn" to="/upload" pad={60} strength={4}>ছবি পাঠান →</Magnet></Reveal>
      </div></section>
      {view && <Viewer list={view.list} at={view.at} onAt={step} onClose={() => { setView(null); live.current.moving = false; hall.current && hall.current.wake(); }} back={inside ? 'হলঘরে ফিরুন' : 'বন্ধ করুন'} />}
    </Page>
  );
}
