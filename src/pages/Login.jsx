import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import './Login.css';
import Page from '../components/Page.jsx';
import { Reveal, Split } from '../components/Fx.jsx';
import { TLink } from '../components/Transition.jsx';
import { sendCode, verifyCode, finishLogin, safeNext } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { bn, toDigits } from '../lib/util.js';

const N = 6;
const fromLink = () => /[#&](access_token|error_description)=|[?&]code=/.test(location.href);

export default function Login() {
  const [Q] = useSearchParams(), nav = useNavigate(), { session, ready } = useAuth();
  const next = safeNext(Q.get('next'));
  const [email, setEmail] = useState(Q.get('to') || ''), [s2, setS2] = useState(!!Q.get('to'));
  const [digits, setDigits] = useState(Array(N).fill('')), [m1, setM1] = useState(null), [m2, setM2] = useState(''), [busy, setBusy] = useState(false), [shake, setShake] = useState('');
  const [linking, setLinking] = useState(fromLink()), [linkMsg, setLinkMsg] = useState('');
  const boxes = useRef([]);
  const shakeIt = k => { setShake(''); requestAnimationFrame(() => setShake(k)); };

  const done = async () => {
    try { await finishLogin(); } catch (e) { console.warn(e); }
    nav(next || '/dashboard');
  };
  // arrived from the link in the email: the client has already read the session from the address
  useEffect(() => {
    if (!linking || !ready) return;
    const err = new URLSearchParams(location.hash.slice(1)).get('error_description');
    if (err) { setLinking(false); setLinkMsg('লিংকের মেয়াদ শেষ বা আগে ব্যবহার হয়েছে। ঠিকানা লিখে আবার চেষ্টা করুন।'); setM1(err); history.replaceState(null, '', location.pathname + location.search); return; }
    if (session) done();
    else { const t = setTimeout(() => { setLinking(false); setLinkMsg('লিংকের মেয়াদ শেষ বা আগে ব্যবহার হয়েছে। ঠিকানা লিখে আবার চেষ্টা করুন।'); }, 3000); return () => clearTimeout(t); }
  }, [linking, ready, session]);                              // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (s2) setTimeout(() => boxes.current[0]?.focus(), 100); }, [s2]);

  const send = async e => {
    e.preventDefault(); setBusy(true); setM1(null);
    try { await sendCode(email.trim().toLowerCase(), false, next); setS2(true); }
    catch (x) { setM1(/signups? not allowed|not found|Signups/i.test(x.message) ? 'unreg' : 'কোড পাঠানো যায়নি: ' + x.message); shakeIt('f1'); }
    setBusy(false);
  };
  const type = i => e => {
    const v = toDigits(e.target.value).slice(-1), d = [...digits]; d[i] = v; setDigits(d);
    if (v && i < N - 1) boxes.current[i + 1].focus();
  };
  const key = i => e => { if (e.key === 'Backspace' && !digits[i] && i > 0) boxes.current[i - 1].focus(); };
  const paste = e => { const t = toDigits(e.clipboardData.getData('text')).slice(0, N); if (!t) return; e.preventDefault(); setDigits(Array.from({ length: N }, (_, i) => t[i] || '')); };
  const verify = async e => {
    e.preventDefault(); const code = digits.join('');
    if (code.length < N) { setM2(`${bn(N)} অঙ্কের কোড লিখুন।`); shakeIt('otp'); return; }
    setBusy(true); setM2('');
    try { await verifyCode(email.trim().toLowerCase(), code); await done(); }
    catch (x) { setM2(/expired|invalid|Token/i.test(x.message) ? 'কোড ভুল বা মেয়াদ শেষ। আবার চেষ্টা করুন।' : x.message); shakeIt('otp'); setBusy(false); }
  };
  return (
    <Page name="login" title="লগইন">
      <main className="auth">
        <div className="art"><Reveal as="p" className="q">“আবার ফিরে এসো তোমার স্কুলে।”<small>ময়মনসিংহ জিলা স্কুল অ্যালামনাই · ১৮৫৩</small></Reveal></div>
        <div className="box">
          <div className={'card' + (s2 ? ' s2' : '')} id="card">
            <div className="step1">
              <Reveal className="eyebrow">সদস্য লগইন</Reveal>
              <Split as="h1">আবার স্বাগতম</Split>
              <Reveal as="p">{linking ? 'লগইন হচ্ছে, একটু অপেক্ষা করুন…' : linkMsg || 'নিবন্ধনের সময় দেওয়া ইমেইল ঠিকানা লিখুন। আমরা সেখানে একটা কোড ও লিংক পাঠাব।'}</Reveal>
              {next.startsWith('/upload') && <p className="demo" style={{ background: '#eef4ff', color: '#2d5aa8' }}>গ্যালারিতে ছবি পাঠাতে লগইন করতে হবে।</p>}
              {!linking && <Reveal as="form" className={shake === 'f1' ? 'shake' : ''} onSubmit={send}>
                <div className="field"><input id="phone" type="email" inputMode="email" placeholder=" " autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /><label htmlFor="phone">ইমেইল ঠিকানা</label></div>
                <button className="btn w" type="submit" disabled={busy}>{busy ? 'পাঠানো হচ্ছে…' : 'কোড পাঠান →'}</button>
                <div className="msg" role="alert">{m1 === 'unreg' ? <>এই ঠিকানায় কোনো নিবন্ধন পাওয়া যায়নি। <TLink to="/register">নিবন্ধন করুন</TLink></> : m1}</div>
              </Reveal>}
            </div>
            <div className="step2">
              <div className="eyebrow">যাচাই</div>
              <h1>কোডটি লিখুন</h1>
              <p>{email}-এ একটা ইমেইল পাঠানো হয়েছে। ইমেইলের লিংকে ক্লিক করুন, অথবা ইমেইলে কোড থাকলে নিচে লিখুন।</p>
              <form onSubmit={verify}>
                <div className={'otp' + (shake === 'otp' ? ' shake' : '')} onPaste={paste}>{digits.map((d, i) => <input key={i} ref={el => (boxes.current[i] = el)} inputMode="numeric" maxLength={1} aria-label="কোডের অঙ্ক" value={d} onChange={type(i)} onKeyDown={key(i)} />)}</div>
                <button className="btn w" type="submit" disabled={busy}>{busy ? 'যাচাই হচ্ছে…' : 'লগইন করুন'}</button>
                <div className="msg" role="alert">{m2}</div>
              </form>
              <p className="alt"><a href="#" onClick={e => { e.preventDefault(); setS2(false); }}>← ইমেইল বদলান</a></p>
            </div>
            <p className="alt">এখনো সদস্য নন? <TLink to="/register">নিবন্ধন করুন →</TLink></p>
          </div>
        </div>
      </main>
    </Page>
  );
}
