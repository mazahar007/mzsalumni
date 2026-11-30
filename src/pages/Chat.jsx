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
    e.preventDefault(); const body = text.trim(); if (!body || busy) return;
    setBusy(true); setErr('');
    const { error } = await sb.from('chat_messages').insert({ member_id: user.id, sender: 'member', body });
    setBusy(false);
    if (error) { setErr('পাঠানো যায়নি, আবার চেষ্টা করুন।'); return; }
    setText(''); load();
  };
  return (
    <Page name="chat" title="কমিটিকে বার্তা">
      <main className="wrapc">
        <p><TLink to="/dashboard">← ড্যাশবোর্ড</TLink></p>
        <h1>কমিটিকে বার্তা</h1>
        <p className="note">আপনার প্রশ্ন বা সমস্যা লিখুন। কমিটির সদস্যরা এখানেই উত্তর দেবেন। শুধু আপনি আর কমিটি এটা দেখতে পায়।</p>
        <div className="log" ref={log} aria-live="polite">
          {msgs === null ? <p className="empty">লোড হচ্ছে…</p> : !msgs.length ? <p className="empty">এখনো কোনো বার্তা নেই। নিচে লিখে শুরু করুন।</p>
            : msgs.map(m => <div key={m.id} className={'bub ' + (m.sender === 'member' ? 'me' : 'them')}><small>{m.sender === 'member' ? 'আপনি' : (m.staff_name || 'কমিটি')} · {fmt(m.created_at)}</small>{m.body}</div>)}
        </div>
        <form className="send" onSubmit={send}>
          <textarea value={text} onChange={e => setText(e.target.value)} maxLength={2000} placeholder="আপনার বার্তা…" aria-label="বার্তা" onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send(e); }} />
          <button className="btn" disabled={busy || !text.trim()}>পাঠান</button>
        </form>
        {err && <p style={{ color: 'var(--brick)', marginTop: 8 }}>{err}</p>}
      </main>
    </Page>
  );
}
