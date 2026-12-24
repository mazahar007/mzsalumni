/* The walk: where the camera stands and looks for every point of the scroll (p = 0…1).
   Model units are metres: x right, y into the school, z up (the gate arch is at 0,0). yaw is clockwise from "straight in". */
const deg = Math.PI / 180;
//        p     x      y     z     yaw   pitch  fov
const KEYS = [
  [0.00,  0.00, -12.6, 1.62,   0.0,  5.2, 41],
  [0.08,  0.00, -11.7, 1.62,   0.0,  5.0, 41],
  [0.17, -0.02,  -7.6, 1.64,   0.0,  4.6, 45],
  [0.25, -0.15,  -1.6, 1.66,  -2.0,  3.2, 51],
  [0.33, -0.45,   7.0, 1.66,  -5.0,  3.0, 54],
  [0.42, -0.75,  20.0, 1.66,  -3.0,  2.6, 54],
  [0.50, -0.85,  32.0, 1.66,   0.0,  2.6, 56],
  [0.57, -0.85,  42.0, 1.66,   3.0,  1.8, 60],
  [0.64, -0.30,  52.0, 1.68,  12.0,  3.0, 57],
  [0.70,  4.20,  59.0, 1.74,  42.0,  3.2, 55],
  [0.78,  8.60,  66.5, 1.85, -13.0,  5.0, 54],
  [0.84, 21.00,  60.5, 2.10, -40.0,  3.4, 52],
  [0.90, 22.50,  52.0, 2.60, -98.0,  2.4, 50],
  [1.00, 17.50,  45.0, 3.30, -98.0,  1.2, 48]
];
// smooth curve through the keys (monotone-ish cubic, no overshoot, continuous speed)
const N = KEYS.length, T = KEYS.map(k => k[0]);
const M = [];
for (let c = 1; c < 7; c++) {
  const v = KEYS.map(k => k[c]), d = [], m = [];
  for (let i = 0; i < N - 1; i++) d[i] = (v[i + 1] - v[i]) / (T[i + 1] - T[i]);
  m[0] = d[0]; m[N - 1] = d[N - 2];
  for (let i = 1; i < N - 1; i++) {
    const h0 = T[i] - T[i - 1], h1 = T[i + 1] - T[i];
    m[i] = c <= 3 ? (d[i - 1] * h1 + d[i] * h0) / (h0 + h1) : d[i - 1] * d[i] <= 0 ? 0 : 3 * (h0 + h1) / ((2 * h1 + h0) / d[i - 1] + (h1 + 2 * h0) / d[i]);
  }
  M[c] = m;
}
export function poseAt(p, out = {}) {
  p = Math.min(1, Math.max(0, p));
  let i = 0; while (i < N - 2 && p > T[i + 1]) i++;
  const h = T[i + 1] - T[i], s = (p - T[i]) / h, s2 = s * s, s3 = s2 * s;
  const a = 2 * s3 - 3 * s2 + 1, b = s3 - 2 * s2 + s, c = -2 * s3 + 3 * s2, d = s3 - s2, g = k => a * KEYS[i][k] + b * h * M[k][i] + c * KEYS[i + 1][k] + d * h * M[k][i + 1];
  out.x = g(1); out.y = g(2); out.z = g(3); out.yaw = g(4) * deg; out.pitch = g(5) * deg; out.fov = g(6);
  return out;
}
/* captions: from which point of the scroll each place name is shown */
export const STOPS = [[.25, 'প্রবেশপথ'], [.46, 'খিলানের বারান্দা'], [.64, 'খেলার মাঠ'], [.745, 'শহীদ মিনার ও একাডেমিক ভবন'], [.87, 'মূল ভবন']];
