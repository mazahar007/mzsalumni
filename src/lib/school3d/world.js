import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { SUN, wallMaterial, boardMaterial, groundMaterial, plainMaterial, shadeGate, skyMaterial } from './materials.js';
import { leafMaterial, barkMaterial, puff, thinLeaves, createGrass } from './plants.js';
import { poseAt } from './path.js';

/* The school as a real 3D place. Usage:
     const w = await createSchool(canvas, { onProgress });  w.gate(leftAngle, rightAngle);  w.render(p, dt, look);  w.dispose(); */
const EXPO = 1.5;
const GX = [-30, 75], GY = [-30, 108];                                    // area covered by the ground maps (metres)
const TREES = [['rain', 10.2, -9.4, 0.62, 0.3], ['round', -9.6, -5.4, 0.55, 1.2], ['rain', 14.2, 90.5, 0.66, 2.1], ['rain', -21, 20, 0.8, 0.5], ['rain', -20.5, 42, 0.75, 3.3], ['round', -19.5, 60, 0.9, 0.2], ['rain', -20, 76, 0.8, 4.1],
  ['rain', 64, 6, 0.7, 1], ['round', 65, 20, 0.9, 2], ['rain', 63, 36, 0.8, 5], ['round', 65, 51, 1, 0.6], ['rain', 64, 68, 0.72, 2.7], ['round', 64, 84, 0.9, 4], ['round', 26, 1.4, 0.62, 0.9],
  ['rain', 39, 1.6, 0.6, 3.9], ['round', 53, 1.2, 0.7, 5.2], ['round', 34, 99.5, 0.85, 1.1], ['rain', -20.5, 93.5, 0.7, 2.2], ['round', 66.5, 98, 1, 3], ['rain', 45, 100, 0.74, 0.8], ['round', 56, 99, 0.9, 4.6]];   // same list as source/school3d/layout.py (the baked shadows belong to it)
const FAR_TREES = [['round', -34, 100, 1, 1], ['rain', -33, 8, .8, 2], ['round', 82, 30, .9, 1], ['rain', 84, 62, .9, 3], ['round', 30, 113, 1, 2], ['rain', 52, 114, .9, 4], ['round', -26, -8, .8, 5], ['rain', 30, -24, .7, 1]];

export function webglOK() {
  try { const c = document.createElement('canvas'), g = c.getContext('webgl2'); if (!g) return false; const l = g.getExtension('WEBGL_lose_context'); l && l.loseContext(); return true; } catch { return false; }
}

export async function createSchool(canvas, { onProgress = () => {}, lite = false, dir = '/school3d/' } = {}) {
  const small = lite || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900) || (navigator.deviceMemory || 8) <= 4;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
  renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = EXPO;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(45, 1, .08, 420); cam.rotation.order = 'YXZ';
  const HAZE = new THREE.Color().setRGB(.70, .795, .885); scene.fog = new THREE.FogExp2(HAZE.clone(), .0042);

  // ---------- files ----------
  let done = 0, total = 1; const tick = () => onProgress(Math.min(1, ++done / total));
  const tl = new THREE.TextureLoader(), aniso = Math.min(small ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
  const tex = (n, srgb, rep = true) => { total++; return tl.loadAsync(dir + n + (small && HALF.has(n) ? '-m' : '') + '.webp').then(t => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; tick(); return t; }); };
  const HALF = new Set(['brick', 'plaster', 'aged', 'conc', 'drive', 'dirt', 'grass', 'brick_n', 'plaster_n', 'drive_n', 'bark', 'leaf', 'mask', 'ssun', 'sind', 'gsun', 'gind', 'sky']);   // half-size copies for phones
  const names = { brick: 1, plaster: 1, aged: 1, conc: 1, drive: 1, dirt: 1, grass: 1, brick_n: 0, plaster_n: 0, drive_n: 0, noise: 0, bark: 1, cityA: 1, cityB: 1, cityC: 1 }, clamped = { board: 1, sign: 1, leaf: 1, mask: 0 };
  const jobs = [...Object.entries(names).map(([n, c]) => tex(n, c).then(t => [n, t])), ...Object.entries(clamped).map(([n, c]) => tex(n, c, false).then(t => [n, t])),
    ...[['ssun', 0], ['sind', 1], ['gsun', 0], ['gind', 1]].map(([n, c]) => tex(n, c, false).then(t => [n, t])), tex('sky', 1, true).then(t => [ 'sky', t])];
  total++; const model = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(dir + 'campus.glb').then(g => { tick(); return g; });
  const [gltf, list] = await Promise.all([model, Promise.all(jobs)]);
  const tx = Object.fromEntries(list);
  tx.sky.wrapT = THREE.ClampToEdgeWrapping; tx.leaf.anisotropy = 4;
  const uTime = { value: 0 }, noise = { value: tx.noise };
  const uS = { tSun: { value: tx.ssun }, tInd: { value: tx.sind }, tNoise: noise, uInd: { value: 1.35 } }, uG = { tSun: { value: tx.gsun }, tInd: { value: tx.gind }, tNoise: noise, uInd: { value: 1.35 } };

  // ---------- light ----------
  const sun = new THREE.DirectionalLight(new THREE.Color(1, .945, .84), Math.PI * 1.22); sun.position.copy(SUN).multiplyScalar(30).add(new THREE.Vector3(0, 1, 0)); sun.target.position.set(0, 1, 0);
  sun.castShadow = true; const sc = sun.shadow.camera; sc.left = -5; sc.right = 5; sc.top = 5; sc.bottom = -5; sc.near = 5; sc.far = 60; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .012; sun.shadow.radius = 2.2;
  scene.add(sun, sun.target);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), skyMaterial(tx.sky, -.0271)); sky.material.uniforms.uHaze.value.copy(HAZE); sky.frustumCulled = false; sky.renderOrder = 5; scene.add(sky);
  { // reflections: the same sky over a sunny ground
    const s2 = new THREE.Scene(); s2.add(new THREE.Mesh(sky.geometry, sky.material)); const gr = new THREE.Mesh(new THREE.CircleGeometry(60, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x9a9078 })); gr.position.y = -2; s2.add(gr);
    const pm = new THREE.PMREMGenerator(renderer); sky.geometry.scale(1, 1, 1); const env = pm.fromScene(s2, 0, .1, 100); scene.environment = env.texture; pm.dispose();
  }

  // ---------- model ----------
  const floats = (a, k) => { const o = new Float32Array(a.count * k); for (let i = 0; i < a.count; i++) for (let j = 0; j < k; j++) o[i * k + j] = a.getComponent(i, j); return new THREE.BufferAttribute(o, k); };
  const plainGeo = mesh => { mesh.updateWorldMatrix(true, false); const g = mesh.geometry, o = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(g.attributes)) { const f = floats(a, a.itemSize); if (n.startsWith('uv')) for (let i = 1; i < f.array.length; i += 2) f.array[i] = 1 - f.array[i]; o.setAttribute(n, f); } o.setIndex(g.index); return o.applyMatrix4(mesh.matrixWorld); };
  const scaleUV = (g, tile) => { const a = g.attributes.uv; for (let i = 0; i < a.array.length; i++) a.array[i] /= tile; };
  const groups = {}; gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(o => { if (!o.isMesh) return; let n = o; while (n.parent && n.parent !== gltf.scene) n = n.parent; (groups[n.name] ||= []).push(o); });
  const add = (g, m, parent = scene) => { const q = new THREE.Mesh(g, m); parent.add(q); return q; };
  const still = q => { q.matrixAutoUpdate = false; q.updateMatrix(); return q; };
  for (const o of groups.static) {
    const n = o.material.name, g = plainGeo(o), m = n === 'board' ? boardMaterial(tx, uS) : wallMaterial(n, tx, uS); if (m.userData.tile) scaleUV(g, m.userData.tile);
    const q = still(add(g, m)); q.receiveShadow = true; q.name = n;
  }
  // wire mesh in the veranda windows
  const wire = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = 'rgba(96,98,98,1)'; for (let i = 0; i < 2; i++) { x.fillRect(i * 64, 0, 6, 128); x.fillRect(0, i * 64, 128, 6); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.colorSpace = THREE.SRGBColorSpace; return t; })();
  for (const o of groups.nolm) {
    const n = o.material.name, g = plainGeo(o); let m;
    if (n === 'grille') { scaleUV(g, 2); m = new THREE.MeshBasicMaterial({ map: wire, color: 0xd2d4d2, transparent: true, depthWrite: false, side: THREE.DoubleSide }); }
    else if (n === 'roof') m = new THREE.MeshLambertMaterial({ color: 0x9b9588 });
    else { scaleUV(g, 4); m = new THREE.MeshLambertMaterial({ map: tx[n], color: 0xf0f0f0 }); }
    if (m.isMeshLambertMaterial) m.emissive = new THREE.Color(.13, .16, .2), m.emissiveMap = m.map;
    const q = still(add(g, m)); if (n === 'grille') q.renderOrder = 6;
  }

  { // power lines across the lane, as on every street here
    const wm = new THREE.MeshBasicMaterial({ color: 0x1d1c1c });
    for (const [x0, y0, z0, x1, y1, z1, sag] of [[-18, 6.9, 2.6, 16, 7.3, 1.5, .5], [-18, 7.2, 2.8, 16, 7.5, 1.7, .35], [-18, 6.5, 2.4, 16, 7.1, 1.3, .4], [-13, 6.2, 3.4, 9, 7.4, .9, .15]]) {
      const pts = Array.from({ length: 17 }, (_, i) => { const t = i / 16; return new THREE.Vector3(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - sag * 4 * t * (1 - t), z0 + (z1 - z0) * t); });
      still(add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, .011, 4), wm));
    }
  }

  // ---------- gate leaves ----------
  const leaves = ['leafL', 'leafR'].map((k, i) => {
    const piv = new THREE.Group(); piv.position.set(i ? 1.9 : -1.9, 0, -.06); scene.add(piv);
    for (const o of groups[k]) {
      const n = o.material.name, g = plainGeo(o); let m;
      if (n === 'sign') { m = new THREE.MeshStandardMaterial({ map: tx.sign, roughness: .5, envMapIntensity: .8 }); shadeGate(m, uS, .15); } else { m = plainMaterial(n, tx, uS, true); scaleUV(g, m.userData.tile); }
      m.side = THREE.DoubleSide; m.shadowSide = THREE.DoubleSide; const q = add(g, m, piv); q.castShadow = true; q.receiveShadow = true;
    }
    return piv;
  });

  // ---------- ground ----------
  const W = GX[1] - GX[0], H = GY[1] - GY[0], gg = new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2).translate(GX[0] + W / 2, 0, -(GY[0] + H / 2));
  const ground = still(add(gg, groundMaterial(tx, uG))); ground.receiveShadow = true;
  const out = new THREE.MeshLambertMaterial({ color: 0x8f8a72 }); still(add(new THREE.RingGeometry(40, 400, 48).rotateX(-Math.PI / 2).translate(22, -.06, -40), out));

  // ---------- plants ----------
  const leafM = leafMaterial(tx.leaf, { uTime }, { sway: .05 }), bushM = leafMaterial(tx.leaf, { uTime }, { sway: .012, cut: .38 }), barkM = barkMaterial(tx.bark);
  const inst = (g, m, items) => { const q = new THREE.InstancedMesh(g, m, items.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0); items.forEach(([x, y, z, s, r, c], i) => { M.compose(new THREE.Vector3(x, z, -y), Q.setFromAxisAngle(Y, r), new THREE.Vector3(s, s, s)); q.setMatrixAt(i, M); if (c) q.setColorAt(i, c); }); q.computeBoundingSphere(); scene.add(q); return q; };
  const hue = (i, a = .1) => new THREE.Color().setHSL(.25 + a * (Math.sin(i * 7.3) * .5), .12, .80 + .12 * Math.sin(i * 3.1));
  for (const t of ['rain', 'round']) {
    const lg = puff(plainGeo(groups[`T_${t}_l`][0])), bgFull = plainGeo(groups[`T_${t}_b`][0]), bg = bgFull;
    const ll = thinLeaves(lg, small ? 4 : 3, small ? 1.85 : 1.6), lb = bg.clone(); lb.setIndex(new THREE.BufferAttribute(bg.index.array.slice(0, Math.floor(bg.index.count * .3 / 3) * 3), 1));
    const lm2 = small ? thinLeaves(lg, 2, 1.35) : lg, near = q => (Math.abs(q[1]) < 12 && q[2] < 90) || q[1] === 26;   // full detail only where the walk passes close by
    for (const set of [TREES.filter(near), TREES.filter(q => !near(q)), FAR_TREES]) for (const half of [0, 1]) {
      const it = set.filter(q => q[0] === t && (q[2] > 45 ? 1 : 0) === half); if (!it.length) continue;
      const lg = near(it[0]) ? lm2 : ll, bg = near(it[0]) ? bgFull : lb;
      inst(lg, leafM, it.map((q, i) => [q[1], q[2], 0, q[3], q[4], hue(i + q[1])])); inst(bg, barkM, it.map(q => [q[1], q[2], 0, q[3], q[4]]));
    }
  }
  const pots = []; for (const [a, b, n] of [[8, 32.5, 9], [52.5, 83, 11]]) for (let i = 0; i < n; i++) pots.push([-3.2, a + (i + .5) * (b - a) / n, .3, .8, i * 1.7, hue(i, .06), i % 3 === 1]);
  const bushG = puff(plainGeo(groups.T_bush_l[0]), .1), climbG = puff(plainGeo(groups.T_climb_l[0]), .1);
  inst(bushG, bushM, pots.filter(q => !q[6])); inst(climbG, bushM, pots.filter(q => q[6]));
  { // red and pink flowers on the shrubs
    const fl = (src, n) => { const p = src.attributes.position, no = src.attributes.normal, pos = [], nr = [], ix = []; for (let i = 0; i < n; i++) { const k = Math.floor((i * 997 + 13) % (p.count / 4)) * 4 + 2, a = i * 2.4, s = .030 + .018 * ((i * 7 % 5) / 5), nx = no.getX(k), ny = no.getY(k), nz = no.getZ(k), c = new THREE.Vector3(p.getX(k) + nx * .03, p.getY(k) + ny * .03, p.getZ(k) + nz * .03), N = new THREE.Vector3(nx, ny + .4, nz).normalize(), T = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).cross(N).normalize(), B = N.clone().cross(T), o = pos.length / 3;
        pos.push(c.x + N.x * .012, c.y + N.y * .012, c.z + N.z * .012); nr.push(N.x, N.y, N.z); for (let j = 0; j < 10; j++) { const r = s * (j % 2 ? .45 : 1), t = j / 10 * 6.283; pos.push(c.x + (T.x * Math.cos(t) + B.x * Math.sin(t)) * r, c.y + (T.y * Math.cos(t) + B.y * Math.sin(t)) * r, c.z + (T.z * Math.cos(t) + B.z * Math.sin(t)) * r); nr.push(N.x, N.y, N.z); ix.push(o, o + 1 + j, o + 1 + (j + 1) % 10); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3)); g.setIndex(ix); return g; };
    const fm = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, emissive: 0x2a0a10 }), C = [0xe0264a, 0xf04f86, 0xd81f2a, 0xf2a21c].map(c => new THREE.Color(c));
    inst(fl(bushG, 46), fm, pots.filter(q => !q[6]).map((q, i) => [...q.slice(0, 5), C[i % 4]])); inst(fl(climbG, 60), fm, pots.filter(q => q[6]).map((q, i) => [...q.slice(0, 5), C[(i + 1) % 2]]));
  }
  const grass = createGrass(small ? 7000 : 20000, small ? 17 : 24, tx, { uTime }, [GX[0], W, GY[0], H]); scene.add(grass);

  // ---------- flag ----------
  const flagG = new THREE.PlaneGeometry(1.9, 1.14, 24, 10).translate(.95, 0, 0), flagP = flagG.attributes.position.array.slice();
  const fc = document.createElement('canvas'); fc.width = 250; fc.height = 150; { const x = fc.getContext('2d'); x.fillStyle = '#006a4e'; x.fillRect(0, 0, 250, 150); x.fillStyle = '#f42a41'; x.beginPath(); x.arc(112.5, 75, 50, 0, 7); x.fill(); }
  const ft = new THREE.CanvasTexture(fc); ft.colorSpace = THREE.SRGBColorSpace; const flag = add(flagG, new THREE.MeshLambertMaterial({ map: ft, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: ft, emissiveIntensity: .22 })); flag.position.set(5.14, 7.95, -56.1); flag.rotation.y = .5;

  // ---------- dust: hanging in the sunlight + kicked up by the leaves ----------
  const ND = small ? 60 : 130, dp = new Float32Array(ND * 3), dl = new Float32Array(ND), dv = new Float32Array(ND * 3), dA = new Float32Array(ND), dS = new Float32Array(ND); let di = 0;
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); dg.setAttribute('a', new THREE.BufferAttribute(dA, 1)); dg.setAttribute('s', new THREE.BufferAttribute(dS, 1));
  const dust = new THREE.Points(dg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH: { value: 1 } }, vertexShader: 'attribute float a, s; varying float A; uniform float uH; void main(){ A = a; vec4 m = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * m; gl_PointSize = min(uH * .5, s * uH / -m.z); }', fragmentShader: 'varying float A; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(.80, .755, .70, A * pow(max(0., 1. - d), 1.6)); }' })); dust.frustumCulled = false; dust.renderOrder = 8; scene.add(dust);
  const puffDust = (x, z, n) => { for (let k = 0; k < n; k++) { const i = di++ % ND; dl[i] = 1; dp.set([x + (Math.random() - .5) * .25, .04 + Math.random() * .06, z + (Math.random() - .5) * .25], i * 3); dv.set([(Math.random() - .5) * .35, .10 + Math.random() * .22, (Math.random() - .5) * .35], i * 3); dS[i] = .22 + Math.random() * .4; } };

  // ---------- size and quality ----------
  let scale = 1, vw = 1, vh = 1; const maxDpr = Math.min(devicePixelRatio || 1, small ? 2 : 2);
  function resize() { vw = canvas.clientWidth || innerWidth; vh = canvas.clientHeight || innerHeight; renderer.setPixelRatio(Math.max(.6, maxDpr * scale)); renderer.setSize(vw, vh, false); cam.aspect = vw / vh; dust.material.uniforms.uH.value = renderer.domElement.height; }
  resize();
  /* keep it fluid: lower the pixel count a little when frames take too long. If two steps down bring nothing (a phone in
     battery-saver mode simply runs at 30 pictures a second) go back to the sharp picture and leave it alone. */
  let slow = 0, fast = 0, warm = 40, cost = 1 / 60, steps = 0, from = 1, was = 0, settled = false, resized = false;
  const setScale = v => { scale = v; slow = fast = 0; warm = 20; resized = true; };      // takes effect right before the next picture: resizing empties the canvas
  function tune(dt) {
    if (settled || dt > .2) return; if (warm > 0) { warm--; return; }
    cost += (dt - cost) * .08;
    if (cost > 1 / 44) {
      fast = 0; if (++slow < 40) return;
      if (steps === 0) { from = scale; was = cost; }
      else if (steps === 2) { steps = 0; if (cost > was * .9) { settled = true; setScale(from); return; } from = scale; was = cost; }
      if (scale > .5) { steps++; setScale(Math.max(.5, scale * .84)); } else settled = true;
    } else { slow = 0; steps = 0; if (cost < 1 / 57 && scale < 1 && ++fast > 420) setScale(Math.min(1, scale * 1.1)); }
  }

  // ---------- one frame ----------
  const pose = {}; let lastL = -1, lastR = -1, px = 0, pz = 0, dist = 0, bob = 0, gateV = 0;
  const api = {
    canvas, renderer, scene, cam, poseAt, small,
    gate(l, r, dt = .016) {
      if (l !== lastL || r !== lastR) {
        leaves[0].rotation.y = l * Math.PI / 180; leaves[1].rotation.y = -r * Math.PI / 180; renderer.shadowMap.needsUpdate = true;
        for (const [a, b, s] of [[l, lastL, -1], [r, lastR, 1]]) { const v = Math.abs(a - b) / Math.max(dt, .008); if (b >= 0 && v > 14 && Math.random() < v * dt * 1.4) { const q = a * Math.PI / 180; puffDust(s * 1.9 - s * 1.85 * Math.cos(q), -.06 - 1.85 * Math.sin(q), 1 + (v > 50)); } }
        lastL = l; lastR = r;
      }
    },
    render(p, dt, { yaw = 0, pitch = 0, kick = 0, now = 0, auto = true } = {}) {
      if (resized) { resized = false; resize(); }
      poseAt(p, pose); uTime.value += dt;
      const moved = Math.hypot(pose.x - px, pose.y - pz); px = pose.x; pz = pose.y; if (moved < 3) dist += moved;
      const sp = Math.min(1, moved / Math.max(dt, .001) / 1.2); bob += (sp - bob) * Math.min(1, dt * 4);
      const st = dist * Math.PI / .78, by = Math.abs(Math.sin(st)) * .028 * bob, bx = Math.sin(st) * .014 * bob;
      const br = Math.sin(uTime.value * .9) * .004;                       // breathing
      cam.position.set(pose.x + bx * Math.cos(pose.yaw), pose.z + by + br + kick * .004 * Math.cos(now * .047), -pose.y + bx * Math.sin(pose.yaw));
      cam.rotation.set(pose.pitch + pitch + kick * .0011 * Math.sin(now * .05), -pose.yaw - yaw, bx * .06 + kick * .0008 * Math.sin(now * .041));
      // the whole gate must fit across a tall phone screen: widen the view until it does
      const need = cam.aspect < 1.35 ? 2 * Math.atan(Math.tan((p < .2 ? 17.5 : 19) * Math.PI / 180) / cam.aspect) * 180 / Math.PI : 0; cam.fov = Math.min(74, Math.max(pose.fov, need)); cam.updateProjectionMatrix();
      grass.material.uniforms.uC.value.set(cam.position.x - Math.sin(-cam.rotation.y) * -7, cam.position.z - Math.cos(cam.rotation.y) * 7);
      const evening = THREE.MathUtils.smoothstep(p, .80, .94); sky.material.uniforms.uWarm.value = evening * .5;
      // the eyes adjust in the shade of the portico
      const shade = THREE.MathUtils.smoothstep(p, .485, .55) * (1 - THREE.MathUtils.smoothstep(p, .575, .625)); renderer.toneMappingExposure = EXPO * (1 + .06 * evening + .42 * shade); sun.color.setRGB(1, .945 - .06 * evening, .84 - .17 * evening);
      // flag
      const f = flagG.attributes.position; if (p > .4 && p < .98) { for (let i = 0; i < f.count; i++) { const x = flagP[i * 3], y = flagP[i * 3 + 1], k = x / 1.9, t = uTime.value; f.setXYZ(i, x - .06 * k * k, y - .16 * k * k + .03 * k * Math.sin(t * 3 + x * 3), .16 * k * Math.sin(t * 4.2 - x * 4.1) + .06 * k * Math.sin(t * 6.7 - x * 7 + y * 2)); } f.needsUpdate = true; flagG.computeVertexNormals(); }
      let live = false; for (let i = 0; i < ND; i++) if (dl[i] > 0) { live = true; dl[i] -= dt / 2.6; for (let j = 0; j < 3; j++) { dv[i * 3 + j] *= 1 - dt * .9; dp[i * 3 + j] += dv[i * 3 + j] * dt; } dA[i] = .13 * Math.sin(Math.PI * Math.max(0, dl[i])); dS[i] += dt * .22; } else dA[i] = 0;
      dust.visible = live; if (live) { dg.attributes.position.needsUpdate = dg.attributes.a.needsUpdate = dg.attributes.s.needsUpdate = true; }
      sky.position.copy(cam.position); renderer.render(scene, cam); if (auto) tune(dt);
    },
    resize, get scale() { return scale; },
    dispose() { scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); Object.values(tx).forEach(t => t.dispose()); if (scene.environment) scene.environment.dispose(); renderer.dispose(); renderer.forceContextLoss(); }
  };
  // compile everything up front so the first steps do not stutter
  poseAt(0, pose); cam.position.set(pose.x, pose.z, -pose.y); cam.updateProjectionMatrix(); scene.traverse(o => { if (o.isMesh || o.isPoints) { o.userData.fc = o.frustumCulled; o.frustumCulled = false; } });
  if (renderer.compileAsync) await renderer.compileAsync(scene, cam).catch(() => {});
  api.gate(0, 0); renderer.shadowMap.needsUpdate = true; api.render(0, .016, { auto: false }); scene.traverse(o => { if ('fc' in o.userData) o.frustumCulled = o.userData.fc; });
  return api;
}
