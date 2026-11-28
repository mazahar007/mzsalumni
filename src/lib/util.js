export const bn = n => String(n).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[d]);
export const toDigits = s => String(s).replace(/[০-৯]/g, d => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/\D/g, '');
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const seg = (p, a, b) => clamp((p - a) / (b - a));
export const ease = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOut = t => 1 - Math.pow(1 - t, 3);
export const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export const finePointer = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer:fine)').matches;

export const BN_MONTHS = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
/** "2026-11-20" or an ISO date-time → { d: "২০", m: "নভেম্বর", y: "২০২৬" } (date-only strings are read as local dates) */
export function dateParts(v) {
  if (!v) return { d: '', m: '', y: '' };
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(v);
  if (isNaN(d)) return { d: '', m: '', y: '' };
  return { d: bn(String(d.getDate()).padStart(2, '0')), m: BN_MONTHS[d.getMonth()], y: bn(d.getFullYear()) };
}

/** drawn placeholder portrait (used until a member adds a real photo) */
export function portrait(p, tone = 0) {
  if (p && (p.photo || p.avatar)) return p.photo || p.avatar;
  const hues = [['#d98c78', '#9b3a2c', '#5a1f17'], ['#e0a58a', '#a8492f', '#5e2416'], ['#cf8f86', '#8f3a33', '#4f1c19']];
  const [a, b, c] = hues[(tone || 0) % hues.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 480"><defs>
      <linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>
      <radialGradient id="h" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
      <path d="M40 480 C40 360 110 318 200 318 C290 318 360 360 360 480 Z" fill="url(#g)"/>
      <rect x="168" y="250" width="64" height="90" rx="28" fill="${b}"/>
      <ellipse cx="200" cy="190" rx="84" ry="100" fill="url(#g)"/>
      <ellipse cx="200" cy="190" rx="84" ry="100" fill="url(#h)"/>
      <path d="M150 400 L200 470 L250 400" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="6"/></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

export const loadImg = src => new Promise((res, rej) => {
  const im = new Image();
  if (/^https?:/.test(src)) im.crossOrigin = 'anonymous';
  im.onload = () => res(im); im.onerror = rej; im.src = src;
});
/** read a File and return a JPEG data URL no larger than `max` px */
export const shrink = (file, max, q = .85) => new Promise((res, rej) => {
  const r = new FileReader();
  r.onload = () => loadImg(r.result).then(im => {
    const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas');
    c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', q));
  }, rej);
  r.onerror = rej; r.readAsDataURL(file);
});
