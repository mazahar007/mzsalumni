import './Leaders.css';
import Page from '../components/Page.jsx';
import { PageHero, Reveal } from '../components/Fx.jsx';
import { TLink, Empty, Loading } from '../components/Bits.jsx';
import { useContent } from '../lib/content.js';
import { portrait } from '../lib/util.js';

export default function Leaders() {
  const { items, loading } = useContent('leader');
  return (
    <Page name="leaders" title="সাবেক নেতৃবৃন্দ">
      <PageHero crumb="সাবেক নেতৃবৃন্দ" title="যাঁদের হাত ধরে পথচলা">অ্যালামনাই পরিষদের বিভিন্ন মেয়াদের সভাপতি ও সাধারণ সম্পাদক।</PageHero>
      <main className="wrap sec">
        {loading ? <Loading /> : !items.length ? <Empty /> : <div className="terms">{items.map((l, i) => (
          <Reveal as="article" key={l.id} className={'term' + (i ? '' : ' now')}>
            <div className="t">{l.term}<small>{i ? 'মেয়াদ' : 'সর্বশেষ মেয়াদ'}</small></div>
            <div className="who"><img src={l.presidentPhoto || portrait(null, i)} alt="" /><div><b>{l.president}</b><span>সভাপতি</span></div></div>
            <div className="who"><img src={l.secretaryPhoto || portrait(null, i + 1)} alt="" /><div><b>{l.secretary}</b><span>সাধারণ সম্পাদক</span></div></div>
          </Reveal>))}</div>}
        <Reveal as="p" style={{ marginTop: 30 }}><TLink className="btn ghost" to="/alumni#committee">বর্তমান কমিটি দেখুন →</TLink></Reveal>
      </main>
    </Page>
  );
}
