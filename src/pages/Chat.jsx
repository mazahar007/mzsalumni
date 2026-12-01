import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './Chat.css';
import Page from '../components/Page.jsx';
import ChatWindow from '../components/ChatWindow.jsx';
import { TLink } from '../components/Transition.jsx';
import { useAuth } from '../lib/auth.jsx';
import { sb } from '../lib/supabase.js';
import { STORAGE_BUCKET } from '../lib/config.js';

export default function Chat() {
  const { user, ready, loggedIn } = useAuth(), nav = useNavigate();
  const [msgs, setMsgs] = useState(null);
  useEffect(() => { if (ready && !loggedIn) nav('/login?next=' + encodeURIComponent('/chat'), { replace: true }); }, [ready, loggedIn, nav]);
  const load = useCallback(async () => {
    if (!user) return;
    const { data, error } = await sb.from('chat_messages').select('id,sender,staff_name,body,created_at,file_path,file_name,file_kind').eq('member_id', user.id).order('created_at', { ascending: true });
    if (!error) setMsgs((data || []).map(m => ({ ...m, mine: m.sender === 'member', name: m.staff_name || 'কমিটি' })));
    else setMsgs(old => old || []);
  }, [user]);
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, [load]);
  const send = async row => {
    const { error } = await sb.from('chat_messages').insert({ member_id: user.id, sender: 'member', ...row });
    if (error) throw error;
    load();
  };
  // unsend: the row is deleted, so it disappears for the committee too (they refresh within seconds)
  const unsend = async list => {
    const ids = list.map(m => m.id);
    const { error } = await sb.from('chat_messages').delete().in('id', ids);
    if (error) throw error;
    const files = list.filter(m => m.file_path && m.file_path.startsWith(user.id + '/')).map(m => m.file_path);
    if (files.length) sb.storage.from(STORAGE_BUCKET).remove(files).catch(() => {});
    setMsgs(old => (old || []).filter(x => !ids.includes(x.id)));
  };
  return (
    <Page name="chat" title="লাইভ চ্যাট">
      <main className="wrapc">
        <TLink className="back" to="/dashboard">← ড্যাশবোর্ড</TLink>
        <h1 className="ctitle">লাইভ চ্যাট</h1>
        <p className="note">কমিটির সাথে সরাসরি আলাপ করুন। শুধু আপনি আর কমিটি এই কথোপকথন দেখতে পায়।</p>
        <ChatWindow avatar="১৮৫৩" title="অ্যালামনাই কমিটি" subtitle="সাধারণত কয়েক ঘণ্টার মধ্যে উত্তর দেন" messages={msgs}
          emptyText="আলাপ শুরু করুন! প্রশ্ন, সমস্যা বা পরামর্শ, যা খুশি লিখুন।" onSend={send} onDeleteMany={unsend} />
      </main>
    </Page>
  );
}
