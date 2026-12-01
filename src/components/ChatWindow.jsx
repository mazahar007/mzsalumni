import { useEffect, useRef, useState } from 'react';
import { sb } from '../lib/supabase.js';
import { STORAGE_BUCKET } from '../lib/config.js';
import { uploadFile } from '../lib/api.js';
import { shrink } from '../lib/util.js';

const fmt = t => new Date(t).toLocaleString('bn-BD', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const fileUrl = p => sb.storage.from(STORAGE_BUCKET).getPublicUrl(p).data.publicUrl;

/** the dark messenger window shared by the committee chat and the batch group chat.
 *  messages: [{ id, mine, name, body, created_at, file_path, file_name, file_kind }]
 *  onSend({ body, file_path?, file_name?, file_kind? }) → promise (reject = failed) */
export default function ChatWindow({ avatar, title, subtitle, messages, emptyText, placeholder = 'এখানে লিখুন…', onSend, onDeleteMany, showNames = false }) {
  const [sel, setSel] = useState(() => new Set()), [delBusy, setDelBusy] = useState(false);
  const [text, setText] = useState(''), [file, setFile] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const log = useRef();
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [messages && messages.length]);

  const pick = e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(f.type)) { setErr('শুধু ছবি (JPG/PNG/WEBP) বা PDF দেওয়া যাবে।'); return; }
    if (f.size > 8 * 1024 * 1024) { setErr('ফাইলটি ৮ মেগাবাইটের বেশি বড়।'); return; }
    setErr(''); setFile(f);
  };
  // click one of your messages → select mode: tick as many as you like, then unsend them all at once (removed for both sides)
  const mode = sel.size > 0, mine = (messages || []).filter(m => m.mine);
  const toggle = m => setSel(old => { const n = new Set(old); if (n.has(m.id)) n.delete(m.id); else n.add(m.id); return n; });
  const unsend = async () => {
    setDelBusy(true); setErr('');
    try { await onDeleteMany(mine.filter(m => sel.has(m.id))); setSel(new Set()); } catch (x) { setErr('মুছে ফেলা যায়নি, আবার চেষ্টা করুন।'); }
    setDelBusy(false);
  };
  const send = async e => {
    if (e.preventDefault) e.preventDefault();
    const body = text.trim(); if ((!body && !file) || busy) return;
    setBusy(true); setErr('');
    try {
      const row = { body };
      if (file) {
        const isImg = file.type.startsWith('image/');
        const up = await uploadFile(isImg ? await shrink(file, 1600, .82) : file, 'chat');   // big photos are shrunk first
        Object.assign(row, { file_path: up.path, file_name: file.name.slice(0, 100), file_kind: isImg ? 'image' : 'file' });
        if (!body) row.body = isImg ? '📎 ছবি' : '📎 ফাইল';
      }
      await onSend(row);
      setText(''); setFile(null);
    } catch (x) { setErr('পাঠানো যায়নি, আবার চেষ্টা করুন।'); }
    setBusy(false);
  };
  return (
    <section className="win">
      <div className="head"><div className="av">{avatar}</div><div><b>{title}</b><small>{subtitle}</small></div></div>
      <div className="log" ref={log} aria-live="polite">
        {messages === null ? <p className="empty">লোড হচ্ছে…</p> : !messages.length ? <p className="empty"><i>💬</i>{emptyText}</p>
          : messages.map(m => (
            <div key={m.id} className={'mrow' + (m.mine ? ' mine' : '')}>
              {onDeleteMany && <label className={'chk' + (mode && m.mine ? ' on' : '')} aria-hidden={!(mode && m.mine)}><input type="checkbox" tabIndex={mode && m.mine ? 0 : -1} checked={sel.has(m.id)} disabled={!m.mine} onChange={() => toggle(m)} aria-label="বার্তা নির্বাচন" /><i></i></label>}
              <div className={'bub ' + (m.mine ? 'me' : 'them') + (sel.has(m.id) ? ' sel' : '') + (onDeleteMany && m.mine ? ' can' : '')}
                onClick={e => { if (onDeleteMany && m.mine && !e.target.closest('a,button,label')) toggle(m); }}>
                <small>{m.mine ? 'আপনি' : m.name}{' · '}{fmt(m.created_at)}</small>
                {m.file_path && m.body.startsWith('📎') ? '' : m.body}
                {m.file_path && (m.file_kind === 'image'
                  ? <a href={fileUrl(m.file_path)} target="_blank" rel="noopener noreferrer"><img className="att" src={fileUrl(m.file_path)} alt={m.file_name || 'ছবি'} loading="lazy" /></a>
                  : <a className="fl" href={fileUrl(m.file_path)} target="_blank" rel="noopener noreferrer">📎 {m.file_name || 'ফাইল'}</a>)}
              </div>
            </div>))}
      </div>
      {mode && <div className="selbar"><b>{sel.size}টি নির্বাচিত</b>
        <button type="button" onClick={() => setSel(new Set(mine.map(m => m.id)))}>সব নির্বাচন</button>
        <button type="button" onClick={() => setSel(new Set())}>বাতিল</button>
        <button type="button" className="unsend" disabled={delBusy} onClick={unsend}>🗑 আনসেন্ড ({sel.size})</button></div>}
      {err && <p className="err">{err}</p>}
      {file && <div className="chip">{file.type.startsWith('image/') ? '🖼️' : '📎'} {file.name}<button type="button" onClick={() => setFile(null)} aria-label="সরান">×</button></div>}
      <form className="send" onSubmit={send}>
        <label className="clip" aria-label="ছবি বা ফাইল যোগ করুন" title="ছবি বা PDF"><svg viewBox="0 0 24 24"><path d="m21 11-9 9a5.5 5.5 0 0 1-8-8l9-9a3.7 3.7 0 0 1 5.3 5.3l-9 9a1.8 1.8 0 0 1-2.6-2.6l8.2-8.2" /></svg>
          <input type="file" hidden accept="image/jpeg,image/png,image/webp,application/pdf" onChange={pick} /></label>
        <textarea value={text} onChange={e => setText(e.target.value)} maxLength={2000} rows={1} placeholder={placeholder} aria-label="বার্তা" onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) send(e); }} />
        <button disabled={busy || (!text.trim() && !file)} aria-label="পাঠান"><svg viewBox="0 0 24 24"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7Z" /></svg></button>
      </form>
      <p className="hint">{onDeleteMany ? 'নিজের বার্তায় ক্লিক করে এক বা একাধিক বার্তা আনসেন্ড করা যায়। ' : ''}Enter চাপলে পাঠাবে, নতুন লাইনে যেতে Shift+Enter।</p>
    </section>
  );
}
