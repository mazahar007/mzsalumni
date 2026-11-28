// Things that rarely change. Everything the committee edits (notices, events, reports, committee,
// leaders, history, scholarship recipients, contact details) comes from the database instead.
export const PHOTO_CATS = ['ক্লাসরুম', 'খেলার মাঠ', 'বিদায় অনুষ্ঠান', 'পুনর্মিলনী', 'বিজ্ঞান মেলা', 'বার্ষিক ক্রীড়া', 'সাংস্কৃতিক সন্ধ্যা', 'শিক্ষা সফর'];

export const THIS_YEAR = new Date().getFullYear();
export const FIRST_YEAR = 1951;

// membership plans: the fee numbers can be changed in the admin panel → সেটিংস
export const MEMBERSHIP_PLANS = [
  { key: 'general', name: 'সাধারণ সদস্য', fee: '৫০০', per: 'প্রতি বছর', perks: ['ডিরেক্টরিতে প্রোফাইল', 'ইভেন্টের আমন্ত্রণ', 'ভোটাধিকার'] },
  { key: 'life', name: 'আজীবন সদস্য', fee: '১০,০০০', per: 'একবার', featured: true, perks: ['সাধারণ সদস্যের সব সুবিধা', 'আজীবন সদস্যপদ সনদ', 'বার্ষিক সভায় বিশেষ আসন', 'মেধাবৃত্তি তহবিলে অবদান'] },
  { key: 'donor', name: 'দাতা সদস্য', fee: '৫০,০০০+', per: 'একবার', perks: ['আজীবন সদস্যের সব সুবিধা', 'নিজের নামে বৃত্তি চালুর সুযোগ', 'বার্ষিক প্রতিবেদনে কৃতজ্ঞতা'] }
];

// shown when the committee has not added any history yet (only the confirmed facts)
export const DEFAULT_HISTORY = [
  { id: 'h-1853', year: 1853, title: 'বিদ্যালয়ের প্রতিষ্ঠা', text: 'ময়মনসিংহ জিলা স্কুলের যাত্রা শুরু। দেশের প্রাচীন শিক্ষাপ্রতিষ্ঠানগুলোর একটি।' },
  { id: 'h-now', year: new Date().getFullYear(), title: `${new Date().getFullYear() - 1853} বছরের পথচলা`, text: 'আজও এই প্রাঙ্গণ থেকে নতুন প্রজন্ম বেরিয়ে আসছে, আর প্রাক্তনরা ফিরে আসছেন অ্যালামনাই পরিবারে।' }
];

export const NAV = [
  { to: '/', label: 'হোম', key: 'index', skip: true },
  { label: 'পরিচিতি', items: [
    { to: '/alumni', label: 'আমাদের সম্পর্কে', key: 'alumni' },
    { to: '/history', label: 'স্কুলের ইতিহাস', key: 'history' },
    { to: '/alumni#committee', label: 'কার্যনির্বাহী কমিটি', key: 'committee' },
    { to: '/leaders', label: 'সাবেক নেতৃবৃন্দ', key: 'leaders' }] },
  { label: 'কার্যক্রম', items: [
    { to: '/scholarship', label: 'মেধাবৃত্তি', key: 'scholarship' },
    { to: '/membership', label: 'সদস্যপদ', key: 'membership' },
    { to: '/reports', label: 'প্রতিবেদন', key: 'reports' }] },
  { to: '/directory', label: 'ডিরেক্টরি', key: 'directory' },
  { to: '/events', label: 'ইভেন্ট', key: 'events' },
  { to: '/notice', label: 'নোটিশ', key: 'notice' },
  { label: 'গ্যালারি', items: [
    { to: '/gallery', label: 'স্মৃতির সুড়ঙ্গ', key: 'gallery' },
    { to: '/upload', label: 'ছবি পাঠান', key: 'upload' }] },
  { to: '/contact', label: 'যোগাযোগ', key: 'contact' }
];
export const FLAT_NAV = NAV.flatMap(n => (n.items ? n.items : [n]));
