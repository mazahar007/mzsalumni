import fs from 'fs';
globalThis.document = { createElementNS: () => ({ addEventListener(){}, removeEventListener(){}, set src(v){}, style:{} }) }; globalThis.self = globalThis;
const { Tree } = await import('./nd/node_modules/@dgreenheck/ez-tree/build/ez-tree.es.js');
const P = n => JSON.parse(fs.readFileSync(`nd/node_modules/@dgreenheck/ez-tree/src/lib/presets/${n}.json`));
const mk = (name, base, patch, scale) => {
  const o = P(base); const deep = (a, b) => { for (const k in b) typeof b[k] === 'object' ? deep(a[k], b[k]) : a[k] = b[k]; }; deep(o, patch);
  const t = new Tree(); t.options.copy ? t.options.copy(o) : Object.assign(t.options, o); t.generate();
  const out = {};
  for (const [k, m] of [['b', t.branchesMesh], ['l', t.leavesMesh]]) { const g = m.geometry; out[k] = { p: Array.from(g.attributes.position.array, v => +(v*scale).toFixed(4)), n: Array.from(g.attributes.normal.array, v => +v.toFixed(3)), u: Array.from(g.attributes.uv.array, v => +v.toFixed(4)), i: Array.from(g.index.array) }; }
  const ys = out.l.p.filter((_, i) => i%3===1), xs = out.l.p.filter((_, i) => i%3===0); console.log(name, 'branch tris', out.b.i.length/3, 'leaf tris', out.l.i.length/3, 'h', Math.max(...ys).toFixed(1), 'w', (Math.max(...xs)-Math.min(...xs)).toFixed(1));
  fs.writeFileSync(`out/tree_${name}.json`, JSON.stringify(out));
};
// wide-crowned rain tree, a rounder tree, and flowering shrubs for the planters
mk('rain', 'ash_large', { seed: 411, branch: { angle: {1: 58, 2: 44, 3: 50}, children: {0: 9, 1: 5, 2: 4}, length: {0: 26, 1: 40, 2: 19, 3: 6}, start: {1: .45, 2: .3}, gnarliness: {0: .06, 1: .16, 2: .18}, radius: {0: 2.6, 1: .62}, sections: {0: 9, 1: 8, 2: 5, 3: 3}, segments: {0: 9, 1: 6, 2: 4, 3: 3}, force: {strength: .012} }, leaves: { count: 9, size: 6.4, angle: 40 } }, .21);
mk('round', 'ash_medium', { seed: 77, leaves: { size: 5.2, count: 14 } }, .2);
mk('bush', 'bush_1', { seed: 12, leaves: { count: 14, size: 3.4 } }, .062);
mk('climb', 'bush_2', { seed: 5, leaves: { size: 3.2 } }, .075);
