/* Floor plan of the memory hall (metres). Eight identical wings leave an octagonal hall; wing 0 is straight ahead and the
   decades run clockwise. Inside a wing: lx = sideways (right is +), ly = distance from the middle of the hall. */
export const AP = 8, AW = 1.6, Y0 = 8.6, BAY = 4, BAYS = 5, WH = 2.7, Y1 = Y0 + 1 + BAY * BAYS + 1;
export const EYE = 1.62, STEP = Math.PI / 4;
export const angleOf = i => -i * STEP;                                    // yaw that looks into wing i
const mod = (a, n) => ((a % n) + n) % n;

export const toWorld = (i, lx, ly) => { const a = angleOf(i), c = Math.cos(a), s = Math.sin(a); return [lx * c - ly * s, -lx * s - ly * c]; };
export const toLocal = (i, x, z) => { const a = angleOf(i), c = Math.cos(a), s = Math.sin(a); return [x * c - z * s, -(x * s + z * c)]; };
export const wingAt = (x, z) => mod(Math.round(Math.atan2(x, -z) / STEP), 8);
export const inWing = (x, z) => { const i = wingAt(x, z), [, ly] = toLocal(i, x, z); return ly > AP ? i : -1; };
export const bayY = b => Y0 + 1 + (b + .5) * BAY;

const benches = [bayY(1), bayY(3)];
function free(lx, ly) {
  const ax = Math.abs(lx);
  if (ly < AP - .5) return Math.hypot(lx, ly) > 1.2;                     // hall, minus the bell
  if (ly < Y0 + .4) return ax < AW - .3;                                 // archway
  return ax < WH - .5 && ly < Y1 - .5 && !benches.some(y => ax < .52 && Math.abs(ly - y) < 1.05);
}
export const isFree = (x, z) => free(...toLocal(wingAt(x, z), x, z));
/** move from (x,z) by (dx,dz), sliding along walls, benches and the bell */
export function slide(x, z, dx, dz) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .12)); dx /= n; dz /= n;
  for (let k = 0; k < n; k++) {
    if (isFree(x + dx, z + dz)) { x += dx; z += dz; continue; }
    const r = Math.hypot(x, z);
    if (r < 1.6) { const tx = -z / r, tz = x / r, d = dx * tx + dz * tz, a = x + tx * d, b = z + tz * d, q = Math.max(1.22, Math.hypot(a, b)) / Math.hypot(a, b); if (isFree(a * q, b * q)) { x = a * q; z = b * q; } continue; }
    const i = wingAt(x, z), [lx, ly] = toLocal(i, x, z), [mx, my] = toLocal(i, x + dx, z + dz);
    const t = free(mx, ly) ? [mx, ly] : free(lx, my) ? [lx, my] : null; if (t) { const p = toWorld(i, ...t); if (isFree(...p)) [x, z] = p; }
  }
  return [x, z];
}
/** closest place one can stand to (x,z) */
export function nearest(x, z) {
  if (isFree(x, z)) return [x, z];
  for (let r = .1; r < 3; r += .1) for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, p = [x + r * Math.cos(a), z + r * Math.sin(a)]; if (isFree(...p)) return p; }
  return [0, 5];
}
/** corner points of a walk from A to B that never crosses a wall, a bench or the bell */
export function route(ax, az, bx, bz) {
  const a = inWing(ax, az), b = inWing(bx, bz), out = [[ax, az]], LANE = 1.05;
  const crosses = (y0, y1) => benches.some(y => y > Math.min(y0, y1) - 1.1 && y < Math.max(y0, y1) + 1.1);
  if (a >= 0 && a === b) {
    const [lx, ly] = toLocal(a, ax, az), [mx, my] = toLocal(a, bx, bz);
    if (crosses(ly, my) && Math.abs(my - ly) > .8 && Math.sign(lx) !== Math.sign(mx)) { const s = Math.sign(mx) || 1, gap = [Y0 + .8, bayY(2), Y1 - 1].reduce((p, q) => (Math.abs(q - ly) < Math.abs(p - ly) ? q : p)); out.push(toWorld(a, (Math.sign(lx) || 1) * LANE, gap), toWorld(a, s * LANE, gap)); }
    out.push([bx, bz]); return out;
  }
  let from = [ax, az];
  if (a >= 0) { const [lx, ly] = toLocal(a, ax, az), s = Math.sign(lx) || 1; if (ly > Y0 + 2) out.push(toWorld(a, s * LANE, ly - .8), toWorld(a, s * LANE, Y0 + 1.6)); out.push(toWorld(a, 0, AP)); from = toWorld(a, 0, AP - 2); out.push(from); }
  const to = b >= 0 ? toWorld(b, 0, AP - 2) : [bx, bz];
  // round the bell if it stands in the way
  const dx = to[0] - from[0], dz = to[1] - from[1], L = dx * dx + dz * dz, t = L ? Math.max(0, Math.min(1, -(from[0] * dx + from[1] * dz) / L)) : 0;
  if (Math.hypot(from[0] + dx * t, from[1] + dz * t) < 2.4 && t > 0 && t < 1) {
    const p = Math.atan2(from[0], -from[1]); let d = Math.atan2(to[0], -to[1]) - p; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) > 3.1) d = Math.PI;
    for (const f of [.25, .5, .75]) out.push([3 * Math.sin(p + d * f), -3 * Math.cos(p + d * f)]);
  }
  if (b >= 0) { const [mx, my] = toLocal(b, bx, bz), s = Math.sign(mx) || 1; out.push(to, toWorld(b, 0, AP + .3)); if (my > Y0 + 2) { out.push(toWorld(b, s * LANE, Y0 + 1.6)); if (my > Y0 + 4) out.push(toWorld(b, s * LANE, my - .8)); } }
  out.push([bx, bz]); return out;
}

/** where a batch hangs: decades newest first, years rise as you walk in, even years on the left wall */
export const decadesOf = (first, last) => { const o = []; for (let d = Math.floor(last / 10) * 10; d >= Math.floor(first / 10) * 10 && o.length < 8; d -= 10) o.push(d); return o; };
export const batchSpot = (decades, year) => { const wing = decades.indexOf(Math.floor(year / 10) * 10), n = year % 10; return wing < 0 ? null : { wing, bay: n >> 1, side: n % 2 ? 1 : -1 }; };
/** picture places on one batch wall: [along the wall, height, width, height] */
export const SLOTS = {
  1: [[0, 1.84, 2.1, 1.62]],
  2: [[-.88, 1.84, 1.64, 1.3], [.88, 1.84, 1.64, 1.3]],
  3: [[-.6, 1.84, 2.0, 1.58], [1.06, 2.25, 1.0, .76], [1.06, 1.43, 1.0, .76]],
  4: [[-.62, 2.27, 1.12, .84], [.62, 2.27, 1.12, .84], [-.62, 1.36, 1.12, .84], [.62, 1.36, 1.12, .84]],
  5: [[0, 1.84, 1.74, 1.42], [-1.35, 2.2, .82, .68], [1.35, 2.2, .82, .68], [-1.35, 1.46, .82, .68], [1.35, 1.46, .82, .68]]
};
