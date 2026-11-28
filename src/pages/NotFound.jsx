import Page from '../components/Page.jsx';
import { TLink } from '../components/Transition.jsx';

export default function NotFound() {
  return (
    <Page name="notfound" title="পাতাটি পাওয়া যায়নি">
      <main className="wrap" style={{ padding: '200px 0 140px', textAlign: 'center' }}>
        <h1 style={{ fontSize: 'clamp(48px,10vw,120px)', color: 'var(--brick)', lineHeight: 1 }}>৪০৪</h1>
        <p style={{ margin: '16px 0 28px', color: 'var(--muted)' }}>এই ঠিকানায় কোনো পাতা নেই।</p>
        <TLink className="btn" to="/">হোমে ফিরুন</TLink>
      </main>
    </Page>
  );
}
