import { useState } from 'react';
import './Contact.css';
import Page from '../components/Page.jsx';
import { PageHero, Reveal, Split } from '../components/Fx.jsx';
import { useSettings } from '../lib/content.js';
import { sb } from '../lib/supabase.js';

const Ic = {
  pin: <svg viewBox="0 0 24 24"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z" /><circle cx="12" cy="10" r="2.5" /></svg>,
  tel: <svg viewBox="0 0 24 24"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2Z" /></svg>,
  mail: <svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 6L2 7" /></svg>
};
function Copy({ text }) {
  const [ok, setOk] = useState(false);
  const click = () => { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => { setOk(true); setTimeout(() => setOk(false), 1600); }).catch(() => {}); };
  return <button className={'cpy' + (ok ? ' ok' : '')} onClick={click}>{ok ? 'কপি হয়েছে' : 'কপি করুন'}</button>;
}

export default function Contact() {
  const { settings } = useSettings(), c = settings.contact || {};
  const place = c.address || 'ময়মনসিংহ জিলা স্কুল, ময়মনসিংহ';
  const embed = c.map_embed || `https://www.google.com/maps?q=${encodeURIComponent(place)}&output=embed`;
  const link = c.map_link || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;
  const [f, setF] = useState({ name: '', batch: '', msg: '' }), [st, setSt] = useState('');
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const send = async e => {
    e.preventDefault(); setSt('sending');
    const { error } = await sb.from('contact_messages').insert({ name: f.name, batch: f.batch, message: f.msg });
    if (error) { setSt('error'); return; }
    setSt('sent'); setF({ name: '', batch: '', msg: '' });
  };
  return (
    <Page name="contact" title="যোগাযোগ">
      <PageHero crumb="যোগাযোগ" title="যোগাযোগ করুন">প্রশ্ন, পরামর্শ বা পুরনো ছবি পাঠাতে আমাদের লিখুন।</PageHero>
      <main className="wrap" style={{ paddingBottom: 100 }}>
        <div className="cgrid">
          <Reveal className="ccard"><div className="ic">{Ic.pin}</div><h3>ঠিকানা</h3><p>{c.address || <>ময়মনসিংহ জিলা স্কুল<br />ময়মনসিংহ, বাংলাদেশ</>}</p><a className="maplink" href={link} target="_blank" rel="noopener noreferrer">ম্যাপে দেখুন <span aria-hidden="true">↗</span></a></Reveal>
          <Reveal className="ccard"><div className="ic">{Ic.tel}</div><h3>ফোন</h3><p>{c.phone || 'শীঘ্রই যোগ হবে'}</p>{c.phone && <Copy text={c.phone} />}</Reveal>
          <Reveal className="ccard"><div className="ic">{Ic.mail}</div><h3>ইমেইল</h3><p>{c.email || 'শীঘ্রই যোগ হবে'}</p>{c.email && <Copy text={c.email} />}</Reveal>
        </div>
        <section className="sec two">
          <div>
            <Reveal className="eyebrow">বার্তা</Reveal>
            <Split className="title">আমাদের লিখুন</Split>
            <Reveal as="form" className="form" onSubmit={send}>
              <div className="field"><input id="c-name" placeholder=" " required value={f.name} onChange={set('name')} /><label htmlFor="c-name">আপনার নাম</label></div>
              <div className="field"><input id="c-batch" placeholder=" " value={f.batch} onChange={set('batch')} /><label htmlFor="c-batch">ব্যাচ (যেমন ১৯৯৫)</label></div>
              <div className="field"><textarea id="c-msg" placeholder=" " required value={f.msg} onChange={set('msg')}></textarea><label htmlFor="c-msg">বার্তা</label></div>
              <div><button className="btn" type="submit" disabled={st === 'sending'}>পাঠান →</button>{' '}
                {st === 'sent' && <span className="sent-msg" style={{ display: 'inline' }}>ধন্যবাদ! বার্তাটি জমা হয়েছে।</span>}
                {st === 'error' && <span style={{ color: 'var(--brick)' }}>পাঠানো যায়নি, পরে আবার চেষ্টা করুন।</span>}</div>
            </Reveal>
          </div>
          <Reveal variant="zoom" className="mapwrap">
            <div className="maphead" style={c.photo ? { backgroundImage: `url("${c.photo}")` } : undefined}><div><small>আমাদের স্কুল</small><h3>স্কুলে আসার পথ</h3></div></div>
            <iframe className="mapframe" title="ম্যাপ — ময়মনসিংহ জিলা স্কুল" loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen src={embed}></iframe>
            <div className="mapbar"><span>{c.address || 'ময়মনসিংহ জিলা স্কুল, ময়মনসিংহ'}</span><a className="btn" href={link} target="_blank" rel="noopener noreferrer">ম্যাপে খুলুন ↗</a></div>
          </Reveal>
        </section>
      </main>
    </Page>
  );
}
