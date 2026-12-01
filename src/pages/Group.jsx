import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './Chat.css';
import Page from '../components/Page.jsx';
import ChatWindow from '../components/ChatWindow.jsx';
import { TLink } from '../components/Transition.jsx';
import { useAuth } from '../lib/auth.jsx';
import { sb } from '../lib/supabase.js';
import { STORAGE_BUCKET } from '../lib/config.js';
import { bn } from '../lib/util.js';

export default function Group() {
  const { user, ready, loggedIn } = useAuth(), nav = useNavigate();
  const [batch, setBatch] = useState(undefined), [msgs, setMsgs] = useState(null), names = useRef({});
  useEffect(() => { if (ready && !loggedIn) nav('/login?next=' + encodeURIComponent('/group'), { replace: true }); }, [ready, loggedIn, nav]);

  // the batch comes from the committee-approved copy of my profile (the database enforces it too)
  useEffect(() => {
    if (!user) return;
    sb.from('profiles').select('status,published').eq('id', user.id).limit(1).then(({ data }) => {
      const r = data && data[0], b = r && r.status === 'approved' && r.published ? +r.published.batch : 0;
      setBatch(b >= 1940 ? b : 0);
    });
  }, [user]);

  const load = useCallback(async () => {
    if (!batch) return;
    const { data, error } = await sb.from('group_messages').select('id,member_id,staff_name,body,created_at,file_path,file_name,file_kind').eq('batch', batch).order('created_at', { ascending: false }).limit(200);
    if (error) { setMsgs(old => old || []); return; }
    const rows = (data || []).reverse();
    const need = [...new Set(rows.map(r => r.member_id).filter(id => id && !names.current[id]))];
    if (need.length) {
      const { data: ps } = await sb.from('public_profiles').select('id,profile').in('id', need);
      (ps || []).forEach(p => { names.current[p.id] = (p.profile && p.profile.name) || 'সদস্য'; });
    }
    setMsgs(rows.map(r => ({ ...r, mine: r.member_id === user.id, name: r.member_id ? (names.current[r.member_id] || 'সদস্য') : (r.staff_name || 'কমিটি') + ' (কমিটি)' })));
  }, [batch, user]);
  useEffect(() => { load(); const t = setInterval(load, 6000); return () => clearInterval(t); }, [load]);
  const send = async row => {
    const { error } = await sb.from('group_messages').insert({ batch, member_id: user.id, ...row });
    if (error) throw error;
    load();
  };
  // unsend: the message disappears for the whole group (others see it vanish within a few seconds)
  const unsend = async list => {
    const ids = list.map(m => m.id);
    const { error } = await sb.from('group_messages').delete().in('id', ids);
    if (error) throw error;
    const files = list.filter(m => m.file_path && m.file_path.startsWith(user.id + '/')).map(m => m.file_path);
    if (files.length) sb.storage.from(STORAGE_BUCKET).remove(files).catch(() => {});
    setMsgs(old => (old || []).filter(x => !ids.includes(x.id)));
  };
  return (
    <Page name="chat" title="ব্যাচ গ্রুপ চ্যাট">
      <main className="wrapc">
        <TLink className="back" to="/dashboard">← ড্যাশবোর্ড</TLink>
        <h1 className="ctitle">ব্যাচ গ্রুপ চ্যাট</h1>
        {batch === undefined ? <p className="note">লোড হচ্ছে…</p> : !batch
          ? <div className="win" style={{ padding: 32 }}><p style={{ margin: 0, lineHeight: 1.8 }}>ব্যাচের গ্রুপ চ্যাট <b>প্রোফাইল অনুমোদনের পর</b> চালু হবে। আপনার প্রোফাইলে নাম ও ব্যাচ পূরণ করে "অনুমোদনের জন্য জমা দিন", কমিটি অনুমোদন দিলেই আপনার ব্যাচের গ্রুপে ঢুকতে পারবেন।</p>
              <p style={{ marginTop: 18 }}><TLink className="btn light" to="/dashboard">ড্যাশবোর্ডে যান →</TLink></p></div>
          : <>
            <p className="note">শুধু ব্যাচ {bn(batch)}-এর অনুমোদিত সদস্যরা এই গ্রুপ দেখতে ও এখানে লিখতে পারেন।</p>
            <ChatWindow avatar={bn(batch % 100)} title={`ব্যাচ ${bn(batch)} গ্রুপ`} subtitle="শুধু আপনার ব্যাচের বন্ধুরা" messages={msgs} showNames
              emptyText="গ্রুপে এখনো কেউ লেখেনি। বন্ধুদের সালাম দিয়ে শুরু করুন!" placeholder="বন্ধুদের লিখুন…" onSend={send} onDeleteMany={unsend} />
          </>}
      </main>
    </Page>
  );
}
