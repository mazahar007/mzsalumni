import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './Register.css';
import Page from '../components/Page.jsx';
import { PageHero, Reveal, Split } from '../components/Fx.jsx';
import { TLink } from '../components/Bits.jsx';
import { sendCode } from '../lib/api.js';
import { bn } from '../lib/util.js';

const YEARS = Array.from({ length: 2025 - 1940 + 1 }, (_, i) => 2025 - i);
const STEPS = ['আপনার নাম ও ব্যাচ', 'যোগাযোগের তথ্য', 'পেশা ও শহর'];

export default function Register() {
  const nav = useNavigate();
  const [f, setF] = useState({ name: '', batch: '', phone: '', email: '', prof: '', city: '' });
  const [step, setStep] = useState(0), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const focus = s => () => setStep(s);
  const submit = async e => {
    e.preventDefault(); setBusy(true); setErr('');
    const data = { name: f.name.trim(), batch: +f.batch, phone: f.phone.trim(), email: f.email.trim().toLowerCase(), prof: f.prof.trim(), city: f.city.trim() };
    try {
      await sendCode(data.email, true, '/dashboard#welcome');
      const raw = JSON.stringify(data);
      try { sessionStorage.setItem('mzs.reg', raw); localStorage.setItem('mzs.reg', raw); } catch { /* ignore */ }   // the email link may open in a new tab
      nav(`/login?to=${encodeURIComponent(data.email)}&next=${encodeURIComponent('/dashboard#welcome')}`);
    } catch (x) { setErr('কোড পাঠানো যায়নি: ' + x.message); setBusy(false); }
  };
  return (
    <Page name="register" title="নিবন্ধন">
      <PageHero crumb="নিবন্ধন" title="পরিবারের অংশ হোন">ফর্মটি পূরণ করুন। আপনার নাম ডিরেক্টরিতে যুক্ত হবে এবং সব ইভেন্টের খবর পাবেন।</PageHero>
      <main className="wrap sec" style={{ paddingTop: 0 }}>
        <div className="reg">
          <div style={{ paddingTop: 'clamp(40px,6vw,80px)' }}>
            <Reveal className="eyebrow">তিন ধাপ</Reveal><Split className="title">নিবন্ধন যেভাবে হয়</Split>
            <ol className="steps">{STEPS.map((t, i) => <li key={t} className={i === step ? 'on' : i < step ? 'done' : ''}>{t}</li>)}</ol>
            <Reveal as="p" className="lead" style={{ marginTop: 20 }}>আপনার ফোন নম্বর ও ইমেইল ডিরেক্টরিতে প্রকাশ করা হবে না।</Reveal>
            <Reveal as="p" style={{ marginTop: 14 }}>আগে নিবন্ধন করেছেন? <TLink to="/login" style={{ color: 'var(--brick)', fontWeight: 600 }}>লগইন করুন →</TLink></Reveal>
          </div>
          <Reveal as="form" className="form" onSubmit={submit}>
            <div className="field full"><input id="f-name" placeholder=" " required autoComplete="name" value={f.name} onChange={set('name')} onFocus={focus(0)} /><label htmlFor="f-name">পুরো নাম</label></div>
            <div className="field"><select id="f-batch" required value={f.batch} onChange={set('batch')} onFocus={focus(0)}><option value="" disabled hidden></option>{YEARS.map(y => <option key={y} value={y}>{bn(y)}</option>)}</select><label htmlFor="f-batch">এসএসসি ব্যাচ</label></div>
            <div className="field"><input id="f-phone" type="tel" placeholder=" " required autoComplete="tel" value={f.phone} onChange={set('phone')} onFocus={focus(1)} /><label htmlFor="f-phone">মোবাইল নম্বর</label></div>
            <div className="field full"><input id="f-email" type="email" placeholder=" " required autoComplete="email" value={f.email} onChange={set('email')} onFocus={focus(1)} /><label htmlFor="f-email">ইমেইল (লগইনের কোড এখানে যাবে)</label></div>
            <div className="field"><input id="f-prof" placeholder=" " value={f.prof} onChange={set('prof')} onFocus={focus(2)} /><label htmlFor="f-prof">পেশা</label></div>
            <div className="field"><input id="f-city" placeholder=" " value={f.city} onChange={set('city')} onFocus={focus(2)} /><label htmlFor="f-city">বর্তমান শহর</label></div>
            <button className="btn full" type="submit" disabled={busy}>{busy ? 'কোড পাঠানো হচ্ছে…' : 'নিবন্ধন সম্পন্ন করুন →'}</button>
            {err && <p className="full" role="alert" style={{ color: 'var(--brick)' }}>{err}</p>}
          </Reveal>
        </div>
      </main>
    </Page>
  );
}
