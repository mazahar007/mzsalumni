import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './Chat.css';
import Page from '../components/Page.jsx';
import { TLink } from '../components/Transition.jsx';
import { useAuth } from '../lib/auth.jsx';
import { sb } from '../lib/supabase.js';
import { STORAGE_BUCKET } from '../lib/config.js';
import { uploadFile } from '../lib/api.js';
import { shrink } from '../lib/util.js';

const fmt = t => new Date(t).toLocaleString('bn-BD', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export default function Chat() {
  const { user, ready, loggedIn } = useAuth(), nav = useNavigate();
  const [msgs, setMsgs] = useState(null), [file, setFile] = useState(null), [text, setText] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const log = useRef();
  useEffect(() => { if (ready && !loggedIn) nav('/login?next=' + encodeURIComponent('/chat'), { replace: true }); }, [ready, loggedIn, nav]);

  const load = useCallback(async () => {
    if (!user) return;
    const { data, error } = await sb.from('chat_messages').select('id,sender,staff_name,body,created_at,file_path,file_name,file_kind').eq('member_id', user.id).order('created_at', { ascending: true });
    if (!error) setMsgs(data || []); else if (msgs === null) setMsgs([]);
  }, [user]);                                                  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, [load]);
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [msgs && msgs.length]);

  const pick = e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(f.type)) { setErr('শুধু ছবি (JPG/PNG/WEBP) বা PDF দেওয়া যাবে।'); return; }
    if (f.size > 8 * 1024 * 1024) { setErr('ফাইলটি ৮ মেগাবাইটের বেশি বড়।'); return; }
    setErr(''); setFile(f);
  };
  const send = async e => {
    if (e.preventDefault) e.preventDefault();
    const body = text.trim(); if ((!body && !file) || busy) return;
    setBusy(true); setErr('');
    try {
      const row = { member_id: user.id, sender: 'member', body };
      if (file) {
        const isImg = file.type.startsWith('image/');
        const up = await uploadFile(isImg ? await shrink(file, 1600, .82) : file, 'chat');   // big photos are shrunk first
        Object.assign(row, { file_path: up.path, file_name: file.name.slice(0, 100), file_kind: isImg ? 'image' : 'file' });
        if (!body) row.body = isImg ? '📎 ছবি' : '📎 ফাইল';
      }
      const { error } = await sb.from('chat_messages').insert(row);
      if (error) throw error;
      setText(''); setFile(null); load();
    } catch (x) { setErr('পাঠানো যায়নি, আবার চেষ্টা করুন।'); }
    setBusy(false);
  };
  const fileUrl = p => sb.storage.from(STORAGE_BUCKET).getPublicUrl(p).data.publicUrl;
  return (
    <Page name="chat" title="লাইভ চ্যাট">
      <main className="wrapc">
        <TLink className="back" to="/dashboard">← ড্যাশবোর্ড</TLink>
        <h1 className="ctitle">লাইভ চ্যাট</h1>
        <p className="note">কমিটির সাথে সরাসরি আলাপ করুন। শুধু আপনি আর কমিটি এই কথোপকথন দেখতে পায়।</p>
        <section className="win">
          <div className="head"><div className="av">১৮৫৩</div><div><b>অ্যালামনাই কমিটি</b><small>সাধারণত কয়েক ঘণ্টার মধ্যে উত্তর দেন</small></div></div>
          <div className="log" ref={log} aria-live="polite">
            {msgs === null ? <p className="empty">লোড হচ্ছে…</p> : !msgs.length
              ? <p className="empty"><i>💬</i>আলাপ শুরু করুন! প্রশ্ন, সমস্যা বা পরামর্শ, যা খুশি লিখুন।</p>
              : msgs.map(m => <div key={m.id} className={'bub ' + (m.sender === 'member' ? 'me' : 'them')}><small>{m.sender === 'member' ? 'আপনি' : (m.staff_name || 'কমিটি')} · {fmt(m.created_at)}</small>{m.file_path && m.body.startsWith('📎') ? '' : m.body}{m.file_path && (m.file_kind === 'image'
                ? <a href={fileUrl(m.file_path)} target="_blank" rel="noopener noreferrer"><img className="att" src={fileUrl(m.file_path)} alt={m.file_name || 'ছবি'} loading="lazy" /></a>
                : <a className="fl" href={fileUrl(m.file_path)} target="_blank" rel="noopener noreferrer">📎 {m.file_name || 'ফাইল'}</a>)}</div>)}
          </div>
          {err && <p className="err">{err}</p>}
          {file && <div className="chip">{file.type.startsWith('image/') ? '🖼️' : '📎'} {file.name}<button type="button" onClick={() => setFile(null)} aria-label="সরান">×</button></div>}
          <form className="send" onSubmit={send}>
            <label className="clip" aria-label="ছবি বা ফাইল যোগ করুন" title="ছবি বা PDF"><svg viewBox="0 0 24 24"><path d="m21 11-9 9a5.5 5.5 0 0 1-8-8l9-9a3.7 3.7 0 0 1 5.3 5.3l-9 9a1.8 1.8 0 0 1-2.6-2.6l8.2-8.2" /></svg>
              <input type="file" hidden accept="image/jpeg,image/png,image/webp,application/pdf" onChange={pick} /></label>
            <textarea value={text} onChange={e => setText(e.target.value)} maxLength={2000} rows={1} placeholder="এখানে লিখুন…" aria-label="বার্তা" onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) send(e); }} />
            <button disabled={busy || (!text.trim() && !file)} aria-label="পাঠান"><svg viewBox="0 0 24 24"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7Z" /></svg></button>
          </form>
          <p className="hint">Enter চাপলে পাঠাবে, নতুন লাইনে যেতে Shift+Enter।</p>
        </section>
      </main>
    </Page>
  );
}
