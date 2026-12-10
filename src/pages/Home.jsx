import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import './Home.css';
import Page from '../components/Page.jsx';
import { Reveal, Split, CountUp, Magnet } from '../components/Fx.jsx';
import { TLink } from '../components/Transition.jsx';
import { useContent, useSettings } from '../lib/content.js';
import { publicProfiles } from '../lib/api.js';
import { bn, clamp, seg, ease, dateParts, reduced as isReduced } from '../lib/util.js';
import { THIS_YEAR, FIRST_YEAR } from '../data/constants.js';
import { createParallax } from '../lib/depthParallax.js';

/* ---- the gate-opening hero: scroll-driven layers, sound and the campus tour video ---- */
function useHero() {
  useEffect(() => {
  let dead = false; const offs = [];
  const on = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); offs.push(() => t.removeEventListener(ev, fn, o)); };

  const $ = id => document.getElementById(id);
  const nav = document.getElementById('nav');
  const track = $('home'), far = $('far'), near = $('near'), leafL = $('leafL'), leafR = $('leafR'),
        whiteout = $('whiteout'), hint = $('hint'), glow = $('glow'),
        vignette = $('vignette'), gapl = $('gapl'), gfx = $('gfx'), g2 = gfx.getContext('2d');
  const reduced = isReduced(), fine = matchMedia('(pointer:fine)').matches;
  const ptsOf = el => ({ hb: el.querySelector('.pt.hb'), fb: el.querySelector('.pt.fb'), sh: el.querySelector('.lsh') });
  const PL = ptsOf(leafL), PR = ptsOf(leafR);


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
        if (a.paused){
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


  /* ================= SCROLL ANIMATION ================= */
  let target = 0, current = 0, lastOpen = 0, clicked = false, slammed = false;

  function progress(){
    const r = track.getBoundingClientRect();
    const total = track.offsetHeight - innerHeight;
    return clamp(-r.top / total);
  }

  // move a layer so that rect R (fractions of the photo) ends up covering the screen
  function frame_to(el, R, t, mult = 1, extra = 1, bob = 0){
    const W = el.offsetWidth, H = el.offsetHeight;
    const need = Math.max(innerWidth / (W*R[2]), innerHeight / (H*R[3])) * 1.03;
    const s = (1 + t * (need*mult - 1)) * extra;
    const ox = (R[0] + R[2]/2 - .5) * W, oy = (R[1] + R[3]/2 - .5) * H;
    el.style.transform = `translate(-50%, calc(-50% + ${bob.toFixed(2)}px)) scale(${s.toFixed(4)}) translate(${(-ox*t).toFixed(1)}px, ${(-oy*t).toFixed(1)}px)`;
  }
  const OPENING = [.3654, .4412, .2713, .4176];   // inside of the arch, below the curve

  // move a layer toward the arch opening; S = how much closer it gets (near things grow more)
  function push(el, t, S, bob = 0, bx = 0){
    const W = el.offsetWidth, H = el.offsetHeight, R = OPENING;
    const s = 1 + t * (S - 1);
    const ox = (R[0] + R[2]/2 - .5) * W, oy = (R[1] + R[3]/2 - .5) * H;
    const lc = el.offsetTop - el.parentElement.clientHeight / 2;
    el.style.transform = `translate(calc(-50% + ${bx.toFixed(2)}px), calc(-50% + ${bob.toFixed(2)}px)) scale(${s.toFixed(4)}) translate(${(-ox*t).toFixed(1)}px, ${(-(oy + lc / S)*t).toFixed(1)}px)`;
  }

  /* ---------- campus tour video ---------- */
  const tourbg = $('tourbg'), bgx = tourbg.getContext('2d'); let bgT = -1;
  const tour = $('tour'), tcap = $('tcap'), tcapT = $('tcapT'), tcapN = $('tcapN'), tload = $('tload');
  const STOPS = [[1.15, 'প্রবেশপথ'], [4.5, 'খিলানের বারান্দা'], [9.5, 'খেলার মাঠ'], [14.5, 'একাডেমিক ভবন'], [19.6, 'মূল ভবন']];
  const saveData = navigator.connection && navigator.connection.saveData;
  let tourOn = !saveData && !reduced, tourReady = false, capIdx = -1;
  if (!tourOn) track.classList.add('short');
  function loadTour(){
    if (!tourOn || tour.src) return;
    tour.src = innerWidth <= 760 ? '/video/tour-m.mp4' : '/video/tour.mp4';
    tour.preload = 'auto'; tour.load();
    tour.addEventListener('loadeddata', () => { tourReady = true; tour.currentTime = .65; }, { once: true });
    tour.addEventListener('error', () => { tourOn = false; track.classList.add('short'); }, { once: true });
  }
  // load the video quietly while people look at the gate
  const tl = setTimeout(loadTour, 900); offs.push(() => clearTimeout(tl));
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


  function render(p){
    // ---- timeline (p = 0…1 over the hero) ----
    // gate part (first 42% of the scroll, or all of it without the video):
    //   gate swings open → walk up to the arch → everything goes soft → brick-coloured light
    // tour part: the campus walk-through video plays with the scroll, captions float in, then fade into the page
    const G = tourOn ? .42 : 1;
    const q = clamp(p / G);
    const open = ease(seg(q, .03, .40));

    const t = ease(seg(q, .20, .78));
    const portrait = innerWidth <= innerHeight;
    const bob = Math.sin(q * 80) * 3 * seg(q, .25, .85);
    push(near, t, portrait ? 1.9 : 2.1, bob * 1.4 + cam.y, cam.x);
    // once we are through the gate everything slowly goes out of focus
    const blur = Math.pow(seg(q, .66, .95), 1.6);   // only once we are really inside the arch
    const mb = cam.mb;                              // a touch of motion blur while the camera moves fast
    near.style.filter = (t > .01 || mb > .05) ? `brightness(${(1 - .5 * t).toFixed(3)}) saturate(${(1 - .25 * t).toFixed(3)}) blur(${(blur * 18 + mb).toFixed(2)}px)` : '';
    push(far, t, portrait ? 1.9 : 2.1, bob * 1.4 + cam.y, cam.x);   // same move as the arch, so nothing behind the arch edge is ever uncovered
    drawDepth(t);                                   // …while inside the photo, near things outgrow far ones
    // the eyes adjust: stepping out of the shade of the arch, the courtyard is briefly brighter
    const adapt = Math.sin(Math.PI * seg(q, .55, .92)) * .16;
    far.style.filter = (blur > .005 || adapt > .005 || mb > .05) ? `brightness(${(1 + adapt).toFixed(3)}) blur(${(blur * 12 + mb * .6).toFixed(2)}px)` : '';
    let g = seg(q, .72, .96);
    let fade;

    if (tourOn){
      // the video comes out of the light
      const vin = tourReady ? seg(p, .37, .43) : 0;
      g = g * (1 - .92 * vin);
      tour.style.opacity = vin.toFixed(3);
      // tall phone screens: the whole (wide) video is shown, with a soft moving blur of itself filling above and below
      const tall = innerWidth < innerHeight;
      tourbg.style.opacity = tall ? vin.toFixed(3) : 0;
      if (tall && tourReady && vin > 0 && tour.currentTime !== bgT) { try { bgx.drawImage(tour, 0, 0, 48, 27); bgT = tour.currentTime; } catch (e) { /* not decodable yet */ } }
      tour.style.filter = vin < 1 ? `brightness(${(1 + .7 * (1 - vin)).toFixed(3)}) blur(${(10 * (1 - vin)).toFixed(1)}px)` : '';
      if (tourReady && tour.duration){
        // the video opens just inside the 3D school gate (0.65 s), looking down the walkway,
        // "প্রবেশপথ" appears half a second later, then the rest of the walk follows the scroll
        const T0 = .65, T1 = 1.35, end = tour.duration - .06;
        const want = p < .52 ? T0 + (T1 - T0) * seg(p, .43, .52) : T1 + (end - T1) * seg(p, .52, .93);
        if (!tour.seeking && Math.abs(tour.currentTime - want) > .03) tour.currentTime = want;
        let i = 0; STOPS.forEach((st, k) => { if (want >= st[0]) i = k; }); setCaption(i);
        tcap.style.opacity = (clamp((want - STOPS[0][0]) / .25) * (1 - seg(p, .9, .94))).toFixed(3);
      } else tcap.style.opacity = 0;
      tload.style.opacity = (!tourReady && p > .38 && p < .93) ? 1 : 0;
      if (p > .3) loadTour();
      fade = seg(p, .93, .985);
    } else {
      fade = seg(q, .82, .95);
    }
    glow.style.opacity = g.toFixed(3);
    glow.style.transform = `translate(-50%,-50%) scale(${(.4 + 1.4 * seg(q, .55, .88)).toFixed(3)})`;

    vignette.style.opacity = (1 - fade).toFixed(3);
    whiteout.style.opacity = fade.toFixed(3);
    hint.style.opacity = p < .03 ? 1 : 0;
    skipBtn.style.opacity = p > .9 ? 0 : 1; skipBtn.style.pointerEvents = p > .9 ? 'none' : '';

    // menu + content come in one by one after the walk-through
    const showNav = (tourOn ? p > .96 : p > .92) || track.getBoundingClientRect().bottom < innerHeight;
    setNav(showNav); navShown = showNav;

    return open;
  }
  const skipBtn = $('skip');
  skipBtn.addEventListener('click', () => { document.querySelector('main').scrollIntoView({ behavior: 'smooth' }); });


  function setNav(on){ if (!nav) return; nav.classList.toggle('hidden-top', !on); if (on) nav.classList.remove('wait'); }
  // arriving from another page (index.html#welcome): skip the intro overlay
  if (location.hash === '#welcome'){ intro.classList.add('hide'); }
  $('soundToggle').hidden = false;

  /* ---------- depth: the courtyard seen through the arch moves like a real 3D place ---------- */
  let px = null;
  const farImg = far.querySelector('img.plate'), farGL = $('farGL');
  const ptr = { x: 0, y: 0, sx: 0, sy: 0 };
  on(window, 'pointermove', e => { if (e.pointerType === 'mouse') { ptr.x = e.clientX / innerWidth - .5; ptr.y = e.clientY / innerHeight - .5; } }, { passive: true });
  if (!reduced) createParallax(farGL, '/art/far-full.jpg', '/art/far-depth.png', [.501, .65]).then(o => {
    if (dead || !o) return;
    px = o; farGL.hidden = false; farImg.style.visibility = 'hidden';
  }).catch(() => {});
  function drawDepth(t){
    if (!px) return;
    if (px.lost) { px = null; farGL.hidden = true; farImg.style.visibility = ''; return; }
    ptr.sx += (ptr.x - ptr.sx) * .06; ptr.sy += (ptr.y - ptr.sy) * .06;
    const look = 1 - .6 * t;                        // looking around matters most while we stand at the gate
    px.draw(.5 * t, ptr.sx * .022 * look + cam.x * .0007, ptr.sy * .014 * look + cam.y * .0007);
  }

  /* ---------- the leaves are heavy: they follow the scroll through a spring, overshoot a little and bang into their stoppers ---------- */
  const MAXA = 108, STOP = 111;
  const LS = { a: 0, v: 0, k: 70 }, RS = { a: 0, v: 0, k: 58 };       // the right leaf is a little heavier
  const cam = { x: 0, y: 0, mb: 0, kick: 0 };
  let navShown = false, lastT = performance.now(), lastCur = 0, rest = true, lastClack = 0;
  function step(s, T, dt){
    const c = 2 * Math.sqrt(s.k) * .6;                                // slightly under-damped
    s.v += ((T - s.a) * s.k - s.v * c) * dt; s.a += s.v * dt;
    let hit = 0;
    if (s.a > STOP){ hit = Math.abs(s.v); s.a = STOP; s.v = -s.v * .3; }
    else if (s.a < 0){ hit = Math.abs(s.v) * .4; s.a = 0; s.v = -s.v * .15; }
    return hit;
  }
  // light and shade on a leaf: the face turns away from the light, a sheen slides across the bars
  function shade(P, a){
    const o = clamp(a / MAXA);
    P.sh.style.setProperty('--dk', (.5 * Math.sin(o * Math.PI / 2)).toFixed(3));
    P.sh.style.setProperty('--sh', (.38 * Math.sin(Math.PI * seg(o, .1, .6))).toFixed(3));
    P.sh.style.setProperty('--sp', (110 - 130 * seg(o, .1, .6)).toFixed(1) + '%');
  }
  function drawGate(aL, aR){
    leafL.style.transform = `rotateY(${(-aL).toFixed(2)}deg)`;
    leafR.style.transform = `rotateY(${aR.toFixed(2)}deg)`;
    shade(PL, aL); shade(PR, aR);
    const o = clamp((aL + aR) / 2 / MAXA), ang = Math.min(90, (aL + aR) / 2) * Math.PI / 180;
    gapl.style.width = (27 * (1 - Math.cos(ang))).toFixed(2) + '%';                  // the gap between the leaves
    gapl.style.opacity = (.85 * seg(o, 0, .03) * (1 - seg(o, .12, .4))).toFixed(3);   // daylight pours through the first crack
  }
  // dust kicked up at the foot of the moving leaves, and the leaves' shadows on the ground
  const dust = [];
  function sizeGfx(){ const d = Math.min(2, devicePixelRatio || 1); gfx.width = innerWidth * d; gfx.height = innerHeight * d; g2.setTransform(d, 0, 0, d, 0, 0); }
  sizeGfx(); on(window, 'resize', sizeGfx);
  const ptc = el => { const r = el.getBoundingClientRect(); return [r.left, r.top]; };
  function drawGfx(dt, visible){
    g2.clearRect(0, 0, innerWidth, innerHeight);
    if (!visible) { dust.length = 0; return; }
    [[LS, PL], [RS, PR]].forEach(([S, P]) => {
      const o = clamp(S.a / MAXA); if (o < .02) return;
      const h = ptc(P.hb), f = ptc(P.fb), len = Math.hypot(f[0] - h[0], f[1] - h[1]);
      // ground shadow: a soft band from the hinge to the free edge, thrown a little toward the viewer
      const dx = -len * .18, dy = len * .16, alpha = .32 * seg(o, .02, .3);
      g2.save(); g2.globalCompositeOperation = 'multiply';
      for (let i = 3; i >= 1; i--) {                 // three passes = soft edge without canvas filters
        const k = i / 3;
        g2.fillStyle = `rgba(40,24,16,${(alpha / 3).toFixed(3)})`;
        g2.beginPath(); g2.moveTo(h[0], h[1]); g2.lineTo(f[0], f[1]); g2.lineTo(f[0] + dx * k, f[1] + dy * k); g2.lineTo(h[0] + dx * k * .6, h[1] + dy * k * .6); g2.closePath(); g2.fill();
      }
      g2.restore();
      // dust where the free edge scrapes the ground
      const sp = Math.abs(S.v);
      if (sp > 25 && o < .95 && dust.length < (fine ? 90 : 40)) {
        const n = Math.min(5, sp / 30);
        for (let i = 0; i < n; i++) dust.push({ x: f[0] + (Math.random() - .5) * 14, y: f[1] - Math.random() * 6, vx: (Math.random() - .5) * 26 + (S === LS ? -8 : 8), vy: -10 - Math.random() * 26, r: 1.4 + Math.random() * 2.6, life: 0, max: 1.4 + Math.random() * 1.6 });
      }
    });
    for (let i = dust.length - 1; i >= 0; i--) {
      const d = dust[i]; d.life += dt; if (d.life > d.max) { dust.splice(i, 1); continue; }
      d.vx *= .985; d.vy = d.vy * .985 - 4 * dt; d.x += d.vx * dt; d.y += d.vy * dt;
      const k = d.life / d.max, a = .5 * Math.sin(Math.PI * k);
      g2.fillStyle = `rgba(176,152,126,${a.toFixed(3)})`; g2.beginPath(); g2.arc(d.x, d.y, d.r * (1 + k), 0, 6.283); g2.fill();
    }
  }

  function frame(){
    if (dead) return;
    const now = performance.now(), dt = Math.min(1 / 30, (now - lastT) / 1000); lastT = now;
    target = progress();
    current += (target - current) * 0.12;           // smooth inertia
    if (Math.abs(target-current) < .0002) current = target;

    // camera: impact kick after a bang + a faint hand-held drift while walking + motion blur when fast
    const camSpeed = Math.abs(current - lastCur) / dt; lastCur = current;
    cam.kick *= Math.exp(-dt * 7);
    const walk = Math.min(1, camSpeed * 4);
    cam.x = cam.kick * Math.sin(now * .053) + walk * .7 * Math.sin(now * .0021);
    cam.y = cam.kick * Math.cos(now * .047) + walk * .5 * Math.sin(now * .0017 + 1);
    cam.mb = fine ? Math.min(1.6, Math.max(0, camSpeed - .05) * 6) : 0;

    const open = render(current);
    const T = open * MAXA;
    const hit = Math.max(step(LS, T, dt), step(RS, T, dt));
    if (hit > 25) { Sfx.thunk(hit / 160); cam.kick = Math.min(6, cam.kick + hit / 30); }
    // the latch lets go when a closed gate starts to move
    if (rest && (LS.a > 1.2 || RS.a > 1.2) && now - lastClack > 1500) { Sfx.clack(); lastClack = now; }
    rest = LS.a < .4 && RS.a < .4;
    drawGate(LS.a, RS.a);
    drawGfx(dt, current < .5);

    const avgA = (LS.a + RS.a) / 2, avgV = (LS.v + RS.v) / 2;
    Sound.update(Math.abs(avgV) / MAXA, avgA / MAXA, avgV);
    // the song plays while we stand inside the open gate (also when scrolling back up from the site) and dies away on entering the site
    Music.want(avgA > 95 && !navShown && !document.hidden);
    lastOpen = open;
    requestAnimationFrame(frame);
  }

  if (reduced){ render(1); drawGate(MAXA, MAXA); setNav(true); }
  else requestAnimationFrame(frame);


  return () => { dead = true; offs.forEach(f => f()); Sound.on = false; if (Sound.el) Sound.el.pause(); clearTimeout(Music.tm); if (Sound.song) Sound.song.pause(); if (Sound.ctx) Sound.ctx.close().catch(() => {}); if (px) px.destroy(); try { tour.pause(); tour.removeAttribute('src'); tour.load(); } catch (e) { /* ignore */ } };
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
          <div className="gate-bgblur"></div>
          <div className="scene" id="far"><img className="plate" src="/art/far-full.jpg" alt="" /><canvas className="plate" id="farGL" hidden></canvas></div>
          <div className="scene" id="near">
            <img className="plate" src="/art/near.webp" alt="ময়মনসিংহ জিলা স্কুলের প্রধান ফটক" />
            <div className="leaves">
              <div className="gapl" id="gapl"></div>
              <div className="leaf l" id="leafL"><img src="/art/leaf-l.webp" alt="" /><i className="lsh"></i><i className="ledge"></i><i className="pt hb"></i><i className="pt fb"></i></div>
              <div className="leaf r" id="leafR"><img src="/art/leaf-r.webp" alt="" /><i className="lsh"></i><i className="ledge"></i><i className="pt hb"></i><i className="pt fb"></i></div>
            </div>
          </div>
          <canvas className="gfx" id="gfx" aria-hidden="true"></canvas>
          <div className="vignette" id="vignette"></div>
          <div className="glow" id="glow"></div>
          <canvas className="tourbg" id="tourbg" width="48" height="27" aria-hidden="true"></canvas>
          <video className="tour" id="tour" muted playsInline preload="none" poster="/video/tour-poster.jpg" aria-hidden="true"></video>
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
