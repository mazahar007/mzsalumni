import { useEffect } from 'react';
import './Gallery.css';
import Page from '../components/Page.jsx';
import { Reveal, Split, Magnet } from '../components/Fx.jsx';
import { TLink, useGo } from '../components/Transition.jsx';
import { approvedPhotos } from '../lib/api.js';
import { PHOTO_CATS, THIS_YEAR, FIRST_YEAR } from '../data/constants.js';
import { bn, clamp, reduced as isReduced } from '../lib/util.js';

export default function Gallery() {
  const go = useGo();
  const nav = e => { e.preventDefault(); go(e.currentTarget.getAttribute('href')); };
  // The memory tunnel is thousands of 3D-transformed nodes driven by scroll; it is built once into the
  // JSX scaffold below by this effect (direct DOM work is much faster than re-rendering it).
  useEffect(() => {
    const reduced = isReduced();
  let dead = false; const offs = [];
  const on = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); offs.push(() => t.removeEventListener(ev, fn, o)); };
  const $ = id => document.getElementById(id);

/* ---------- MEMORY TUNNEL (CSS 3D) ---------- */
  const world = $('world'), ttrack = $('gallery'), hudYear = $('hudYear'), tprog = $('tprog');
  const tags = PHOTO_CATS;
  // photos people uploaded (upload.html), grouped by batch; they replace the painted placeholders on that batch's wall
  let UP = {};
  const escH = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const notes = ['টিফিনের ঘণ্টা আর মাঠের ধুলো — সব মনে আছে।', 'প্রথম দিনের সেই গেট, আজও একই রকম।', 'বন্ধুরা, আবার দেখা হবে পুনর্মিলনীতে!', 'স্যারের বকুনিটাই ছিল সবচেয়ে বড় আশীর্বাদ।'];
  const RINGS = Math.ceil((THIS_YEAR - FIRST_YEAR + 1) / 2);   // two batches per ring
  const PER = 9, A0 = -22, A1 = 202;
  let R, GAP, CW, CH, cards = [], rings = [];

  function cardHTML(year, k, i){
    const old = clamp((THIS_YEAR - year) / 60);                 // older batches look like old prints
    const filt = `sepia(${(old * .9).toFixed(2)}) saturate(${(1 - old * .6).toFixed(2)}) contrast(${(1 + old * .1).toFixed(2)}) brightness(${(1 - old * .12).toFixed(2)})`;
    const type = (k === 4) ? 'year' : ((k + i) % 7 === 2 ? 'note' : 'photo');
    let tag = tags[(k * 3 + i) % tags.length], up = null;
    if (type === 'photo' && UP[year] && UP[year].length){
      const list = UP[year];
      up = list.find(p => p.category === tag && !p._used) || list.find(p => !p._used) || list[(k + i) % list.length];
      up._used = true; tag = up.category;
    }
    const pos = `${(k * 37 + i * 53) % 100}% ${(k * 23 + i * 41) % 100}%`;
    const zoom = 160 + ((k * 13 + i * 7) % 5) * 40;
    let inner;
    if (type === 'year') inner = `<div class="cap">এসএসসি ব্যাচ</div><div class="big">${bn(year)}</div>`;
    else if (type === 'note') inner = `<div class="q">${notes[(i + k) % notes.length]}<i>— ব্যাচ ${bn(year)}</i></div>`;
    else if (up) inner = `<div class="ph" style="background-image:url('${encodeURI(up.url)}');background-position:center;background-size:cover"></div><div class="shade"></div><div class="lbl"><small>${escH(tag)}</small><b>ব্যাচ ${bn(year)}</b></div>`;
    else inner = `<div class="ph" style="background-position:${pos};background-size:${zoom}%;filter:${filt}"></div><div class="shade"></div><div class="lbl"><small>${tag}</small><b>ব্যাচ ${bn(year)}</b></div>`;
    return { type, tag, pos, zoom, filt, html: inner, up };
  }

  function build(){
    Object.values(UP).forEach(l => l.forEach(p => { p._used = false; }));
    world.innerHTML = ''; cards = []; rings = [];
    const vw = innerWidth;
    R = Math.round(clamp(vw * .5, 260, 620));
    GAP = Math.round(R * .78);
    CW = Math.round(GAP * .9);
    const step = (A1 - A0) / (PER - 1);
    CH = Math.round(R * (step * Math.PI / 180) * .9);
    $('tview').style.perspective = (vw < 700 ? 520 : 720) + 'px';

    const floor = document.createElement('div');
    floor.className = 'floor';
    const fw = R * 2.4, fd = RINGS * GAP + 2000;
    Object.assign(floor.style, { width: fw + 'px', height: fd + 'px',
      transform: `translate3d(${-fw / 2}px, ${Math.round(R * Math.sin(-A0 * Math.PI / 180) + CH * .55)}px, 600px) rotateX(-90deg)` });
    world.append(floor);

    for (let i = 0; i < RINGS; i++){
      const ring = document.createElement('div');
      ring.className = 'ring';
      ring.style.transform = `translateZ(${-i * GAP}px)`;
      for (let k = 0; k < PER; k++){
        const year = THIS_YEAR - i * 2 - (k % 2);
        if (year < FIRST_YEAR) continue;
        const a = A0 + k * step;
        const c = document.createElement('div');
        const info = cardHTML(year, k, i);
        c.className = 'tcard type-' + info.type;
        c.innerHTML = info.html;
        const place = a <= 90
          ? `rotateZ(${a}deg) translateX(${-R}px) rotateY(90deg)`
          : `rotateZ(${a - 180}deg) translateX(${R}px) rotateY(-90deg)`;
        Object.assign(c.style, { width: CW + 'px', height: CH + 'px', marginLeft: -CW / 2 + 'px', marginTop: -CH / 2 + 'px', transform: place });
        c.addEventListener('click', () => openViewer(i, k, c));
        ring.append(c);
      }
      world.append(ring); rings.push(ring);
    }
  }
  build();
  // add uploaded photos, then rebuild the walls
  approvedPhotos().catch(() => []).then(list => {
    if (dead) return;
    UP = {}; list.forEach(p => { if (p && p.url && p.batch) (UP[+p.batch] = UP[+p.batch] || []).push(p); });
    if (list.length) build();
    const want = +new URLSearchParams(location.search).get('batch');
    if (want >= FIRST_YEAR && want <= THIS_YEAR) setTimeout(() => {
      const ringIdx = clamp(Math.floor((THIS_YEAR - want) / 2), 0, RINGS - 1), total = ttrack.offsetHeight - innerHeight;
      scrollTo({ top: ttrack.getBoundingClientRect().top + scrollY + total * (ringIdx / (RINGS - 1)), behavior: 'smooth' });
    }, 600);
  });
  let rT; on(window, 'resize', () => { clearTimeout(rT); rT = setTimeout(build, 200); });

  // decade jump list
  const decades = $('decades');
  for (let d = 2020; d >= 1950; d -= 10){
    const li = document.createElement('li'); li.textContent = bn(d) + '-এর দশক'; li.dataset.d = d;
    li.onclick = () => {
      const ringIdx = clamp((THIS_YEAR - Math.min(THIS_YEAR, d + 9)) / 2, 0, RINGS - 1);
      const total = ttrack.offsetHeight - innerHeight;
      scrollTo({ top: ttrack.getBoundingClientRect().top + scrollY + total * (ringIdx / (RINGS - 1)), behavior: 'smooth' });
    };
    decades.append(li);
  }

  let tCur = 0, mx = 0, my = 0, mxs = 0, mys = 0, lastYear = 0;
  on(window, 'pointermove', e => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; });

  (function tunnelLoop(){
    if (dead) return;
    const r = ttrack.getBoundingClientRect();
    if (r.bottom > -100 && r.top < innerHeight + 100){
      const total = ttrack.offsetHeight - innerHeight;
      const target = clamp(-r.top / total);
      tCur += (target - tCur) * (reduced ? 1 : .08);
      mxs += (mx - mxs) * .06; mys += (my - mys) * .06;
      const depth = (RINGS - 1) * GAP;
      const camZ = -300 + tCur * depth;                 // how far we have walked in
      const sway = Math.sin(tCur * 60) * 6;             // tiny walking sway
      world.style.transform = `rotateX(${(-mys * 6).toFixed(2)}deg) rotateY(${(mxs * 10).toFixed(2)}deg) translate3d(0, ${sway.toFixed(1)}px, ${camZ.toFixed(1)}px)`;
      // fog + culling
      for (let i = 0; i < rings.length; i++){
        const d = i * GAP - camZ;                       // distance in front of the screen plane
        const vis = d > -700 && d < GAP * 16;
        rings[i].style.visibility = vis ? 'visible' : 'hidden';
        if (vis) rings[i].style.opacity = (clamp((d + 700) / 500) * clamp(1 - (d - GAP * 6) / (GAP * 10))).toFixed(3);
      }
      const ringNow = clamp(Math.round((camZ + 400) / GAP), 0, RINGS - 1);
      const year = Math.max(FIRST_YEAR, THIS_YEAR - ringNow * 2);
      if (year !== lastYear){
        lastYear = year; hudYear.textContent = bn(year);
        const dec = Math.floor(year / 10) * 10;
        decades.querySelectorAll('li').forEach(li => li.classList.toggle('on', +li.dataset.d === dec));
      }
      tprog.style.width = (tCur * 100).toFixed(2) + '%';
      $('tintro').style.opacity = clamp(1 - tCur * 25).toFixed(3);
      document.querySelector('.hud-title').style.opacity = clamp(tCur * 25 - .6).toFixed(3);
    }
    requestAnimationFrame(tunnelLoop);
  })();

  /* ===== card viewer ===== */
  const viewer = $('viewer'), vStage = $('vStage'), vList = $('vList');
  let items = [], cur = 0, vBusy = false;
  const pad = n => bn(String(n).padStart(2, '0'));
  const quotes = ['“লাল ইটের দালানে কাটানো সেরা দিনগুলো।”', '“ঘণ্টা বাজলেই মাঠে দৌড়।”', '“বন্ধুরা আজও একই রকম আছে।”', '“স্যারের সেই ক্লাস ভোলার নয়।”'];
  function ringItems(i){
    const list = [];
    [THIS_YEAR - i * 2, THIS_YEAR - i * 2 - 1].forEach(y => (UP[y] || []).forEach(p => { p._used = false; }));   // same picks as the wall
    for (let k = 0; k < PER; k++){
      const year = THIS_YEAR - i * 2 - (k % 2);
      if (year < FIRST_YEAR) continue;
      const info = cardHTML(year, k, i);
      list.push({ year, info, title: info.type === 'year' ? 'ব্যাচ ' + bn(year) : info.type === 'note' ? 'স্মৃতির কথা' : info.tag });
    }
    return list;
  }
  function cardEl(it){
    const c = document.createElement('div'); c.className = 'vcard';
    const f = it.info;
    if (f.type === 'year') c.innerHTML = `<div class="ph year"><b>${bn(it.year)}</b></div>`;
    else if (f.type === 'note') c.innerHTML = `<div class="ph note">${quotes[it.year % quotes.length]}</div>`;
    else if (f.up) c.innerHTML = `<div class="ph" style="background-image:url('${encodeURI(f.up.url)}');background-position:center;background-size:cover"></div>`;
    else c.innerHTML = `<div class="ph" style="background-image:url(/art/poster.jpg);background-position:${f.pos};background-size:${f.zoom}%;filter:${f.filt}"></div>`;
    const fl = document.createElement('div'); fl.className = 'vfloat'; fl.append(c); return fl;
  }
  function setText(it, dir){
    $('vIdx').textContent = pad(cur + 1) + ' / ' + pad(items.length);
    $('vCat').textContent = 'এসএসসি ব্যাচ ' + bn(it.year);
    $('vQuote').textContent = it.info.up ? (it.info.up.caption ? '“' + it.info.up.caption + '”' : '') + ' — ছবি দিয়েছেন ' + it.info.up.name : quotes[(it.year + cur) % quotes.length];
    $('vUpload').setAttribute('href', '/upload?batch=' + it.year);
    $('vMembers').setAttribute('href', '/directory#b' + it.year);
    const t = $('vTitle');
    const old = [...t.querySelectorAll('.w > span')];
    const show = () => {
      t.innerHTML = it.title.split(' ').map(w => `<span class="w"><span>${w}</span></span> `).join('');
      t.querySelectorAll('.w > span').forEach((s, i) => s.animate([{ transform: 'translateY(105%)' }, { transform: 'none' }], { duration: 700, delay: i * 70, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both' }));
    };
    if (old.length && !reduced){
      old.forEach((s, i) => s.animate([{ transform: 'none' }, { transform: 'translateY(-105%)' }], { duration: 320, delay: i * 40, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' }));
      setTimeout(show, 300);
    } else show();
    vList.querySelectorAll('li').forEach((li, i) => li.classList.toggle('on', i === cur));
  }
  function show(n, dir){
    if (vBusy || n === cur && vStage.children.length) return;
    vBusy = true;
    const prev = vStage.firstElementChild;
    cur = (n + items.length) % items.length;
    const el = cardEl(items[cur]); vStage.append(el);
    const card = el.firstElementChild;
    if (prev && !reduced){
      prev.firstElementChild.animate([{ transform: 'rotateY(16deg) rotateX(2deg)', opacity: 1 }, { transform: `translateX(${dir > 0 ? -45 : 45}%) rotateY(${dir > 0 ? 40 : -10}deg) scale(.9)`, opacity: 0 }], { duration: 520, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' }).onfinish = () => prev.remove();
      card.animate([{ transform: `translateX(${dir > 0 ? 55 : -55}%) rotateY(${dir > 0 ? -18 : 40}deg) scale(.88)`, opacity: 0 }, { transform: 'rotateY(16deg) rotateX(2deg)', opacity: 1 }], { duration: 900, delay: 160, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
    } else if (prev) prev.remove();
    setText(items[cur], dir);
    setTimeout(() => { vBusy = false; }, reduced ? 0 : 700);
  }
  function openViewer(ring, k, src){
    items = ringItems(ring);
    const idx = Math.max(0, items.findIndex(it => it.year === THIS_YEAR - ring * 2 - (k % 2) && it.info.type === cardHTML(it.year, k, ring).type && it.info.pos === cardHTML(it.year, k, ring).pos));
    vList.innerHTML = items.map((it, i) => `<li><button data-i="${i}">${it.title} · ${bn(it.year)}</button></li>`).join('');
    vStage.innerHTML = ''; cur = -1;
    document.documentElement.style.overflow = 'hidden';
    document.body.classList.add('viewing');
    viewer.classList.add('open'); viewer.setAttribute('aria-hidden', 'false');
    vBusy = false; cur = idx; vStage.innerHTML = '';
    const el = cardEl(items[idx]); vStage.append(el); setText(items[idx], 1);
    // the clicked card flies off the wall into place
    if (src && !reduced){
      const a = src.getBoundingClientRect(), b = vStage.getBoundingClientRect();
      const dx = (a.left + a.width / 2) - (b.left + b.width / 2), dy = (a.top + a.height / 2) - (b.top + b.height / 2);
      el.firstElementChild.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(${Math.max(.15, a.width / b.width)}) rotateY(-40deg)`, opacity: .6 },
        { transform: 'rotateY(16deg) rotateX(2deg)', opacity: 1 }
      ], { duration: 1100, easing: 'cubic-bezier(.16,1,.3,1)' });
    }
    $('vClose').focus({ preventScroll: true });
  }
  function closeViewer(){
    if (!viewer.classList.contains('open')) return;
    const c = vStage.querySelector('.vcard');
    const done = () => { viewer.classList.remove('open'); viewer.setAttribute('aria-hidden', 'true'); vStage.innerHTML = ''; };
    document.body.classList.remove('viewing'); document.documentElement.style.overflow = '';
    if (c && !reduced) c.animate([{ transform: 'rotateY(16deg) rotateX(2deg)', opacity: 1 }, { transform: 'translateY(30%) rotateX(40deg) scale(.7)', opacity: 0 }], { duration: 500, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' }).onfinish = done;
    else done();
  }
  $('vClose').onclick = closeViewer;
  $('vNext').onclick = () => show(cur + 1, 1);
  $('vPrev').onclick = () => show(cur - 1, -1);
  on(vList, 'click', e => { const b = e.target.closest('button'); if (b) { const n = +b.dataset.i; show(n, n > cur ? 1 : -1); } });
  on(window, 'keydown', e => {
    if (!viewer.classList.contains('open')) return;
    if (e.key === 'Escape') closeViewer();
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); show(cur + 1, 1); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); show(cur - 1, -1); }
  });
  on(viewer, 'wheel', e => { e.preventDefault(); if (Math.abs(e.deltaY) > 12) show(cur + (e.deltaY > 0 ? 1 : -1), e.deltaY > 0 ? 1 : -1); }, { passive: false });
  let sx = null;
  on(viewer, 'touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
  on(viewer, 'touchend', e => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 40) show(cur + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1); }, { passive: true });


  return () => { dead = true; offs.forEach(f => f()); document.body.classList.remove('viewing'); document.documentElement.style.overflow = ''; };
  }, []);                                                    // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Page name="gallery" title="স্মৃতির সুড়ঙ্গ" dark noTuck>
      <div className="tunnel-track" id="gallery">
        <div className="tunnel-sticky">
          <div className="tunnel-view" id="tview"><div className="world" id="world"></div></div>
          <div className="tunnel-intro" id="tintro"><div><Split as="h1">স্মৃতির সুড়ঙ্গ</Split><p>স্ক্রল করে সময়ের পেছনে হাঁটুন · {bn(THIS_YEAR)} থেকে {bn(FIRST_YEAR)}</p><div className="mouse"></div></div></div>
          <div className="hud">
            <div className="hud-title"><div className="eyebrow">গ্যালারি</div><h2>স্মৃতির সুড়ঙ্গ</h2><p>প্রতিটি দেয়ালে একেকটি ব্যাচ। যেকোনো কার্ডে ক্লিক করুন।</p></div>
            <ul className="decades" id="decades"></ul>
            <div className="hud-year"><small>ব্যাচ</small><b id="hudYear">{bn(THIS_YEAR)}</b></div>
            <div className="tprog"><i id="tprog"></i></div>
          </div>
        </div>
      </div>
      <section className="after sec"><div className="wrap">
        <Reveal className="eyebrow" style={{ color: 'var(--brick-light)' }}>আপনার ছবি</Reveal>
        <Split>আপনার ব্যাচের ছবি আছে?</Split>
        <Reveal as="p">পুরনো ছবি পাঠালে সেগুলো এই সুড়ঙ্গে আপনার ব্যাচের দেয়ালে যুক্ত করা হবে।</Reveal>
        <Reveal as="span" className="magnet"><Magnet as={TLink} className="btn" to="/upload" pad={60} strength={4}>ছবি পাঠান →</Magnet></Reveal>
      </div></section>
      <div className="viewer" id="viewer" role="dialog" aria-modal="true" aria-label="ব্যাচের ছবি" aria-hidden="true">
        <div className="vspot"></div>
        <div className="vtop"><button className="vback" id="vClose">← সুড়ঙ্গে ফিরুন</button><ul className="vlist" id="vList"></ul></div>
        <div className="vstage" id="vStage"></div>
        <div className="vinfo">
          <div className="vidx" id="vIdx">০১ / ০৯</div>
          <h3 className="vtitle" id="vTitle"></h3>
          <div className="vcat" id="vCat"></div>
          <p className="vquote" id="vQuote"></p>
          <div className="vlinks"><a id="vMembers" href="/directory" onClick={nav}>সদস্যদের দেখুন →</a><a id="vUpload" href="/upload" onClick={nav}>ছবি পাঠান ↗</a></div>
        </div>
        <div className="vnav"><button id="vPrev" aria-label="আগের ছবি">←</button><button id="vNext" aria-label="পরের ছবি">→</button></div>
      </div>
    </Page>
  );
}
