import * as THREE from 'three';
import { bn } from '../util.js';

/* Everything in the hall that is drawn rather than modelled: lettering, floor inlay, carpet, paper. Colours = the site's own. */
const BRICK = '#9b3a2c', DARK = '#6b261d', CREAM = '#f4e9dc', PAPER = '#f8f3ee', INK = '#4a1c14', GOLD = '#c9975a';
const FONT = '"Noto Sans Bengali UI","Noto Sans Bengali","Kohinoor Bangla","Bangla Sangam MN","Nirmala UI",Vrinda,sans-serif';
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
export const texture = (c, aniso = 4) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; };
const text = (x, s, px, py, size, weight = 700, max = 1e4) => { x.font = `${weight} ${size}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; const w = x.measureText(s).width; if (w > max) x.font = `${weight} ${size * max / w}px ${FONT}`; x.fillText(s, px, py); };
export const fontsReady = () => (document.fonts ? Promise.race([Promise.all([600, 700].map(w => document.fonts.load(`${w} 40px "Noto Sans Bengali"`, 'ব্যাচ ১৯৫০'))), new Promise(r => setTimeout(r, 2500))]).catch(() => {}) : Promise.resolve());

/** floor of the hall, 17 x 17 m: a compass star in brick and stone round the school's founding year */
export function medallion(px) {
  const [c, x] = canvas(px, px), u = px / 17; x.translate(px / 2, px / 2);
  const ring = (r, f) => { x.beginPath(); x.arc(0, 0, r * u, 0, 7); x.fillStyle = f; x.fill(); };
  x.fillStyle = '#b9a18d'; x.fillRect(-px / 2, -px / 2, px, px);
  for (let i = -15; i < 15; i++) for (let j = -15; j < 15; j++) { const v = ((i * 73 + j * 151) % 17 + 17) % 17; x.fillStyle = `rgba(${v % 2 ? '70,40,28' : '255,244,230'},${.02 + v * .004})`; x.fillRect(i * .6 * u, j * .6 * u, .6 * u - 1.5, .6 * u - 1.5); }
  x.strokeStyle = 'rgba(70,40,28,.35)'; x.lineWidth = Math.max(1, u * .008); for (let i = -15; i <= 15; i++) { x.beginPath(); x.moveTo(i * .6 * u, -px); x.lineTo(i * .6 * u, px); x.moveTo(-px, i * .6 * u); x.lineTo(px, i * .6 * u); x.stroke(); }
  ring(5.2, DARK); ring(5.08, CREAM); ring(4.98, BRICK); ring(4.5, GOLD); ring(4.45, '#dcc7b2');
  x.fillStyle = 'rgba(244,233,220,.9)'; for (let i = 0; i < 48; i++) { x.save(); x.rotate(i * Math.PI / 24); x.beginPath(); x.moveTo(0, -4.94 * u); x.lineTo(.13 * u, -4.74 * u); x.lineTo(0, -4.54 * u); x.lineTo(-.13 * u, -4.74 * u); x.fill(); x.restore(); }
  const ray = (len, w, a, b, off) => { for (let i = 0; i < 8; i++) { x.save(); x.rotate(i * Math.PI / 4 + off); for (const s of [-1, 1]) { x.beginPath(); x.moveTo(0, -len * u); x.lineTo(s * w * u, -1.5 * u); x.lineTo(0, 0); x.fillStyle = s < 0 ? a : b; x.fill(); } x.restore(); } };
  ray(3.5, .42, '#b98f6c', '#caa789', Math.PI / 8); ray(4.35, .56, BRICK, DARK, 0);
  ring(1.62, GOLD); ring(1.57, CREAM); ring(1.5, BRICK);
  x.fillStyle = CREAM; for (let i = 0; i < 4; i++) { x.save(); x.rotate(i * Math.PI / 2); text(x, '১৮৫৩', 0, 1.2 * u, .38 * u); x.restore(); }
  return texture(c, 8);
}
/** two metres of the red runner; repeats along the wing */
export function carpet() {
  const [c, x] = canvas(512, 600), W = 512, H = 600; x.fillStyle = '#7d2419'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#5b1810'; x.fillRect(0, 0, 58, H); x.fillRect(W - 58, 0, 58, H); x.fillStyle = '#e3c39d'; for (const a of [10, 52, W - 14, W - 56]) x.fillRect(a, 0, 4, H);
  for (let y = 0; y < H; y += 40) for (const a of [33, W - 33]) { x.beginPath(); x.moveTo(a, y + 8); x.lineTo(a + 10, y + 20); x.lineTo(a, y + 32); x.lineTo(a - 10, y + 20); x.fill(); }
  x.translate(W / 2, H / 2); x.strokeStyle = '#e3c39d'; x.fillStyle = '#e3c39d'; x.lineWidth = 4;     // alpona flower
  for (let i = 0; i < 8; i++) { x.save(); x.rotate(i * Math.PI / 4); x.beginPath(); x.moveTo(0, -18); x.bezierCurveTo(34, -50, 26, -92, 0, -116); x.bezierCurveTo(-26, -92, -34, -50, 0, -18); x.stroke(); x.beginPath(); x.arc(0, -72, 7, 0, 7); x.fill(); x.rotate(Math.PI / 8); x.beginPath(); x.arc(0, -108, 6, 0, 7); x.fill(); x.restore(); }
  x.beginPath(); x.arc(0, 0, 13, 0, 7); x.fill(); x.beginPath(); x.arc(0, 0, 140, 0, 7); x.stroke();
  for (const s of [-1, 1]) { x.beginPath(); x.moveTo(0, s * 180); x.lineTo(60, s * 300); x.moveTo(0, s * 180); x.lineTo(-60, s * 300); x.stroke(); x.beginPath(); x.arc(0, s * 215, 7, 0, 7); x.fill(); }
  const t = texture(c, 8); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
/** one sheet with all batch plaques; cell(i) gives its uv box */
export function plaques(years, small) {
  const cols = 4, rows = 20, w = small ? 256 : 400, h = w * .16 | 0, [c, x] = canvas(cols * w, rows * h);
  years.forEach((y, i) => { const a = (i % cols) * w, b = Math.floor(i / cols) * h; x.fillStyle = CREAM; x.fillRect(a, b, w, h); x.strokeStyle = BRICK; x.lineWidth = w * .007; x.strokeRect(a + w * .015, b + w * .015, w * .97, h - w * .03); x.fillStyle = DARK; text(x, 'এসএসসি ব্যাচ ' + bn(y), a + w / 2, b + h * .53, h * .56); });
  return { map: texture(c), cell: i => [(i % cols) / cols, 1 - (Math.floor(i / cols) + 1) / rows, 1 / cols, 1 / rows] };
}
/** signboard above an archway, lettered like the one on the school gate */
export function sign(decade) {
  const [c, x] = canvas(1024, 200); x.fillStyle = PAPER; x.fillRect(0, 0, 1024, 200); x.fillStyle = GOLD; x.fillRect(0, 184, 1024, 6); x.fillStyle = BRICK; x.fillRect(0, 190, 1024, 10);
  x.fillStyle = INK; text(x, bn(decade) + '-এর দশক', 512, 98, 118, 700, 940); return texture(c);
}
export function numeral(decade) {
  const [c, x] = canvas(768, 640); x.fillStyle = BRICK; text(x, bn(decade), 384, 270, 300, 700, 740); x.fillStyle = DARK; x.fillRect(284, 430, 200, 5); text(x, 'এর দশক', 384, 520, 92, 600); return texture(c);
}
/** the sheet in an empty frame */
export function invite(future) {
  const [c, x] = canvas(1024, 768); const g = x.createLinearGradient(0, 0, 0, 768); g.addColorStop(0, '#fbf6f0'); g.addColorStop(1, '#efe2d5'); x.fillStyle = g; x.fillRect(0, 0, 1024, 768);
  x.strokeStyle = 'rgba(155,58,44,.55)'; x.lineWidth = 5; x.setLineDash([22, 16]); x.strokeRect(50, 50, 924, 668); x.setLineDash([]);
  x.strokeStyle = x.fillStyle = BRICK; x.lineWidth = 12; x.lineJoin = 'round';
  if (!future) { x.beginPath(); x.roundRect(422, 180, 180, 126, 18); x.stroke(); x.beginPath(); x.moveTo(470, 178); x.lineTo(486, 150); x.lineTo(538, 150); x.lineTo(554, 178); x.stroke(); x.beginPath(); x.arc(512, 243, 36, 0, 7); x.stroke(); }
  x.fillStyle = INK; text(x, future ? 'আগামীর ব্যাচের জন্য' : 'এই দেয়াল আপনার অপেক্ষায়', 512, future ? 350 : 415, 74, 700, 860);
  x.fillStyle = '#7a5a50'; text(x, future ? 'এই দেয়াল তাদের জন্য রাখা' : 'এই ব্যাচের ছবি এখনো নেই', 512, future ? 450 : 510, 46, 500, 820); if (!future) { x.fillStyle = BRICK; x.beginPath(); x.roundRect(352, 572, 320, 84, 42); x.fill(); x.fillStyle = '#fff'; text(x, 'ছবি পাঠান', 512, 616, 44, 600); }
  return texture(c, 8);
}
/** the school's hanging bell: a thick brass disc with worn lettering */
export function bellFace() {
  const [c, x] = canvas(512, 512); x.fillStyle = '#b98645'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${i % 3 ? '60,34,12' : '255,220,150'},${.03 + (i % 5) * .012})`; const a = i * 2.4, r = Math.sqrt(i / 900) * 256; x.beginPath(); x.arc(256 + r * Math.cos(a), 256 + r * Math.sin(a), 5 + i % 9, 0, 7); x.fill(); }
  x.strokeStyle = 'rgba(70,38,12,.7)'; x.lineWidth = 5; for (const r of [226, 128]) { x.beginPath(); x.arc(256, 256, r, 0, 7); x.stroke(); }
  x.fillStyle = 'rgba(66,34,10,.85)'; text(x, '১৮৫৩', 256, 262, 92);
  text(x, 'ময়মনসিংহ', 256, 86, 46, 700); text(x, 'জিলা স্কুল', 256, 430, 46, 700); return texture(c);
}
/** soft dark halo that a frame throws on the wall */
export function halo() {
  const [c, x] = canvas(128, 128); x.filter = 'blur(9px)'; x.fillStyle = '#000'; x.fillRect(22, 22, 84, 84);
  if (typeof x.filter !== 'string' || x.getImageData(20, 64, 1, 1).data[3] === 0) { x.clearRect(0, 0, 128, 128); for (let i = 0; i < 16; i++) { x.fillStyle = 'rgba(0,0,0,.1)'; x.fillRect(8 + i, 8 + i, 112 - 2 * i, 112 - 2 * i); } }     // Safari has no canvas blur
  return new THREE.CanvasTexture(c);
}
export function glow() { const [c, x] = canvas(64, 64), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,214,150,.75)'); g.addColorStop(.25, 'rgba(255,180,100,.28)'); g.addColorStop(1, 'rgba(255,150,80,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return texture(c); }
