import { TLink } from './Transition.jsx';

/** shown while the committee has not added anything of this kind yet */
export const Empty = ({ children = 'এখনো কিছু যোগ করা হয়নি। কমিটি শীঘ্রই হালনাগাদ করবে।' }) => (
  <p style={{ color: 'var(--muted)', padding: '40px 0', textAlign: 'center' }}>{children}</p>
);
export const Loading = () => <p style={{ color: 'var(--muted)', padding: '40px 0', textAlign: 'center' }}>লোড হচ্ছে…</p>;
export const FailNote = () => <p style={{ color: 'var(--brick)', padding: '10px 0' }}>তথ্য আনা যায়নি। পরে আবার চেষ্টা করুন।</p>;
export { TLink };
