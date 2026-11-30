import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './Chat.css';
import Page from '../components/Page.jsx';
import { TLink } from '../components/Transition.jsx';
import { useAuth } from '../lib/auth.jsx';
import { sb } from '../lib/supabase.js';

const fmt = t => new Date(t).toLocaleString('bn-BD', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export default function Chat() {
  const { user, ready, loggedIn } = useAuth(), nav = useNavigate();
  const [msgs, setMsgs] = useState(null), [text, setText] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const log = useRef();
  useEffect(() => { if (ready && !loggedIn) nav('/login?next=' + encodeURIComponent('/chat'), { replace: true }); }, [ready, loggedIn, nav]);

  const load = useCallback(async () => {
    if (!user) return;
    const { data, error } = await sb.from('chat_messages').select('id,sender,staff_name,body,created_at').eq('member_id', user.id).order('created_at', { ascending: true });
    if (!error) setMsgs(data || []); else if (msgs === null) setMsgs([]);
  }, [user]);                                                  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, [load]);
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [msgs && msgs.length]);

  const send = async e => {
    if (e.preventDefault) e.preventDefault(); const body = text.trim(); if (!body || busy) return;
    setBusy(true); setErr('');
    const { error } = await sb.from('chat_messages').insert({ member_id: user.id, sender: 'member', body });
    setBusy(false);
    if (error) { setErr('পাঠানো যায়নি, আবার চেষ্টা করুন।'); return; }
    setText(''); load();
  };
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
              : msgs.map(m => <div key={m.id} className={'bub ' + (m.sender === 'member' ? 'me' : 'them')}><small>{m.sender === 'member' ? 'আপনি' : (m.staff_name || 'কমিটি')} · {fmt(m.created_at)}</small>{m.body}</div>)}
          </div>
          {err && <p className="err">{err}</p>}
          <form className="send" onSubmit={send}>
            <textarea value={text} onChange={e => setText(e.target.value)} maxLength={2000} rows={1} placeholder="এখানে লিখুন…" aria-label="বার্তা" onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) send(e); }} />
            <button disabled={busy || !text.trim()} aria-label="পাঠান"><svg viewBox="0 0 24 24"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7Z" /></svg></button>
          </form>
          <p className="hint">Enter চাপলে পাঠাবে, নতুন লাইনে যেতে Shift+Enter।</p>
        </section>
      </main>
    </Page>
  );
}
