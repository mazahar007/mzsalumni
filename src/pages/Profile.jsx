import { createElement, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import './Profile.css';
import Page from '../components/Page.jsx';
import { TLink } from '../components/Transition.jsx';
import { useMagnet } from '../components/Fx.jsx';
import { useContent } from '../lib/content.js';
import { myProfile, publicProfiles } from '../lib/api.js';
import { bn, clamp, portrait } from '../lib/util.js';

// "FadeIn on view"
const io = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '50px', threshold: 0 }) : null;
function Fi({ as = 'div', className = '', style, children, ...rest }) {
  const ref = useRef();
  useEffect(() => { ref.current && io && io.observe(ref.current); }, []);
  return createElement(as, { ref, className: ('fi ' + className).trim(), style, ...rest }, children);
}

const ICON = {
  cap: <><path d="M22 10 12 5 2 10l10 5 10-5Z" /><path d="M6 12v5c3 3 9 3 12 0v-5" /></>,
  pin: <><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z" /><circle cx="12" cy="10" r="2.5" /></>,
  brief: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18" /></>,
  book: <><path d="M4 19.5V5a2 2 0 0 1 2-2h14v16H6.5A2.5 2.5 0 0 0 4 21.5Z" /><path d="M8 7h8M8 11h6" /></>
};
const Deco = ({ cls, ic, label, fx, delay, f }) => (
  <Fi className={'deco ' + cls} style={{ '--fx': fx + 'px', '--fy': '0px', '--fd': '.9s', '--fdl': delay + 's' }}>
    <div className={'float ' + f} style={{ display: 'grid', placeItems: 'center', width: '100%', height: '100%' }}><svg viewBox="0 0 24 24">{ICON[ic]}</svg></div><span>{label}</span>
  </Fi>
);

function Body({ p, id, list, idx, role }) {
  const first = p.name.split(' ')[0], mag = useRef(), nameRef = useRef();
  const prof = p.prof || 'প্রাক্তন শিক্ষার্থী', city = p.city || 'বাংলাদেশ', batch = +p.batch || '';
  const job = [p.designation, p.org].filter(Boolean).join(', ');
  const bio = p.bio || `${p.name}, ময়মনসিংহ জিলা স্কুলের ${bn(batch)} সালের এসএসসি ব্যাচের একজন গর্বিত প্রাক্তন শিক্ষার্থী। বর্তমানে ${city}-তে ${prof} হিসেবে কর্মরত। স্কুলের লাল ইটের দালান, সবুজ মাঠ আর প্রিয় শিক্ষকদের স্মৃতি আজও মনে গেঁথে আছে। চলুন, আবার একসাথে কিছু সুন্দর গড়ে তুলি!`;
  const career = p.career && p.career.length ? p.career : [
    ['এসএসসি', `${bn(batch)} সালে ময়মনসিংহ জিলা স্কুল থেকে মাধ্যমিক পাস।`], ['উচ্চ মাধ্যমিক', 'উচ্চ মাধ্যমিক শেষ করে উচ্চশিক্ষার পথে যাত্রা।'], ['উচ্চশিক্ষা', 'বিশ্ববিদ্যালয়ে নিজের বিষয়ে পড়াশোনা।'],
    ['কর্মজীবন শুরু', `${prof} হিসেবে পেশাগত জীবনের শুরু।`], ['বর্তমান', `${city}-তে ${prof} হিসেবে কর্মরত।`]];
  const memories = [
    { cat: 'স্কুলজীবন', title: 'প্রথম দিনের সেই গেট', pos: ['50% 70%', '30% 40%', '60% 55%'] },
    { cat: 'বন্ধুত্ব', title: `${bn(batch)} ব্যাচের বন্ধুরা`, pos: ['20% 60%', '80% 35%', '45% 45%'] },
    { cat: 'পুনর্মিলনী', title: 'আবার দেখা হলো সবার সাথে', pos: ['70% 65%', '10% 30%', '55% 70%'] }];
  const old = clamp((new Date().getFullYear() - batch) / 60), sepia = `sepia(${(old * .85).toFixed(2)}) saturate(${(1 - old * .5).toFixed(2)})`;
  const photos = (p.photos || []).filter(Boolean);
  const Img = ({ n, cls, def, pos, size }) => photos.length
    ? <div className={'im ' + cls} style={{ backgroundImage: `url(${photos[n % photos.length]})`, backgroundSize: 'cover', backgroundPosition: 'center' }}></div>
    : <div className={'im ' + cls} style={{ backgroundImage: `url(${def})`, backgroundPosition: pos, backgroundSize: size + '%', filter: sepia }}></div>;
  const contact = [p.phone && ['ফোন', p.phone], p.email && ['ইমেইল', p.email], p.facebook && ['ফেসবুক', p.facebook], p.linkedin && ['লিংকডইন', p.linkedin]].filter(Boolean);

  const photo = (pos, cap, img = '/art/poster.jpg', zoom = 230) => ({ k: 'p', pos, cap, img, zoom });
  const txt = (b, s, alt) => ({ k: 't', b, s, alt });
  const row1 = [photo('50% 60%', 'প্রধান ফটক'), txt('ব্যাচ ' + bn(batch), 'এসএসসি'), photo('20% 40%', 'ক্লাসরুমের পথ'), photo('70% 30%', 'স্কুল প্রাঙ্গণ', '/art/bg.webp', 260), txt(prof, 'পেশা', 1), photo('85% 65%', 'দেয়াল'), photo('40% 20%', 'খিলান'), txt('১৮৫৩', 'স্থাপিত'), photo('60% 75%', 'মাঠ', '/art/bg.webp', 300), photo('10% 55%', 'ভবন'), txt(city, 'বর্তমান শহর', 1)];
  const row2 = [photo('35% 70%', 'স্মৃতি', '/art/bg.webp', 280), txt('বন্ধুত্ব', 'চিরকাল'), photo('75% 50%', 'বিকেলের রোদ'), photo('50% 30%', 'নামফলক', '/art/poster.jpg', 320), txt('পুনর্মিলনী', 'আবার দেখা', 1), photo('25% 25%', 'গাছের ছায়া', '/art/bg.webp', 240), photo('90% 40%', 'প্রাচীর'), txt(first, 'প্রাক্তন শিক্ষার্থী'), photo('55% 55%', 'পথ', '/art/bg.webp', 260), photo('5% 70%', 'বারান্দা')];
  const Tile = ({ t }) => t.k === 'p'
    ? <div className="tile"><div className="ph" style={{ backgroundImage: `url(${t.img})`, backgroundPosition: t.pos, backgroundSize: t.zoom + '%', filter: sepia }}></div><div className="cap">{t.cap}</div></div>
    : <div className={'tile txt' + (t.alt ? ' alt' : '')}><div><b>{t.b}</b><small>{t.s}</small></div></div>;

  useMagnet(mag, 150, 3);
  // the giant name fills the width
  useEffect(() => {
    const h = nameRef.current;
    const fit = () => { h.style.fontSize = '100px'; h.style.width = 'max-content'; const tw = h.offsetWidth, w = h.parentElement.clientWidth; h.style.width = ''; h.style.fontSize = Math.min(100 * w / tw * .98, innerWidth * .22) + 'px'; };
    fit(); document.fonts && document.fonts.ready.then(fit); addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  }, [p.name]);
  // scroll-driven: marquee rows, word reveal, stacking cards
  const mq = useRef(), r1 = useRef(), r2 = useRef(), wp = useRef(), cardRefs = useRef([]);
  useEffect(() => {
    const words = [...wp.current.children], cards = cardRefs.current.filter(Boolean);
    const onScroll = () => {
      const top = mq.current.getBoundingClientRect().top + scrollY, off = (scrollY - top + innerHeight) * .3;
      r1.current.style.transform = `translateX(${off - 200 - r1.current.scrollWidth / 3}px)`;
      r2.current.style.transform = `translateX(${-(off - 200)}px)`;
      const r = wp.current.getBoundingClientRect(), start = innerHeight * .8, end = innerHeight * .2, prog = clamp((start - r.top) / ((start - end) + r.height));
      words.forEach((w, i) => { const a = i / words.length, b = (i + 1) / words.length; w.style.opacity = (.2 + .8 * clamp((prog - a) / (b - a))).toFixed(2); });
      cards.forEach((c, i) => {
        const wr = c.parentElement.getBoundingClientRect(), target = 1 - (cards.length - 1 - i) * .03;
        c.style.transform = `scale(${(1 - (1 - target) * clamp(-wr.top / (innerHeight * .85 * (cards.length - i)))).toFixed(4)})`;
      });
    };
    onScroll(); addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll);
    return () => { removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll); };
  }, [bio]);

  const prev = list[(idx - 1 + list.length) % list.length], next = list[(idx + 1) % list.length];
  const jump = e => { const h = e.currentTarget.getAttribute('href'); if (h.startsWith('#')) { e.preventDefault(); document.getElementById(h.slice(1))?.scrollIntoView({ behavior: 'smooth' }); } };
  return <>
    <section className="hero pwrap" id="top">
      {p.cover && <div className="hcover" style={{ backgroundImage: `url('${encodeURI(p.cover)}')` }}></div>}
      <Fi as="nav" className="pnav" style={{ '--fy': '-20px' }}>
        <TLink className="back" to="/directory">← ডিরেক্টরি</TLink>
        <a href="#about" onClick={jump}>পরিচিতি</a><a href="#career" className="hide-sm" onClick={jump}>কর্মজীবন</a><a href="#memories" className="hide-sm" onClick={jump}>স্মৃতি</a><a href="#contact" onClick={jump}>যোগাযোগ</a>
      </Fi>
      <Fi className="hname" style={{ '--fy': '40px', '--fdl': '.15s' }}><h1 className="grad" ref={nameRef}>{p.name}</h1></Fi>
      <div className="hbottom">
        <Fi as="p" style={{ '--fy': '20px', '--fdl': '.35s' }}>{role && <><span className="rolechip">{role}</span><br /></>}ব্যাচ {bn(batch)} · {prof}{job ? ' · ' + job : ''} · {city}। {role ? `কার্যনির্বাহী কমিটি · ${role}। ` : ''}ময়মনসিংহ জিলা স্কুলের গর্বিত প্রাক্তন শিক্ষার্থী</Fi>
        <Fi style={{ '--fy': '20px', '--fdl': '.5s' }}><a className="cbtn" href="#contact" onClick={jump}>যোগাযোগ করুন</a></Fi>
      </div>
      <div className="portrait"><Fi style={{ '--fy': '30px', '--fdl': '.6s' }}><div className="mag" ref={mag}><div className="halo"></div><img src={portrait(p, idx)} alt={p.name + '-এর ছবি'} /></div></Fi></div>
    </section>

    <section className="marquee" ref={mq} aria-hidden="true">
      <div className="mrow" ref={r1}>{[0, 1, 2].flatMap(k => row1.map((t, i) => <Tile key={k + '-' + i} t={t} />))}</div>
      <div className="mrow" ref={r2}>{[0, 1, 2].flatMap(k => row2.map((t, i) => <Tile key={k + '-' + i} t={t} />))}</div>
    </section>

    <section className="about pwrap" id="about">
      <Deco cls="tl" ic="cap" label={'ব্যাচ ' + bn(batch)} fx={-80} delay={.1} f="" />
      <Deco cls="tr" ic="brief" label={prof} fx={80} delay={.15} f="d2" />
      <Deco cls="bl" ic="book" label="জিলা স্কুল" fx={-80} delay={.25} f="d3" />
      <Deco cls="br" ic="pin" label={city} fx={80} delay={.3} f="d4" />
      <div className="stack">
        <Fi as="h2" className="grad" style={{ '--fy': '40px' }}>পরিচিতি</Fi>
        <p className="words" ref={wp}>{bio.split(/\s+/).map((w, i) => <span key={i}>{w}{' '}</span>)}</p>
      </div>
      <Fi><a className="cbtn" href="#contact" onClick={jump}>যোগাযোগ করুন</a></Fi>
    </section>

    <section className="career pwrap" id="career">
      <Fi as="h2" style={{ '--fy': '40px' }}>কর্মজীবন</Fi>
      <ol className="clist">{career.map(([t, s], i) => <Fi as="li" key={i} style={{ '--fdl': i * .1 + 's' }}><span className="n">{bn(String(i + 1).padStart(2, '0'))}</span><div><h3>{t}</h3><p>{s}</p></div></Fi>)}</ol>
    </section>

    <section className="memories pwrap" id="memories">
      <Fi as="h2" className="grad" style={{ '--fy': '40px' }}>স্মৃতি</Fi>
      {memories.map((m, i) => (
        <div className="stackwrap" key={i}><article className="scard" ref={el => (cardRefs.current[i] = el)} style={{ top: `calc(var(--stop, 96px) + ${i * 28}px)` }}>
          <div className="top"><span className="num grad">{bn(String(i + 1).padStart(2, '0'))}</span>
            <div className="meta"><small>{m.cat}</small><h3>{m.title}</h3></div>
            <TLink className="gbtn" to="/gallery">অ্যালবাম দেখুন</TLink></div>
          <div className="imgs"><div className="col">
            <Img n={i * 3} cls="a" def="/art/poster.jpg" pos={m.pos[0]} size={260} />
            <Img n={i * 3 + 1} cls="b" def="/art/bg.webp" pos={m.pos[1]} size={240} /></div>
            <Img n={i * 3 + 2} cls="c" def="/art/poster.jpg" pos={m.pos[2]} size={200} /></div>
        </article></div>))}
    </section>

    <section className="contact-end pwrap" id="contact">
      <Fi as="h2" className="grad" style={{ '--fy': '40px' }}>যোগাযোগ</Fi>
      <Fi as="p" style={{ '--fdl': '.1s' }}>{contact.length ? contact.map(([k, v], i) => <span key={k}>{i > 0 && <br />}{k}: <b>{v}</b></span>) : `${first}-এর সাথে যোগাযোগ করতে অ্যালামনাই অফিসে বার্তা পাঠান। সদস্যদের ব্যক্তিগত নম্বর এখানে প্রকাশ করা হয় না।`}</Fi>
      <Fi style={{ '--fdl': '.2s' }}><TLink className="cbtn" to="/contact">বার্তা পাঠান</TLink></Fi>
    </section>

    {list.length > 1 && <nav className="pager">
      <TLink to={`/profile/${prev.id}`}><small>← আগের</small><b>{prev.name}</b></TLink>
      <TLink to={`/profile/${next.id}`}><small>পরের →</small><b>{next.name}</b></TLink>
    </nav>}
  </>;
}

export default function Profile() {
  const { id } = useParams();
  const { items: committee } = useContent('committee');
  const [list, setList] = useState(null);
  useEffect(() => {
    setList(null);
    (async () => {
      try {
        if (id === 'me') { const r = await myProfile(); const d = r && r.draft; setList(d ? [{ ...d, id: 'me', name: d.name || 'আমার নাম' }] : []); }
        else setList(await publicProfiles());
      } catch { setList([]); }
    })();
  }, [id]);
  const idx = list ? list.findIndex(p => p.id === id) : -1;
  const role = useMemo(() => { const c = committee.find(x => x.profileId === id); return c ? c.role : ''; }, [committee, id]);
  return (
    <Page name="profile" title={idx >= 0 ? list[idx].name : 'প্রোফাইল'} dark>
      {list === null ? <div className="notfound pwrap"><div><p style={{ color: 'var(--fg-dim)' }}>লোড হচ্ছে…</p></div></div>
        : idx < 0 ? <div className="notfound pwrap"><div><h1 className="grad" style={{ fontSize: 'clamp(40px,8vw,90px)' }}>প্রোফাইল পাওয়া যায়নি</h1><p style={{ margin: '16px 0 26px', color: 'var(--fg-dim)' }}>লিংকটি ঠিক আছে কিনা দেখুন।</p><TLink className="cbtn" to="/directory">ডিরেক্টরিতে ফিরুন</TLink></div></div>
        : <Body key={id} p={list[idx]} id={id} list={list} idx={idx} role={role} />}
    </Page>
  );
}
