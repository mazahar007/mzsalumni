import { useMemo, useState } from 'react';
import './Reports.css';
import Page from '../components/Page.jsx';
import { PageHero, Reveal } from '../components/Fx.jsx';
import { Empty, Loading } from '../components/Bits.jsx';
import { useContent } from '../lib/content.js';
import { bn } from '../lib/util.js';

export default function Reports() {
  const { items, loading } = useContent('report');
  const [t, setT] = useState('সব'), [y, setY] = useState('');
  const types = useMemo(() => ['সব', ...new Set(items.map(r => r.type))], [items]);
  const years = useMemo(() => [...new Set(items.map(r => String(r.year)))].sort().reverse(), [items]);
  const shown = items.filter(r => (t === 'সব' || r.type === t) && (!y || String(r.year) === y));
  return (
    <Page name="reports" title="প্রতিবেদন">
      <PageHero crumb="প্রতিবেদন" title="স্বচ্ছতার হিসাব">অ্যালামনাই পরিষদের বার্ষিক কার্যক্রম, আয়-ব্যয় আর মেধাবৃত্তির প্রতিবেদন।</PageHero>
      <main className="wrap sec">
        {loading ? <Loading /> : !items.length ? <Empty /> : <>
          <Reveal className="tools"><div className="chips">{types.map(x => <button key={x} className={'chip' + (x === t ? ' on' : '')} onClick={() => setT(x)}>{x}</button>)}</div>
            <label><span className="sr" style={{ position: 'absolute', left: -9999 }}>বছর</span>
              <select className="sel" value={y} onChange={e => setY(e.target.value)}><option value="">সব বছর</option>{years.map(v => <option key={v} value={v}>{bn(v)}</option>)}</select></label></Reveal>
          <div className="rlist">{shown.map(r => (
            <Reveal as="article" className="rep" key={r.id}><span className="doc">PDF</span><div><h3>{r.title}</h3><p>{r.type} · {bn(r.year)}</p></div>
              {r.file ? <a className="get" href={r.file} target="_blank" rel="noopener noreferrer">খুলুন ↗</a> : <span className="get">শীঘ্রই আসছে</span>}</Reveal>))}</div></>}
      </main>
    </Page>
  );
}
