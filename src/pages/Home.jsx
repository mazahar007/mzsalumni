import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import './Home.css';
import Page from '../components/Page.jsx';
import { Reveal, Split, CountUp, Magnet } from '../components/Fx.jsx';
import { TLink } from '../components/Transition.jsx';
import { useContent, useSettings } from '../lib/content.js';
import { publicProfiles } from '../lib/api.js';
import { bn, clamp, seg, ease, dateParts, reduced as isReduced } from '../lib/util.js';
import { THIS_YEAR, FIRST_YEAR } from '../data/constants.js';
import { STOPS } from '../lib/school3d/path.js';

/* ---- the gate-opening hero: a walk through the 3D school, with sound ---- */
function useHero() {
  useEffect(() => {
  let dead = false; const offs = [];
  const on = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); offs.push(() => t.removeEventListener(ev, fn, o)); };

  const $ = id => document.getElementById(id);
  const nav = document.getElementById('nav');
  const reduced = isReduced();

  /* ================= MUSIC: the school song, from the moment the gate is open until the page itself appears ================= */
  const Music = {
    phase: 'off',                                    // off → playing → fading → off …; plays whenever we stand inside the open gate
    blocked: false,                                  // the clip ran out while still in the gate: wait until we leave before replaying
    want(on){
      if (!on) { this.blocked = false; if (this.phase === 'playing') this.fade(); return; }
      if (this.blocked || !Sound.on) return;
      if (this.phase === 'fading') { this.up(); return; }          // came back before it died away: just rise again
      if (this.phase === 'off') this.start();
    },
    start(){
      const c = Sound.graph(); if (!c || c.state !== 'running') return;
      this.phase = 'playing';
      const a = Sound.song; a.currentTime = 0; a.play().catch(() => { this.phase = 'off'; });
      const g = Sound.songGain.gain, now = c.currentTime;
      g.cancelScheduledValues(now); g.setValueAtTime(0, now); g.linearRampToValueAtTime(.35, now + 1.5);   // soft entry, kept under the gate sounds
    },
    up(){
      clearTimeout(this.tm); this.phase = 'playing';
      const c = Sound.ctx, g = Sound.songGain.gain, now = c.currentTime;
      g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(.35, now + 1);
    },
    fade(){                                          // entering the site: let it die away slowly
      this.phase = 'fading';
      const c = Sound.ctx, g = Sound.songGain.gain, now = c.currentTime;
      g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0, now + 4);
      clearTimeout(this.tm); this.tm = setTimeout(() => { Sound.song.pause(); this.phase = 'off'; }, 4200);
    },
    pause(){ if (Sound.song) Sound.song.pause(); },
    resume(){ if (this.phase === 'playing' || this.phase === 'fading') Sound.song.play().catch(() => {}); }
  };

  /* short synthesized sounds: the latch letting go, the leaf hitting its stopper */
  const Sfx = {
    noise(c){ if (this.nb) return this.nb; const b = c.createBuffer(1, Math.round(c.sampleRate * .4), c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return (this.nb = b); },
    ready(){ const c = Sound.ctx; return c && Sound.on && c.state === 'running' ? c : null; },
    thunk(power){
      const c = this.ready(); if (!c) return; const t = c.currentTime, v = Math.min(1, power);
      const n = c.createBufferSource(); n.buffer = this.noise(c);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 480;
      const g = c.createGain(); g.gain.setValueAtTime(.5 * v, t); g.gain.exponentialRampToValueAtTime(.001, t + .3);
      n.connect(lp).connect(g).connect(c.destination); n.start(t); n.stop(t + .32);
      const o = c.createOscillator(); o.frequency.setValueAtTime(92, t); o.frequency.exponentialRampToValueAtTime(46, t + .3);
      const og = c.createGain(); og.gain.setValueAtTime(.45 * v, t); og.gain.exponentialRampToValueAtTime(.001, t + .38);
      o.connect(og).connect(c.destination); o.start(t); o.stop(t + .4);
      const r = c.createOscillator(); r.type = 'triangle'; r.frequency.value = 760 + Math.random() * 60;   // the steel rings a little
      const rg = c.createGain(); rg.gain.setValueAtTime(.05 * v, t); rg.gain.exponentialRampToValueAtTime(.0008, t + .7);
      r.connect(rg).connect(c.destination); r.start(t); r.stop(t + .72);
    },
    clack(){
      const c = this.ready(); if (!c) return; const t = c.currentTime;
      const n = c.createBufferSource(); n.buffer = this.noise(c);
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2300; bp.Q.value = 2.5;
      const g = c.createGain(); g.gain.setValueAtTime(.32, t); g.gain.exponentialRampToValueAtTime(.001, t + .07);
      n.connect(bp).connect(g).connect(c.destination); n.start(t); n.stop(t + .08);
      const o = c.createOscillator(); o.type = 'square'; o.frequency.setValueAtTime(1150, t); o.frequency.exponentialRampToValueAtTime(600, t + .05);
      const og = c.createGain(); og.gain.setValueAtTime(.05, t); og.gain.exponentialRampToValueAtTime(.001, t + .06);
      o.connect(og).connect(c.destination); o.start(t); o.stop(t + .07);
    }
  };

  /* ================= SOUND ================= */
  /* real gate recording (CC0, see /sounds/CREDITS.txt); it plays while the gate moves */
  const Sound = {
    el: null, on: false, idle: 0, ctx: null, song: null, songGain: null,
    init(){ if (this.el) return; this.el = new Audio('/sounds/gate-open.mp3'); this.el.preload = 'auto';
      this.song = new Audio('/sounds/mzs-song.mp3'); this.song.preload = 'none';
      this.song.addEventListener('ended', () => { Music.phase = 'off'; Music.blocked = true; }); },
    // web audio: the song runs through a gain node (iPhones ignore element.volume, so fades need this)
    graph(){
      if (this.ctx) return this.ctx;
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC || !this.song) return null;
      try {
        this.ctx = new AC();
        this.songGain = this.ctx.createGain(); this.songGain.gain.value = 0;
        this.ctx.createMediaElementSource(this.song).connect(this.songGain).connect(this.ctx.destination);
      } catch (e) { this.ctx = null; }
      return this.ctx;
    },
    update(speed, open, dir){
      const a = this.el; if (!a || !this.on) return;
      const moving = speed > .015 && open > .003 && open < .997;
      if (moving){
        this.idle = 0;
        if (a.paused && (speed > .05 || open < .1)){   // a tiny wobble at the stopper must not start the creak again
          const dur = a.duration || 5.7;
          a.currentTime = dir >= 0 ? Math.min(dur - .8, open * (dur - .8)) : Math.max(0, (1 - open) * (dur - .8));
          a.play().catch(() => {});
        }
        a.playbackRate = clamp(.75 + speed * .9, .75, 1.5);
        a.volume = clamp(.35 + speed * 1.4, 0, 1);
      } else if (!a.paused && ++this.idle > 8){
        a.volume = Math.max(0, a.volume - .12);
        if (a.volume <= .02) a.pause();
      }
    },
    unlocked: false, unlocking: false,
    async enable(){ this.init(); this.on = true; $('soundToggle').textContent = '🔊';
      const c = this.graph(); if (c && c.state !== 'running') c.resume().catch(() => {});   // must happen inside the tap itself
      if (!this.unlocked && !this.unlocking) {       // one silent play/pause per element "blesses" it for later (iPhone)
        this.unlocking = true;
        try {
          this.el.muted = true; this.song.muted = true;
          await Promise.all([this.el.play(), this.song.play()]);
          this.el.pause(); this.el.currentTime = 0;
          if (Music.phase === 'off') { this.song.pause(); this.song.currentTime = 0; }   // never stop the song if it already began meanwhile
          this.unlocked = true;
        } catch (e) { /* not a real gesture yet: the next tap tries again */ }
        this.el.muted = false; this.song.muted = false; this.unlocking = false;
      }
      Music.resume(); },
    disable(){ this.on = false; if (this.el) this.el.pause(); Music.pause(); $('soundToggle').textContent = '🔇'; }
  };

  /* ================= INTRO ================= */
  const intro = $('intro');
  const closeIntro = () => { intro.classList.add('hide'); $('soundToggle').hidden = false; };
  $('enterSound').onclick = () => { Sound.enable(); closeIntro(); };
  $('enterMute').onclick = () => { Sound.disable(); closeIntro(); };
  on(window, 'wheel', () => { if (!intro.classList.contains('hide')) closeIntro(); }, {passive:true, once:true});
  // phones: a tap anywhere on the welcome screen enters with sound (a tap is what lets a page play audio)
  intro.addEventListener('click', e => { if (!e.target.closest('button')) { Sound.enable(); closeIntro(); } });
  $('soundToggle').onclick = () => Sound.on ? Sound.disable() : Sound.enable();
  // sound is ON by default; the first click / tap / key press anywhere unlocks audio in the browser
  Sound.init(); Sound.on = true;
  // browsers only allow sound after a real tap/click (on phones: when the finger lifts), so keep trying on every one until it works
  const unlock = () => { if (!Sound.on || (Sound.ctx && Sound.ctx.state === 'running' && Sound.unlocked)) return; Sound.enable(); };
  ['pointerup', 'touchend', 'click', 'keydown'].forEach(ev => on(window, ev, unlock, { passive: true }));


  /* ================= SCROLL ANIMATION =================
     One continuous walk through a real 3D school (src/lib/school3d): the gate swings open, we step through the arch,
     along the veranda, through the portico and out onto the field. The scroll moves the visitor, nothing is a video. */
  const track = $('home'), canvas = $('world'), poster = $('poster3d'), whiteout = $('whiteout'), hint = $('hint'), vignette = $('vignette'),
        tcap = $('tcap'), tcapT = $('tcapT'), tcapN = $('tcapN'), tload = $('tload'), skipBtn = $('skip');
  let target = 0, current = 0, vel = 0, navShown = false, capIdx = -1, world = null, failed = false, loaded = 0;

  function progress(){ const r = track.getBoundingClientRect(); return clamp(-r.top / (track.offsetHeight - innerHeight)); }

  function setCaption(i){
    if (i === capIdx) return; capIdx = i;
    const t = STOPS[i][1];
    tcapN.textContent = bn(String(i + 1).padStart(2, '0')) + ' / ' + bn(String(STOPS.length).padStart(2, '0'));
    // keep only the line now on screen (fast scrolling back used to leave several lines stacked)
    const kids = [...tcapT.children], old = kids.pop(); kids.forEach(k => k.remove());
    const nu = document.createElement('span'); nu.textContent = t;
    if (old && !reduced){
      old.getAnimations().forEach(an => an.cancel());
      old.style.position = 'absolute'; old.style.left = '0'; old.style.top = '0';   // the old line slides out on top…
      old.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-110%)', opacity: 0 }], { duration: 280, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' }).onfinish = () => old.remove();
      tcapT.style.position = 'relative'; tcapT.append(nu);                         // …while the new one takes its place in the flow
      nu.animate([{ transform: 'translateY(110%)' }, { transform: 'none' }], { duration: 650, delay: 140, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
    } else { tcapT.replaceChildren(nu); }
  }

  /* everything drawn on top of the 3D view; returns how far the gate should be open (0…1) */
  function overlay(p){
    const open = ease(seg(p, failed ? .03 : .015, failed ? .40 : .165)), fade = failed ? seg(p, .70, .95) : seg(p, .945, .995);
    if (!failed && world){
      let i = 0; STOPS.forEach((st, k) => { if (p >= st[0]) i = k; }); setCaption(i);
      tcap.style.opacity = (seg(p, STOPS[0][0] - .02, STOPS[0][0]) * (1 - seg(p, .925, .955))).toFixed(3);
    } else tcap.style.opacity = 0;
    if (failed) poster.style.transform = `scale(${(1 + .35 * ease(p)).toFixed(4)})`;
    tload.style.opacity = !world && !failed && p > .012 && p < .94 ? 1 : 0;
    vignette.style.opacity = (1 - fade).toFixed(3);
    whiteout.style.opacity = fade.toFixed(3);
    hint.style.opacity = p < .02 ? 1 : 0;
    skipBtn.style.opacity = p > .9 ? 0 : 1; skipBtn.style.pointerEvents = p > .9 ? 'none' : '';
    // menu + content come in one by one after the walk
    const showNav = p > (failed ? .92 : .965) || track.getBoundingClientRect().bottom < innerHeight;
    setNav(showNav); navShown = showNav;
    return open;
  }
  skipBtn.onclick = () => { document.querySelector('main').scrollIntoView({ behavior: 'smooth' }); };

  function setNav(on){ if (!nav) return; nav.classList.toggle('hidden-top', !on); if (on) nav.classList.remove('wait'); }
  // arriving from another page (index.html#welcome): skip the intro overlay
  if (location.hash === '#welcome'){ intro.classList.add('hide'); }
  $('soundToggle').hidden = false;

  /* ---------- the 3D world loads while people look at a still picture of the very same view ---------- */
  function noWorld(){ failed = true; world = null; canvas.classList.remove('on'); track.classList.add('short'); }
  const conn = navigator.connection || {};
  if (reduced || conn.saveData) noWorld();
  else import('../lib/school3d/world.js').then(m => {
    if (dead) return; if (!m.webglOK()) return noWorld();
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!dead) noWorld(); }, { once: true });
    return m.createSchool(canvas, { onProgress: v => { loaded = v; tload.textContent = 'ভেতরে যাচ্ছি… ' + bn(Math.round(v * 100)) + '%'; } })
      .then(w => { if (dead) { w.dispose(); return; } world = w; w.resize(); canvas.classList.add('on'); });
  }).catch(e => { console.warn('3D view unavailable', e); if (!dead) noWorld(); });
  let vw = innerWidth, vh = canvas.clientHeight;
  on(window, 'resize', () => { if (world && (innerWidth !== vw || canvas.clientHeight !== vh)) { vw = innerWidth; vh = canvas.clientHeight; world.resize(); } });
  const ptr = { x: 0, y: 0, sx: 0, sy: 0 };                              // looking around a little with the mouse
  on(window, 'pointermove', e => { if (e.pointerType === 'mouse') { ptr.x = e.clientX / innerWidth - .5; ptr.y = e.clientY / innerHeight - .5; } }, { passive: true });

  /* ---------- the leaves are heavy: they follow the scroll through a spring, overshoot a little and bang into their stoppers ---------- */
  const MAXA = 96, STOP = 98;
  const LS = { a: 0, v: 0, k: 26 }, RS = { a: 0, v: 0, k: 21 };       // the right leaf is a little heavier
  let kick = 0, lastT = performance.now(), rest = true, lastClack = 0;
  function step(s, T, dt){
    const c = 2 * Math.sqrt(s.k) * .78;
    s.v += ((T - s.a) * s.k - s.v * c) * dt; s.a += s.v * dt;
    let hit = 0;
    if (s.a > STOP){ hit = Math.abs(s.v); s.a = STOP; s.v = -s.v * .3; }
    else if (s.a < 0){ hit = Math.abs(s.v) * .4; s.a = 0; s.v = -s.v * .15; }
    return hit;
  }

  function frame(){
    if (dead) return;
    requestAnimationFrame(frame);
    const now = performance.now(), real = (now - lastT) / 1000, dt = Math.min(1 / 20, real); lastT = now;
    // the walk follows the scroll like a person with weight: speeds up and slows down softly, never jumps
    target = progress();
    const W = 7.5, n = Math.max(1, Math.ceil(dt / .008)), h = dt / n;
    for (let i = 0; i < n; i++) { vel += ((target - current) * W * W - 2 * W * vel) * h; current += vel * h; }
    if (Math.abs(target - current) < 1e-5 && Math.abs(vel) < 1e-5) { current = target; vel = 0; }
    current = clamp(current);

    const T = overlay(current) * MAXA;
    const hit = Math.max(step(LS, T, dt), step(RS, T, dt));
    kick *= Math.exp(-dt * 7);
    if (hit > 12) { Sfx.thunk(hit / 80); kick = Math.min(3.5, kick + hit / 22); }
    // the latch lets go when a closed gate starts to move
    if (rest && (LS.a > 1.2 || RS.a > 1.2) && now - lastClack > 1500) { Sfx.clack(); lastClack = now; }
    rest = LS.a < .4 && RS.a < .4;

    if (world && current < .998 && !document.hidden && track.getBoundingClientRect().bottom > 0) {
      const f = 1 - Math.exp(-dt * 4); ptr.sx += (ptr.x - ptr.sx) * f; ptr.sy += (ptr.y - ptr.sy) * f;
      world.gate(LS.a, RS.a, dt);
      world.render(current, Math.min(real, .25), { yaw: ptr.sx * .10, pitch: -ptr.sy * .05, kick, now });
    }

    const avgA = (LS.a + RS.a) / 2, avgV = (LS.v + RS.v) / 2;
    Sound.update(Math.abs(avgV) / MAXA, avgA / MAXA, avgV);
    // the song plays while we stand inside the open gate (also when scrolling back up from the site) and dies away on entering the site
    Music.want(avgA > 85 && !navShown && !document.hidden);
  }

  if (reduced){ overlay(1); whiteout.style.opacity = 0; setNav(true); }
  else requestAnimationFrame(frame);

  return () => { dead = true; offs.forEach(f => f()); Sound.on = false; if (Sound.el) Sound.el.pause(); clearTimeout(Music.tm); if (Sound.song) Sound.song.pause(); if (Sound.ctx) Sound.ctx.close().catch(() => {}); if (world) world.dispose(); };
  }, []);
}

const EXPLORE = [['/alumni', 'অ্যালামনাই', 'পরিষদের পরিচিতি, উদ্দেশ্য ও কমিটি', '50% 25%'], ['/gallery', 'স্মৃতির সুড়ঙ্গ', '৩D গ্যালারিতে ব্যাচ ধরে সময়ের পেছনে হাঁটুন', '45% 62%'],
  ['/directory', 'ডিরেক্টরি', 'নাম, ব্যাচ বা পেশা দিয়ে বন্ধু খুঁজুন', '15% 50%'], ['/events', 'ইভেন্ট', 'পুনর্মিলনী ও আসন্ন অনুষ্ঠান', '80% 55%'],
  ['/notice', 'নোটিশ', 'সর্বশেষ ঘোষণা ও বিজ্ঞপ্তি', '60% 80%'], ['/register', 'নিবন্ধন', 'পরিবারের অংশ হোন', '90% 20%']];
const money = n => '৳ ' + bn(Number(n || 0).toLocaleString('en-IN'));

function Ribbons() {
  const r1 = useRef(), r2 = useRef();
  const rib = (start, dir) => { const out = []; for (let k = 0; k < 2; k++) for (let y = start; dir > 0 ? y <= THIS_YEAR : y >= FIRST_YEAR; y += dir * 3) out.push(<Fragment key={k + '-' + y}><span className={y % 9 === 0 ? 'fill' : ''}>{bn(y)}</span><span className="dot">•</span></Fragment>); return out; };
  useEffect(() => {
    let x = 0, ly = scrollY, v = 0, raf;
    (function loop() {
      const dy = scrollY - ly; ly = scrollY; v += (dy - v) * .1; x += .4 + Math.abs(v) * .35;
      const a = r1.current, b = r2.current; if (!a) return;
      const w1 = a.scrollWidth / 2, w2 = b.scrollWidth / 2;
      a.style.transform = `translateX(${-(x % w1)}px)`; b.style.transform = `translateX(${-w2 + (x % w2)}px)`; raf = requestAnimationFrame(loop);
    })();
    return () => cancelAnimationFrame(raf);
  }, []);
  return <div className="ribbons" aria-hidden="true"><div className="ribbon" ref={r1}>{rib(FIRST_YEAR, 1)}</div><div className="ribbon" ref={r2}>{rib(THIS_YEAR, -1)}</div></div>;
}

function Explore() {
  const peek = useRef();
  useEffect(() => {
    let px = 0, py = 0, tx = 0, ty = 0, raf;
    const mv = e => { tx = e.clientX + 170; ty = e.clientY; };
    addEventListener('pointermove', mv, { passive: true });
    (function follow() { px += (tx - px) * .15; py += (ty - py) * .15; if (peek.current) { peek.current.style.left = px + 'px'; peek.current.style.top = py + 'px'; } raf = requestAnimationFrame(follow); })();
    return () => { removeEventListener('pointermove', mv); cancelAnimationFrame(raf); };
  }, []);
  return <>
    <ul className="explore">{EXPLORE.map(([to, h, p, pos]) => (
      <li key={to}><TLink to={to} onPointerEnter={() => { peek.current.style.backgroundPosition = pos; peek.current.classList.add('on'); }} onPointerLeave={() => peek.current.classList.remove('on')}>
        <span className="txt"><h3>{h}</h3><p>{p}</p></span><span className="arrow">→</span></TLink></li>))}</ul>
    <div className="peek" ref={peek} aria-hidden="true"></div>
  </>;
}

function Teaser({ ev }) {
  const [now, setNow] = useState(Date.now()), title = useRef();
  // the event name stays on one line: it shrinks (down to a minimum) until it fits the card
  useEffect(() => {
    const h = title.current; if (!h) return;
    const fit = () => { let size = 30; h.style.whiteSpace = 'nowrap'; h.style.fontSize = size + 'px'; while (h.scrollWidth > h.clientWidth && size > 17) { size -= 1; h.style.fontSize = size + 'px'; } if (h.scrollWidth > h.clientWidth) h.style.whiteSpace = 'normal'; };   // very long names: wrap instead of cutting
    fit(); document.fonts && document.fonts.ready.then(fit); addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  }, [ev && ev.title]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const s = ev ? Math.max(0, Math.floor((new Date(ev.date) - now) / 1000)) : 0;
  const v = [['দিন', Math.floor(s / 86400)], ['ঘণ্টা', Math.floor(s % 86400 / 3600)], ['মিনিট', Math.floor(s % 3600 / 60)], ['সেকেন্ড', s % 60]];
  return (
    <Reveal variant="zoom" className="teaser" style={ev && ev.photo ? { background: `linear-gradient(180deg, rgba(17,8,7,.45) 0%, rgba(17,8,7,.9) 70%), url("${ev.photo}") center/cover` } : undefined}>
      <div className="nxt"><i></i>পরবর্তী ইভেন্ট</div>
      {ev ? <>
        <h3 className="evt" ref={title} title={ev.title}>{ev.title}</h3>
        {ev.place && <p className="evp"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z" /><circle cx="12" cy="10" r="2.5" /></svg>{ev.place}</p>}
        <div className="cdrow">{v.map(([l, n]) => <div key={l}><b>{bn(String(n).padStart(2, '0'))}</b><small>{l}</small></div>)}</div></>
        : <><h3>শীঘ্রই জানানো হবে</h3><p style={{ color: 'var(--on-night-muted)' }}>নতুন ইভেন্টের তারিখ ঠিক হলে এখানে দেখা যাবে।</p></>}
      <TLink className="btn light" to="/events">সব ইভেন্ট →</TLink>
    </Reveal>
  );
}

export default function Home() {
  useHero();
  const { items: notices } = useContent('notice'), { items: events } = useContent('event'), { settings } = useSettings();
  const [members, setMembers] = useState(0);
  useEffect(() => { publicProfiles().then(l => setMembers(l.length)).catch(() => {}); }, []);
  const latest = useMemo(() => [...notices].sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).slice(0, 3), [notices]);
  const upcoming = useMemo(() => events.filter(e => new Date(e.date).getTime() >= Date.now()).sort((a, b) => new Date(a.date) - new Date(b.date)), [events]);
  const fund = settings.fund || {}, goal = Number(fund.goal) || 0, raised = Number(fund.raised) || 0;

  // mosaic tiles wipe in one after another, photos drift with the scroll; fund bar fills when seen
  const mosaic = useRef(), [gw, setGw] = useState(0);
  useEffect(() => {
    const tiles = [...mosaic.current.querySelectorAll('.tile')];
    const o = new IntersectionObserver((es, ob) => es.forEach(e => { if (!e.isIntersecting) return; ob.disconnect(); tiles.forEach((t, i) => { t.style.transitionDelay = (i * .12) + 's'; t.classList.add('in'); }); }), { threshold: .15 });
    o.observe(mosaic.current);
    const give = document.getElementById('give'), gimg = give.querySelector('img');
    const f = () => {
      tiles.forEach(t => { const r = t.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return; t.firstElementChild.style.translate = `0 ${((r.top + r.height / 2 - innerHeight / 2) * -.06).toFixed(1)}px`; });
      const r = give.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) gimg.style.transform = `translateY(${((r.top + r.height / 2 - innerHeight / 2) * -.12).toFixed(1)}px)`;
    };
    addEventListener('scroll', f, { passive: true });
    const o2 = new IntersectionObserver((es, ob) => es.forEach(e => { if (e.isIntersecting) { setGw(100); ob.disconnect(); } }), { threshold: .4 });
    o2.observe(give);
    return () => { o.disconnect(); o2.disconnect(); removeEventListener('scroll', f); };
  }, []);

  return (
    <Page name="home" title="" noTuck>
      <div className="intro" id="intro">
        <div className="intro-card">
          <h1>ময়মনসিংহ জিলা স্কুল</h1>
          <p>স্থাপিত ১৮৫৩ · ঐতিহ্যের দরজায় স্বাগতম</p>
          <button className="btn" id="enterSound">🔊 প্রবেশ করুন</button>
          <button className="link-btn" id="enterMute">সাউন্ড ছাড়া দেখুন</button>
        </div>
      </div>
      <button className="sound-toggle" id="soundToggle" aria-label="সাউন্ড চালু/বন্ধ" hidden>🔊</button>

      <div className="gate-track" id="home">
        <div className="gate-sticky">
          <picture><source media="(max-aspect-ratio: 1/1)" srcSet="/school3d/poster-m.webp" /><img className="poster3d" id="poster3d" src="/school3d/poster.webp" alt="ময়মনসিংহ জিলা স্কুলের প্রধান ফটক" fetchPriority="high" /></picture>
          <canvas className="world" id="world" aria-hidden="true"></canvas>
          <div className="vignette" id="vignette"></div>
          <div className="tcap" id="tcap"><small>ক্যাম্পাস ভ্রমণ</small><span className="tt" id="tcapT"><span>প্রবেশপথ</span></span><span className="tn" id="tcapN">০১ / ০৫</span></div>
          <div className="tload" id="tload">ভেতরে যাচ্ছি…</div>
          <div className="whiteout" id="whiteout"></div>
          <button className="skip" id="skip">সরাসরি প্রবেশ করুন ↓</button>
          <div className="hint" id="hint"><div className="mouse"></div>স্ক্রল করুন — গেট খুলবে</div>
        </div>
      </div>

      <main>
        <section className="wrap welcome sec" id="welcome">
          <Reveal className="eyebrow">প্রাক্তন শিক্ষার্থী পরিষদ</Reveal>
          <h2 className="split-wrap"><Split as="span">আবার ফিরে এসো</Split> <span className="accent"><Split as="span">তোমার স্কুলে</Split></span></h2>
          <Reveal as="p" className="lead">ময়মনসিংহ জিলা স্কুলের প্রাক্তন শিক্ষার্থীদের মিলনমেলা। পুরনো বন্ধুদের খুঁজে নাও, ব্যাচের স্মৃতি দেখো, আর পুনর্মিলনীতে যোগ দাও।</Reveal>
          <Reveal className="cta-row">
            <span className="magnet"><Magnet as={TLink} className="btn" to="/register" pad={60} strength={4}>নিবন্ধন করুন</Magnet></span>
            <span className="magnet"><Magnet as={TLink} className="btn ghost" to="/gallery" pad={60} strength={4}>স্মৃতির সুড়ঙ্গে চলুন</Magnet></span>
          </Reveal>
          <div className="stats">
            <Reveal className="stat"><b><CountUp to={1853} /></b><span>প্রতিষ্ঠাকাল</span></Reveal>
            <Reveal className="stat"><b><CountUp to={THIS_YEAR - 1853} /></b><span>বছরের ঐতিহ্য</span></Reveal>
            <Reveal className="stat"><b><CountUp to={THIS_YEAR - FIRST_YEAR + 1} /></b><span>ব্যাচ গ্যালারিতে</span></Reveal>
            <Reveal className="stat"><b>আপনি?</b><span>পরবর্তী সদস্য</span></Reveal>
          </div>
        </section>

        <Ribbons />

        <section className="wrap sec">
          <Reveal className="eyebrow">ঘুরে দেখুন</Reveal><Split className="title">কোথায় যেতে চান?</Split>
          <Explore />
        </section>

        <section className="wrap sec" style={{ paddingTop: 'clamp(48px,7vw,96px)' }}>
          <div className="duo">
            <div>
              <Reveal className="eyebrow">নোটিশ</Reveal><Split className="title">সর্বশেষ ঘোষণা</Split>
              <div>{latest.length ? latest.map(n => { const d = dateParts(n.date); return (
                <Reveal key={n.id} as={TLink} className="nitem" to={`/notice#${n.id}`}><time>{d.d}<small>{d.m}</small></time><div><h4>{n.title}</h4><p>{n.cat}</p></div></Reveal>); })
                : <p style={{ color: 'var(--muted)' }}>এখনো কোনো নোটিশ দেওয়া হয়নি।</p>}</div>
              <Reveal as="p" style={{ marginTop: 20 }}><TLink className="btn ghost" to="/notice">সব নোটিশ দেখুন →</TLink></Reveal>
            </div>
            <div><div className="eyebrow" aria-hidden="true" style={{ visibility: 'hidden' }}>·</div><Teaser ev={upcoming[0]} /></div>
          </div>
        </section>

        <section className="campus" id="campus">
          <div className="wrap">
            <Reveal className="eyebrow">আজকের প্রাঙ্গণ</Reveal><Split className="title">চেনা পথ, চেনা দালান</Split>
            <Reveal as="p" className="lead">যে প্রাঙ্গণে আমাদের শৈশব কেটেছে, আজও সে একই রকম আছে। লাল ইটের খিলান, বারান্দার পাশে ফুলের টব, আর মাঠে নতুন প্রজন্মের ফুটবল।</Reveal>
            <div className="mosaic" ref={mosaic}>
              <figure className="tile t1"><img src="/art/campus-1.webp" alt="ময়মনসিংহ জিলা স্কুলের মূল ভবন" loading="lazy" /><figcaption>মূল ভবন<small>খিলান দেওয়া লাল ইটের দালান</small></figcaption></figure>
              <figure className="tile t2"><img src="/art/campus-2.webp" alt="খিলানের ভেতর দিয়ে স্কুলের পথ" loading="lazy" style={{ objectPosition: '45% 50%' }} /><figcaption>খিলানের পথ<small>বারান্দা থেকে মাঠের দিকে</small></figcaption></figure>
              <figure className="tile t3"><img src="/art/campus-3.webp" alt="ক্লাস ভবনের বারান্দা" loading="lazy" /><figcaption>ক্লাসের বারান্দা</figcaption></figure>
              <figure className="tile t4"><img src="/art/campus-5.webp" alt="মাঠে শিক্ষার্থীদের ফুটবল খেলা" loading="lazy" style={{ objectPosition: '60% 50%' }} /><figcaption>খেলার মাঠ</figcaption></figure>
              <figure className="tile t5"><img src="/art/campus-4.webp" alt="মাঠ থেকে মূল ভবন" loading="lazy" /><figcaption>মাঠ থেকে দেখা</figcaption></figure>
            </div>
            <div className="cstats">
              <Reveal className="cstat"><b><CountUp to={THIS_YEAR - 1853} /></b><span>বছরের পথচলা</span></Reveal>
              <Reveal className="cstat"><b><CountUp to={THIS_YEAR - FIRST_YEAR + 1} /></b><span>ব্যাচ গ্যালারিতে</span></Reveal>
              <Reveal className="cstat"><b><CountUp to={members} key={members} /></b><span>প্রকাশিত প্রোফাইল</span></Reveal>
              <Reveal className="cstat"><b><CountUp to={upcoming.length} key={upcoming.length} /></b><span>আসন্ন ইভেন্ট</span></Reveal>
            </div>
            <p className="credit">ছবি: Himel Photography</p>
          </div>
        </section>

        <section className="wrap sec">
          <Reveal variant="zoom" className="give" id="give">
            <img src="/art/campus-5.webp" alt="" loading="lazy" style={{ objectPosition: '70% 50%' }} />
            <div className="in">
              <div className="eyebrow">মেধাবৃত্তি তহবিল</div>
              <h2>মাঠের এই ছেলেগুলোর পাশে দাঁড়ান</h2>
              <p>একদিন আমরাও এই মাঠে খেলেছি। আজ প্রাক্তনদের অবদানে আর্থিক প্রয়োজনে থাকা মেধাবী শিক্ষার্থীরা পড়াশোনা চালিয়ে যেতে পারে।</p>
              {goal > 0 && <><div className="bar"><i style={{ width: gw ? (Math.min(100, raised / goal * 100)) + '%' : 0 }}></i></div>
                <div className="nums">{money(raised)} সংগৃহীত · লক্ষ্য {money(goal)}</div></>}
              <div className="row"><TLink className="btn light" to="/scholarship">অবদান রাখুন →</TLink><TLink className="btn ghost" style={{ color: '#fff', boxShadow: 'inset 0 0 0 2px rgba(255,255,255,.7)' }} to="/scholarship">বিস্তারিত দেখুন</TLink></div>
            </div>
          </Reveal>
        </section>
      </main>
    </Page>
  );
}
