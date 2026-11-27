/* Shared behaviour for every page: nav, footer, page curtain, reveals, counters, magnet, cursor. */
(() => {
  document.documentElement.classList.add('js');
  const bn = n => String(n).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[d]);
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.SITE = { bn, clamp, reduced };
  /* uploaded gallery photos and approved profiles: from Supabase when assets/config.js is filled in; otherwise
     (local preview), photos saved in this browser are used instead */
  // read a JSON list from this browser's storage (demo data when no server is connected)
  const localList = k => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch (e) { return []; } };
  window.SITE.localList = localList;
  const DB = window.DB || { on: false };
  // gallery photos the committee approved (Supabase), or approved demo photos from this browser
  window.SITE.photos = async () => {
    if (DB.on) { try { return await DB.approvedPhotos(); } catch (e) { console.warn(e); return []; } }
    return localList('mzs.photos').filter(p => p.status === 'approved');
  };
  // member profiles the committee approved, shaped like window.ALUMNI entries (id "u-…")
  window.SITE.profiles = async () => {
    let list = [];
    if (DB.on) { try { list = await DB.publicProfiles(); } catch (e) { console.warn(e); } }
    else list = localList('mzs.approvedProfiles');
    return list.map(p => Object.assign({}, p, { id: 'u-' + p.id, uid: p.id, prof: p.prof || 'প্রাক্তন শিক্ষার্থী', city: p.city || '' }));
  };

  /* drawn placeholder portrait (used until a real photo is added) */
  window.SITE.portrait = (p, tone = 0) => {
    if (p && p.photo) return p.photo;
    const hues = [['#d98c78', '#9b3a2c', '#5a1f17'], ['#e0a58a', '#a8492f', '#5e2416'], ['#cf8f86', '#8f3a33', '#4f1c19']];
    const [a, b, c] = hues[(tone || 0) % hues.length];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 480"><defs>
      <linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>
      <radialGradient id="h" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
      <path d="M40 480 C40 360 110 318 200 318 C290 318 360 360 360 480 Z" fill="url(#g)"/>
      <rect x="168" y="250" width="64" height="90" rx="28" fill="${b}"/>
      <ellipse cx="200" cy="190" rx="84" ry="100" fill="url(#g)"/>
      <ellipse cx="200" cy="190" rx="84" ry="100" fill="url(#h)"/>
      <path d="M150 400 L200 470 L250 400" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="6"/></svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  };

  // menu: plain links and groups with a dropdown
  const NAV = [
    ['index.html#welcome', 'হোম', 'index'],
    { label: 'পরিচিতি', items: [
      ['alumni.html', 'আমাদের সম্পর্কে', 'alumni'],
      ['history.html', 'স্কুলের ইতিহাস', 'history'],
      ['alumni.html#committee', 'কার্যনির্বাহী কমিটি', 'committee'],
      ['leaders.html', 'সাবেক নেতৃবৃন্দ', 'leaders'] ] },
    { label: 'কার্যক্রম', items: [
      ['scholarship.html', 'মেধাবৃত্তি', 'scholarship'],
      ['membership.html', 'সদস্যপদ', 'membership'],
      ['reports.html', 'প্রতিবেদন', 'reports'] ] },
    ['directory.html', 'ডিরেক্টরি', 'directory'],
    ['events.html', 'ইভেন্ট', 'events'],
    ['notice.html', 'নোটিশ', 'notice'],
    { label: 'গ্যালারি', items: [
      ['gallery.html', 'স্মৃতির সুড়ঙ্গ', 'gallery'],
      ['upload.html', 'ছবি পাঠান', 'upload'] ] },
    ['contact.html', 'যোগাযোগ', 'contact']
  ];
  const page = document.body.dataset.page || '';
  // logged in → "ড্যাশবোর্ড"; logged out → "সদস্য হোন" (+ a small "লগইন" link)
  let loggedIn = false;
  if (window.DB && window.DB.on) loggedIn = window.DB.sessionSync();
  else try { loggedIn = !!localStorage.getItem('mzs.session') && !!localStorage.getItem('mzs.me'); } catch (e) {}
  window.SITE.loggedIn = loggedIn;
  const CTA = loggedIn ? ['dashboard.html', 'ড্যাশবোর্ড', 'dashboard'] : ['membership.html', 'সদস্য হোন', 'membership'];
  const FLAT = NAV.flatMap(n => Array.isArray(n) ? [n] : n.items);

  /* ---------- curtain, progress bar, cursor ---------- */
  const curtain = document.createElement('div');
  curtain.className = 'curtain'; curtain.innerHTML = '<div class="seal">১৮৫৩</div>';
  document.body.prepend(curtain);
  const prog = document.createElement('div'); prog.className = 'progress'; document.body.append(prog);

  /* ---------- nav ---------- */
  const navSlot = document.getElementById('site-nav');
  const cur = key => key === page ? ' aria-current="page"' : '';
  if (navSlot) {
    let n = 0;
    const li = item => {
      const d = `style="animation-delay:${(.15 + n++ * .06).toFixed(2)}s"`;
      if (Array.isArray(item)) return `<li ${d}><a href="${item[0]}"${cur(item[2])}>${item[1]}</a></li>`;
      const on = item.items.some(i => i[2] === page);
      return `<li class="has-sub${on ? ' here' : ''}" ${d}><button class="sub-btn" aria-expanded="false">${item.label}<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5"/></svg></button>
        <ul class="sub">${item.items.map((i, k) => `<li style="--k:${k}"><a href="${i[0]}"${cur(i[2])}>${i[1]}</a></li>`).join('')}</ul></li>`;
    };
    const I = window.SITE_INFO || {};
    const ic = {
      mail: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
      phone: '<svg viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
      pin: '<svg viewBox="0 0 24 24"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z"/><circle cx="12" cy="10" r="2.5"/></svg>',
      fb: '<svg viewBox="0 0 24 24"><path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v7h4v-7h3l1-4h-4V8z"/></svg>',
      yt: '<svg viewBox="0 0 24 24"><rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="m10 9 5 3-5 3z"/></svg>'
    };
    const tbInfo = (I.email ? `<span class="tb-item">${ic.mail}${I.email}</span>` : '')
      + (I.phone ? `<span class="tb-item">${ic.phone}${I.phone}</span>` : '')
      + (!I.email && !I.phone ? `<span class="tb-item">${ic.pin}ময়মনসিংহ জিলা স্কুল · স্থাপিত ১৮৫৩</span>` : '')
      + `<a class="tb-item" href="contact.html">যোগাযোগ</a>`;
    const tbSocial = (I.facebook || I.youtube) ? `<span class="tb-follow">আমাদের অনুসরণ করুন ${I.facebook ? `<a href="${I.facebook}" target="_blank" rel="noopener" aria-label="ফেসবুক">${ic.fb}</a>` : ''}${I.youtube ? `<a href="${I.youtube}" target="_blank" rel="noopener" aria-label="ইউটিউব">${ic.yt}</a>` : ''}</span><span class="tb-sep"></span>` : '';
    navSlot.outerHTML = `
    <header class="nav${document.body.dataset.navWait ? ' wait hidden-top' : ''}" id="nav">
      <div class="topbar">
        <div class="tb-l">${tbInfo}</div>
        <div class="tb-r">${tbSocial}${loggedIn
          ? `<a class="tb-link" href="#logout">লগআউট</a><a class="tb-cta" href="dashboard.html"${cur('dashboard')}>ড্যাশবোর্ড <span aria-hidden="true">→</span></a>`
          : `<a class="tb-link" href="login.html"${cur('login')}>লগইন</a><a class="tb-cta" href="membership.html"${cur('membership')}>সদস্য হোন <span aria-hidden="true">→</span></a>`}</div>
      </div>
      <a class="brand" href="index.html#welcome"><span class="seal">১৮৫৩</span>ময়মনসিংহ জিলা স্কুল অ্যালামনাই</a>
      <button class="burger" id="burger" aria-label="মেনু খুলুন" aria-expanded="false"><i></i><i></i><i></i></button>
      <ul class="menu" id="menu">
        ${NAV.map(li).join('')}
      </ul>

    </header>`;
    const burger = document.getElementById('burger'), menu = document.getElementById('menu');
    const closeAll = except => menu.querySelectorAll('.has-sub.open').forEach(x => { if (x !== except) { x.classList.remove('open'); x.querySelector('.sub-btn').setAttribute('aria-expanded', 'false'); } });
    burger.onclick = () => {
      const open = menu.classList.toggle('open'); burger.classList.toggle('x', open);
      document.getElementById('nav').classList.toggle('menu-open', open);
      burger.setAttribute('aria-expanded', open); document.body.style.overflow = open ? 'hidden' : '';
    };
    menu.addEventListener('click', e => {
      const btn = e.target.closest('.sub-btn');
      if (btn) { const item = btn.parentElement, o = item.classList.toggle('open'); btn.setAttribute('aria-expanded', o); closeAll(item); return; }
      if (e.target.closest('a')) { closeAll(); menu.classList.remove('open'); burger.classList.remove('x'); document.getElementById('nav').classList.remove('menu-open'); document.body.style.overflow = ''; }
    });
    // desktop: open on hover, close when the pointer leaves
    menu.querySelectorAll('.has-sub').forEach(item => {
      item.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && innerWidth > 1280) { closeAll(item); item.classList.add('open'); item.querySelector('.sub-btn').setAttribute('aria-expanded', 'true'); } });
      item.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && innerWidth > 1280) { item.classList.remove('open'); item.querySelector('.sub-btn').setAttribute('aria-expanded', 'false'); } });
    });
    document.addEventListener('click', e => { if (!e.target.closest('.has-sub')) closeAll(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAll(); });
  }

  /* ---------- footer ---------- */
  const footSlot = document.getElementById('site-footer');
  if (footSlot) {
    const col = (title, list) => `<div><h5>${title}</h5><p>${list.map(([h, l]) => `<a href="${h}">${l}</a>`).join('<br>')}</p></div>`;
    footSlot.outerHTML = `
    <footer class="site" id="contact-foot">
      <div class="fband" aria-hidden="true"><div class="fstrip"></div></div>
      <div class="big" id="footBig"><span>ময়মনসিংহ জিলা স্কুল · ১৮৫৩</span></div>
      <div class="wrap">
      <div class="cols">
        <div><h5>জিলা স্কুল অ্যালামনাই</h5><p>ময়মনসিংহ জিলা স্কুল<br>স্থাপিত ১৮৫৩ · ময়মনসিংহ, বাংলাদেশ</p></div>
        ${col('পরিচিতি', NAV[1].items)}
        ${col('কার্যক্রম', [...NAV[2].items, CTA, loggedIn ? ['#logout', 'লগআউট'] : ['login.html', 'লগইন']])}
        ${col('আরও', FLAT.slice(-5))}
      </div>
      <div class="copy">© ময়মনসিংহ জিলা স্কুল অ্যালামনাই · <a href="admin.html">কমিটি অ্যাডমিন</a></div>
    </div></footer>`;
  }

  // footer name: always the whole line, sized to the width
  const fb = document.getElementById('footBig');
  if (fb) {
    const span = fb.firstElementChild;
    const fit = () => { span.style.fontSize = '100px'; const cs = getComputedStyle(fb); const w = fb.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); span.style.fontSize = (100 * w / span.offsetWidth * .995) + 'px'; };
    fit(); document.fonts && document.fonts.ready.then(fit); addEventListener('resize', fit);
    new IntersectionObserver((es, o) => es.forEach(e => { if (e.isIntersecting) { fb.classList.add('in'); o.disconnect(); } }), { threshold: .3 }).observe(fb);
  }
  document.addEventListener('click', e => { const a = e.target.closest('a[href="#logout"]'); if (!a) return; e.preventDefault(); try { localStorage.removeItem('mzs.session'); localStorage.removeItem('mzs.me'); } catch (err) {} (window.DB && window.DB.on ? window.DB.signOut() : Promise.resolve()).then(() => { location.href = 'index.html#welcome'; }); });

  /* ---------- internal links: play the curtain before leaving ---------- */
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank') return;
    const href = a.getAttribute('href');
    if (!href || href.startsWith('#') || /^(https?:|mailto:|tel:)/.test(href)) return;
    const url = new URL(href, location.href);
    if (url.pathname === location.pathname) return;   // same page, just a hash jump
    e.preventDefault();
    if (reduced) { location.href = url.href; return; }
    curtain.classList.add('in');
    setTimeout(() => { location.href = url.href; }, 520);
  });
  addEventListener('pageshow', e => { if (e.persisted) curtain.classList.remove('in'); });

  /* ---------- word-by-word headline reveal ---------- */
  window.SITE.split = root => (root || document).querySelectorAll('.split:not([data-split])').forEach(h => {
    h.dataset.split = 1;
    const walk = node => [...node.childNodes].forEach(ch => {
      if (ch.nodeType === 3) {
        const frag = document.createDocumentFragment();
        ch.textContent.split(/(\s+)/).forEach(part => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.append(part); return; }
          const w = document.createElement('span'); w.className = 'w';
          const i = document.createElement('span'); i.textContent = part; w.append(i); frag.append(w);
        });
        ch.replaceWith(frag);
      } else if (ch.nodeType === 1) walk(ch);
    });
    walk(h);
    h.querySelectorAll('.w > span').forEach((s, i) => s.style.transitionDelay = (i * .07) + 's');
    io.observe(h);
  });

  /* ---------- reveal on scroll ---------- */
  const io = new IntersectionObserver(es => {
    let k = 0;
    es.forEach(e => {
      if (!e.isIntersecting) return;
      if (e.target.classList.contains('reveal')) e.target.style.transitionDelay = (k++ * .1) + 's';
      e.target.classList.add('in'); io.unobserve(e.target);
    });
  }, { threshold: .15, rootMargin: '0px 0px -5% 0px' });
  window.SITE.observe = el => io.observe(el);
  window.SITE.split();
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));

  /* ---------- count-up numbers ---------- */
  const cio = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return; cio.unobserve(e.target);
    const el = e.target, to = +el.dataset.count, t0 = performance.now(), dur = 1600;
    const tick = now => { const k = clamp((now - t0) / dur); el.textContent = bn(Math.round(to * (1 - Math.pow(1 - k, 4)))) + (el.dataset.suffix || ''); if (k < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }), { threshold: .6 });
  document.querySelectorAll('[data-count]').forEach(el => cio.observe(el));

  /* ---------- magnetic elements ---------- */
  window.SITE.magnet = (el, pad = 80, strength = 3) => {
    let active = false;
    addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const inside = e.clientX > r.left - pad && e.clientX < r.right + pad && e.clientY > r.top - pad && e.clientY < r.bottom + pad;
      if (inside) {
        if (!active) { active = true; el.style.transition = 'transform .3s ease-out'; }
        el.style.transform = `translate3d(${(e.clientX - cx) / strength}px, ${(e.clientY - cy) / strength}px, 0)`;
      } else if (active) { active = false; el.style.transition = 'transform .6s ease-in-out'; el.style.transform = ''; }
    }, { passive: true });
  };
  if (!reduced && matchMedia('(pointer:fine)').matches) document.querySelectorAll('[data-magnet]').forEach(el => window.SITE.magnet(el, 60, 4));

  /* ---------- cursor ring ---------- */
  if (!reduced && matchMedia('(pointer:fine)').matches) {
    const c = document.createElement('div'); c.className = 'cursor'; document.body.append(c);
    let x = 0, y = 0, cx = 0, cy = 0;
    addEventListener('pointermove', e => { x = e.clientX; y = e.clientY; c.classList.add('on'); c.classList.toggle('big', !!e.target.closest('a,button,.tcard,.person,[data-cursor]')); }, { passive: true });
    document.addEventListener('pointerleave', () => c.classList.remove('on'));
    (function loop() { cx += (x - cx) * .2; cy += (y - cy) * .2; c.style.transform = `translate(${cx}px,${cy}px)`; requestAnimationFrame(loop); })();
  }

  /* ---------- scroll-linked: progress bar, hero parallax, footer drift, nav tuck ---------- */
  const heroBg = document.querySelector('.phero .bg'), drift = document.querySelectorAll('[data-drift]');
  const nav = () => document.getElementById('nav');
  let lastY = scrollY;
  function onScroll() {
    const max = document.documentElement.scrollHeight - innerHeight;
    prog.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
    if (heroBg && !reduced) heroBg.style.transform = `translateY(${scrollY * .3}px) scale(1.05)`;
    drift.forEach(el => { const r = el.getBoundingClientRect(); el.style.transform = `translateX(${(r.top - innerHeight) * .25}px)`; });
    const n = nav();
    if (n && !n.classList.contains('hidden-top') && !document.body.dataset.noTuck) {
      const down = scrollY > lastY && scrollY > 400;
      n.classList.toggle('tuck', down && !document.getElementById('menu')?.classList.contains('open'));
    }
    lastY = scrollY;
  }
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
})();
