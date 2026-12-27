import * as THREE from 'three';
import '../tone3d.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as P from './plan.js';
import * as Art from './art.js';

/* The memory hall: an octagonal room with eight decade wings, built from one baked eighth (source/hall3d).
     const h = await createHall(canvas, { photos, campus, first, last, onProgress, onWhere });
     h.move(x, y) / h.turn(dx, dy)  walk and look      h.pick(px, py)  what is under a point      h.goBatch(year) / h.goPhoto(id) / h.goHome()
     h.frame(dt)  draws if anything changed            h.dispose() */
const FOV = 62;
export async function createHall(canvas, { photos = [], campus = [], first, last, lite = false, dir = '/hall3d/', tiles = '/school3d/', onProgress = () => {}, onWhere = () => {} } = {}) {
  const small = lite || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900) || (navigator.deviceMemory || 8) <= 4;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
  renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = 1.55; renderer.info.autoReset = false;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(FOV, 1, .06, 70); cam.rotation.order = 'YXZ'; scene.background = new THREE.Color(0x120907);
  const maxA = renderer.capabilities.getMaxAnisotropy(), trash = [renderer]; let dead = false, dirty = 4;

  // ---------- files ----------
  let done = 0; const total = 7, tick = v => { onProgress(Math.min(1, ++done / total)); return v; };
  const tl = new THREE.TextureLoader(), tex = (u, srgb, rep = true) => tl.loadAsync(u + '.webp').then(t => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(maxA, small ? 4 : 8); trash.push(t); return tick(t); });
  const sfx = small ? '-m' : '';
  const [gltf, light, brick, brickN, plaster, plasterN] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(dir + 'hall.glb').then(tick), tex(dir + 'light' + sfx, true, false),
    tex(tiles + 'brick' + sfx, true), tex(tiles + 'brick_n' + sfx, false), tex(tiles + 'plaster' + sfx, true), tex(tiles + 'plaster_n' + sfx, false), Art.fontsReady().then(tick)]);
  light.flipY = false; light.channel = 1;

  // ---------- floor mirror: the room seen from below the floor, drawn small and blurred ----------
  const mirror = !small && new THREE.WebGLRenderTarget(640, 360, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const mCam = new THREE.PerspectiveCamera(); mCam.rotation.order = 'YXZ'; const mU = { tMir: { value: mirror ? mirror.texture : null }, uMir: { value: new THREE.Matrix4() }, uMk: { value: mirror ? 1 : 0 } };
  if (mirror) trash.push(mirror);

  // ---------- surfaces ----------
  const col = (r, g, b) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace), mats = [];
  const surface = (o, { tile = 1, floor = false, spec = 1 } = {}) => {
    const m = new THREE.MeshStandardMaterial({ lightMap: light, lightMapIntensity: Math.PI * 2, ...o }); mats.push(m);
    for (const t of [m.map, m.normalMap]) if (t && tile !== 1) t.repeat.setScalar(1 / tile);
    m.onBeforeCompile = sh => {
      // all diffuse light comes from the light map; the surroundings only add reflections
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '') + `\n radiance *= ${spec.toFixed(2)} * min(1., dot(texture2D(lightMap, vLightMapUv).rgb, vec3(2.4)));`);
      if (!floor) return;
      Object.assign(sh.uniforms, mU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vWp;').replace('#include <project_vertex>', '#include <project_vertex>\n vWp = (modelMatrix * vec4(transformed, 1.)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 vWp; uniform sampler2D tMir; uniform mat4 uMir; uniform float uMk;')
        .replace('#include <map_fragment>', floor === 'hall' ? 'diffuseColor.rgb *= texture2D(map, vec2(vWp.x, -vWp.z) / 17. + .5).rgb;'
          : 'vec2 q = vMapUv / .6, f = abs(fract(q) - .5), id = floor(q); float n = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453); vec3 st = mix(vec3(.40, .29, .22), vec3(.50, .385, .30), n); st *= .82 + .36 * texture2D(map, vMapUv * .37 + n).r; diffuseColor.rgb *= mix(st, vec3(.14, .08, .06), smoothstep(.492, .4965, max(f.x, f.y)));')
        .replace('#include <opaque_fragment>', `
          if (uMk > 0.) { vec4 h = uMir * vec4(vWp, 1.); vec2 s = h.xy / h.w * .5 + .5; float fr = .045 + .55 * pow(1. - max(dot(normalize(cameraPosition - vWp), vec3(0., 1., 0.)), 0.), 4.);
            vec3 r = textureLod(tMir, s, 1.2).rgb * .5 + textureLod(tMir, s, 2.6).rgb * .5; outgoingLight = mix(outgoingLight, r, fr * uMk); }
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'hall' + floor + spec; return m;
  };
  const rep = (t, k) => { const c = t.clone(); c.repeat.setScalar(1 / k); c.needsUpdate = true; trash.push(c); return c; };
  const own = t => { trash.push(t); return t; };
  const pl = rep(plaster, 2.6), pn = rep(plasterN, 1.6), M = {
    brick: surface({ map: rep(brick, 2.2), normalMap: rep(brickN, 2.2), normalScale: new THREE.Vector2(.9, .9), color: col(168, 82, 66).multiplyScalar(1.3), roughness: .62 }),
    white: surface({ map: pl, color: col(250, 238, 224).multiplyScalar(1.5), roughness: .6 }, { spec: .7 }),
    cream: surface({ map: pl, normalMap: pn, normalScale: new THREE.Vector2(.35, .35), color: col(246, 230, 210).multiplyScalar(1.5), roughness: .85 }, { spec: .5 }),
    ceil: surface({ map: pl, color: col(244, 230, 212).multiplyScalar(1.4), roughness: .95 }, { spec: .3 }),
    floor: surface({ map: rep(plaster, 1), roughness: .3 }, { floor: 'tile', spec: mirror ? .25 : 1 }),
    hallfloor: surface({ map: own(Art.medallion(small ? 1536 : 3072)), roughness: .28 }, { floor: 'hall', spec: mirror ? .25 : 1 }),
    carpet: surface({ map: own(Art.carpet()), roughness: 1 }, { spec: .15 }),
    wood: surface({ color: col(92, 52, 32), roughness: .45 }), seat: surface({ color: col(140, 44, 32), roughness: .8 }, { spec: .4 }),
    brass: new THREE.MeshStandardMaterial({ color: col(214, 164, 92), metalness: 1, roughness: .32 }),
    glass: new THREE.MeshBasicMaterial({ color: new THREE.Color(.10, .17, .36) }), lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 2.9, 1.7) })
  };
  M.carpet.map.repeat.set(1 / 1.7, 1 / 2); M.carpet.map.offset.set(.5, 0);

  // ---------- the building: one eighth, eight times ----------
  const solid = [], floors = [], wings = [];
  const parts = []; gltf.scene.updateMatrixWorld(true); gltf.scene.traverse(o => { if (o.isMesh) parts.push(o); });
  for (let i = 0; i < 8; i++) {
    const g = new THREE.Group(); g.rotation.y = P.angleOf(i); scene.add(g); wings.push(g);
    for (const o of parts) {
      const n = o.material.name, q = new THREE.Mesh(o.geometry, M[n]); o.matrixWorld.decompose(q.position, q.quaternion, q.scale); g.add(q); solid.push(q);
      if (/floor|carpet/.test(n)) { floors.push(q); q.userData.floor = true; }
    }
  }
  scene.updateMatrixWorld(true);

  // ---------- frames and pictures ----------
  const decades = P.decadesOf(first, last), byYear = {}; photos.forEach(p => { (byYear[+p.batch] ||= []).push(p); });
  const goldM = new THREE.MeshStandardMaterial({ color: col(120, 66, 40), roughness: .38, metalness: .15 }), slipM = new THREE.MeshStandardMaterial({ color: col(214, 164, 92), metalness: 1, roughness: .35 });
  const matM = new THREE.MeshBasicMaterial({ color: col(236, 226, 212), toneMapped: false }), haloM = new THREE.MeshBasicMaterial({ map: own(Art.halo()), transparent: true, opacity: .5, depthWrite: false, color: 0x1a0a06 });
  const inviteM = new THREE.MeshBasicMaterial({ map: own(Art.invite(false)), color: col(236, 230, 224), toneMapped: false }), futureM = new THREE.MeshBasicMaterial({ map: own(Art.invite(true)), color: col(206, 198, 190), toneMapped: false });
  const PROFILE = [[0, 0], [0, .035], [.012, .05], [.034, .052], [.05, .036], [.06, .03], [.06, .012]];                 // outside → inside, sticking out from the wall
  function moulding(w, h, k = 1, prof = PROFILE) {                                                                       // four mitred sides
    const pos = [], C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let s = 0; s < 4; s++) { const [a, b] = [C[s], C[(s + 1) % 4]]; for (let j = 0; j < prof.length - 1; j++) { const q = (c, [i, z]) => [c[0] * (w / 2 - i * k), c[1] * (h / 2 - i * k), z * k], A = q(a, prof[j]), B = q(b, prof[j]), D = q(a, prof[j + 1]), E = q(b, prof[j + 1]); pos.push(...A, ...B, ...E, ...A, ...E, ...D); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
  }
  const bare = g => { g = g.index ? g.toNonIndexed() : g; return g; }, Q = new THREE.Quaternion(), YA = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);
  const placed = (g, m) => bare(g).applyMatrix4(m), at = (x, y, z, ry) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), Q.clone().setFromAxisAngle(YA, ry), ONE);
  const plane = (w, h, z) => new THREE.PlaneGeometry(w, h).translate(0, 0, z);
  const targets = [], pics = [], spots = {};                                                                             // clickable things; pictures to load; id → where to stand
  const bucket = Array.from({ length: 8 }, () => ({ wood: [], slip: [], mat: [], halo: [], invite: [], future: [], plaque: [] }));
  const strip = (g, keep) => { for (const n of Object.keys(g.attributes)) if (!keep.includes(n)) g.deleteAttribute(n); return g; };
  function hang(wing, m, w, h) {
    const b = bucket[wing], k = Math.min(1, w / 1.3 + .25);
    b.wood.push(strip(placed(moulding(w, h, k), m), ['position', 'normal'])); b.slip.push(strip(placed(moulding(w - .12 * k, h - .12 * k, k * .22), m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, .014 * k))), ['position', 'normal']));
    b.halo.push(strip(placed(plane(w * 1.36, h * 1.36, .004).translate(0, -.05 * h, 0), m), ['position', 'uv'])); return .06 * k;
  }
  function picture(wing, m, w, h, photo, cover) {
    const e = hang(wing, m, w, h), iw = w - 2 * e, ih = h - 2 * e; bucket[wing].mat.push(strip(placed(plane(iw, ih, .010), m), ['position']));
    const mg = cover ? 0 : Math.min(.09, iw * .055), q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: col(226, 214, 198), toneMapped: false }));
    const box = new THREE.Group(); box.matrixAutoUpdate = false; box.matrix.copy(m); wings[wing].add(box); box.add(q); q.position.z = .013; q.scale.set(iw - 2 * mg, ih - 2 * mg, 1); q.userData = { photo, cover };
    box.updateMatrixWorld(true); const c = q.getWorldPosition(new THREE.Vector3()), n = new THREE.Vector3(0, 0, 1).transformDirection(q.matrixWorld);
    const s = { q, w: iw - 2 * mg, h: ih - 2 * mg, W: w, H: h, c, n, photo, cover, state: 0 }; pics.push(s); targets.push(q); spots[photo.id] ||= s; return s;
  }
  // batches on the walls of the wings
  const years = []; decades.forEach(d => { for (let k = 0; k < 10; k++) years.push(d + k); });
  const pq = Art.plaques(years, small); own(pq.map);
  years.forEach((y, idx) => {
    const { wing, bay, side } = P.batchSpot(decades, y); if (y < first) return;
    const wall = (u, h) => at(side * (P.WH - .001), h, -P.bayY(bay) + side * u, -side * Math.PI / 2);                    // u runs to the viewer's right
    { const g = plane(1.5, .24, .012), [a, b, w, h] = pq.cell(idx), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, a + uv.getX(i) * w, b + uv.getY(i) * h); bucket[wing].plaque.push(strip(placed(g, wall(0, 2.87)), ['position', 'uv'])); }
    const list = byYear[y];
    if (!list) {
      const m = wall(0, 1.82), future = y > last, e = hang(wing, m, 1.46, 1.12); bucket[wing][future ? 'future' : 'invite'].push(strip(placed(plane(1.46 - 2 * e, 1.12 - 2 * e, .012), m), ['position', 'uv']));
      const hit = new THREE.Mesh(new THREE.PlaneGeometry(1.46, 1.12), new THREE.MeshBasicMaterial({ visible: false })); hit.matrixAutoUpdate = false; hit.matrix.copy(m).multiply(new THREE.Matrix4().makeTranslation(0, 0, .05)); wings[wing].add(hit); hit.userData = { empty: y, future }; targets.push(hit); return;
    }
    P.SLOTS[Math.min(5, list.length)].forEach(([u, h, w, hh], i) => picture(wing, wall(u, h), w, hh, list[i]));
  });
  // the newest pictures (then views of the campus) in the hall, beside the archways
  const mixed = [...photos.slice(0, 16)]; campus.forEach((c, i) => { if (mixed.length < 16) mixed.splice(Math.min(mixed.length, i * 2 + 1), 0, c); });
  [0, 1, 7, 2, 6, 3, 5, 4].flatMap(i => [[i, -1], [i, 1]]).forEach(([i, s], k) => { const ph = mixed[k]; if (ph) picture(i, at(s * 2.4, 1.86, -(P.AP - .001), 0), .96, .8, ph, true); });
  bucket.forEach((b, i) => {
    const put = (list, m, order) => { if (!list.length) return; const q = new THREE.Mesh(mergeGeometries(list), m); if (order) q.renderOrder = order; wings[i].add(q); return q; };
    put(b.halo, haloM, 1); put(b.wood, goldM); put(b.slip, slipM); put(b.mat, matM); put(b.invite, inviteM); put(b.future, futureM); put(b.plaque, new THREE.MeshBasicMaterial({ map: pq.map, color: col(238, 226, 210), toneMapped: false }));
  });
  // lettering
  decades.forEach((d, i) => {
    const s = new THREE.Mesh(new THREE.BoxGeometry(2.7, .53, .05), [0, 1, 2, 3, 4, 5].map(k => new THREE.MeshBasicMaterial(k === 4 ? { map: own(Art.sign(d)), color: col(240, 228, 214), toneMapped: false } : { color: col(112, 46, 34) }))); s.position.set(0, 4.86, -(P.AP - .045)); wings[i].add(s); s.userData = { sign: i }; targets.push(s);
    const n = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 1.6), new THREE.MeshBasicMaterial({ map: own(Art.numeral(d)), transparent: true, toneMapped: false })); n.position.set(0, 1.92, -(P.Y1 + .43)); wings[i].add(n);
  });

  // ---------- the school bell ----------
  const bell = new THREE.Group(); { const wood = new THREE.MeshStandardMaterial({ color: col(96, 54, 34), roughness: .5 }), brass = new THREE.MeshStandardMaterial({ color: col(226, 172, 98), metalness: .8, roughness: .36 });
    const add = (g, m, x, y, z, p = scene) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); p.add(q); return q; };
    for (const s of [-1, 1]) { add(new THREE.BoxGeometry(.09, 1.34, .11), wood, s * .47, 1.53, 0); add(new THREE.BoxGeometry(.13, .07, .42), wood, s * .47, .895, 0); }
    add(new THREE.BoxGeometry(1.22, .1, .13), wood, 0, 2.22, 0); add(new THREE.BoxGeometry(1.0, .05, .16), wood, 0, 2.295, 0);
    bell.position.set(0, 2.17, 0); scene.add(bell);
    const face = new THREE.MeshStandardMaterial({ map: own(Art.bellFace()), metalness: .55, roughness: .42 }), prof = [[0, -.024], [.285, -.024], [.30, -.012], [.30, .012], [.285, .024], [0, .024]].map(p => new THREE.Vector2(...p));
    const disc = add(new THREE.LatheGeometry(prof, 56).rotateX(Math.PI / 2), brass, 0, -.56, 0, bell); disc.userData = { bell: true }; targets.push(disc);
    for (const s of [0, 1]) { const f = add(new THREE.CircleGeometry(.284, 48), face, 0, -.56, s ? -.0255 : .0255, bell); if (s) f.rotation.y = Math.PI; f.userData = { bell: true }; targets.push(f); }
    for (const s of [-1, 1]) { const r = add(new THREE.CylinderGeometry(.008, .008, .31, 6), wood, s * .075, -.145, 0, bell); r.rotation.z = -s * .12; }
  }
  let swing = 0, swingV = 0;
  // warm bloom round the globes
  { const pts = []; for (let i = 0; i < 16; i++) { const a = (i + .5) * Math.PI / 8; pts.push(2.5 * Math.sin(a), 4.98, -2.5 * Math.cos(a)); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); scene.add(new THREE.Points(g, new THREE.PointsMaterial({ map: own(Art.glow()), size: 1.15, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))); }

  // ---------- reflections of the room itself ----------
  { const pm = new THREE.PMREMGenerator(renderer); scene.updateMatrixWorld(true); const e = pm.fromScene(scene, .02, .1, 40, { position: new THREE.Vector3(0, 2.6, 3) }); scene.environment = e.texture; trash.push(e, pm); }

  // ---------- pictures: only the closest ones are kept in memory ----------
  const SIZE = small ? 640 : 1024, KEEP = small ? 36 : 110, ready = []; let loading = 0;
  function show(s, im) {
    const k = Math.min(1, (s.W > 1.2 ? SIZE : SIZE * .7) / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'), A = s.w / s.h, a = im.naturalWidth / im.naturalHeight, x = c.getContext('2d');
    if (s.cover) { const sw = a > A ? im.naturalHeight * A : im.naturalWidth, sh = a > A ? im.naturalHeight : im.naturalWidth / A; c.width = Math.round(sw * k); c.height = Math.round(sh * k); x.drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) / 2, sw, sh, 0, 0, c.width, c.height); s.q.scale.set(s.w, s.h, 1); }
    else { c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k)); x.drawImage(im, 0, 0, c.width, c.height); s.q.scale.set(a > A ? s.w : s.h * a, a > A ? s.w / a : s.h, 1); }
    const t = Art.texture(c, Math.min(maxA, 8)); s.q.material.map = t; s.q.material.color.copy(col(246, 240, 234)); s.q.material.needsUpdate = true; s.state = 2; dirty = 3; renderer.initTexture(t);
  }
  function stream() {
    for (const s of pics) s.d = s.c.distanceToSquared(cam.position);
    const near = [...pics].sort((a, b) => a.d - b.d);
    near.slice(KEEP).forEach(s => { if (s.state === 2) { s.q.material.map.dispose(); s.q.material.map = null; s.q.material.needsUpdate = true; s.state = 0; } });
    for (const s of near.slice(0, KEEP)) { if (loading >= 4) break; if (s.state) continue; s.state = 1; loading++; const im = new Image(); if (/^https?:/.test(s.photo.url)) im.crossOrigin = 'anonymous'; const ok = () => { loading--; if (!dead) ready.push([s, im]); }; im.onload = () => (im.decode ? im.decode().then(ok, ok) : ok()); im.onerror = () => { loading--; s.state = 3; }; im.src = s.photo.url; }
  }

  // ---------- walking ----------
  const me = { x: 0, z: 6.3, y: P.EYE, yaw: 0, pitch: .03 }, v = { x: 0, z: 0, yaw: 0, pitch: 0 }, input = { x: 0, y: 0, turn: 0, run: false }, pend = { x: 0, y: 0 }, glide = { x: 0, y: 0 }; let trip = null, where = '', idle = true, clock = 0, tStream = 0, bob = 0;
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), eased = t => t * t * (3 - 2 * t);
  function travel(x, z, { yaw = null, pitch = 0, y = P.EYE, speed = 3.6, max = 5 } = {}) {
    const pts = P.route(me.x, me.z, x, z).filter((p, i, a) => !i || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > .05).map(p => new THREE.Vector3(p[0], 0, p[1]));
    const curve = pts.length > 1 ? new THREE.CatmullRomCurve3(pts, false, 'centripetal') : null, len = curve ? curve.getLength() : 0; if (curve) curve.arcLengthDivisions = 240, curve.updateArcLengths();
    trip = { curve, len, t: 0, dur: Math.min(max, Math.max(.75, len / speed)), yaw0: me.yaw, pitch0: me.pitch, y0: me.y, yaw, pitch, y }; v.x = v.z = pend.x = pend.y = glide.x = glide.y = 0;
    return new Promise(r => { trip.end = r; });
  }
  function halt() { if (trip) { const e = trip.end; trip = null; e(false); } }
  function step(dt) {
    if (trip) {
      const k = trip; k.t = Math.min(1, k.t + dt / k.dur); const e = eased(k.t); dirty = 2;
      if (k.curve) { const p = k.curve.getPointAt(e); me.x = p.x; me.z = p.z; }
      const last = k.yaw === null ? k.yaw0 : k.yaw, far = k.len > 5;
      if (far) { const a = k.curve.getPointAt(Math.min(1, e + 1.2 / k.len)), dx = a.x - me.x, dz = a.z - me.z, along = Math.hypot(dx, dz) > .05 ? Math.atan2(-dx, -dz) : me.yaw, w = THREE.MathUtils.smoothstep(k.t, .62, 1), goal = me.yaw + wrap(along - me.yaw), g2 = me.yaw + wrap(last - me.yaw); me.yaw += ((goal * (1 - w) + g2 * w) - me.yaw) * (1 - Math.exp(-dt * (3.5 + 9 * w))); }
      else me.yaw = k.yaw0 + wrap(last - k.yaw0) * e;
      me.pitch = k.pitch0 + (k.pitch - k.pitch0) * e; me.y = k.y0 + (k.y - k.y0) * e;
      if (k.t >= 1) { me.yaw = last; trip = null; k.end(true); }
      return;
    }
    const sp = input.run ? 5.2 : 2.9, s = Math.sin(me.yaw), c = Math.cos(me.yaw), tx = (input.x * c - input.y * s) * sp, tz = (-input.x * s - input.y * c) * sp, a = 1 - Math.exp(-dt * 9);
    v.x += (tx - v.x) * a; v.z += (tz - v.z) * a; if (input.x || input.y) me.y += (P.EYE - me.y) * (1 - Math.exp(-dt * 6));
    if (Math.hypot(v.x, v.z) > .01) { const [x, z] = P.slide(me.x, me.z, v.x * dt, v.z * dt), d = Math.hypot(x - me.x, z - me.z); bob += d; me.x = x; me.z = z; dirty = 2; }
    v.yaw += (input.turn * 1.7 - v.yaw) * a; if (Math.abs(v.yaw) > .002) { me.yaw += v.yaw * dt; dirty = 2; }
  }
  // looking round: follows the finger softly, and glides on a little after a flick
  function look(dt) {
    const f = 1 - Math.exp(-dt * 28), g = Math.exp(-dt * 4.5), dx = pend.x * f + glide.x * dt, dy = pend.y * f + glide.y * dt; pend.x -= pend.x * f; pend.y -= pend.y * f; glide.x *= g; glide.y *= g;
    if (Math.abs(dx) + Math.abs(dy) < 1e-5) return; me.yaw += dx; me.pitch = Math.max(-1.2, Math.min(1.2, me.pitch + dy)); dirty = 2;
  }
  function report() {
    const i = P.inWing(me.x, me.z); let k = 'hall', o = { wing: -1, decade: null, year: null };
    if (i >= 0) { const [lx, ly] = P.toLocal(i, me.x, me.z), b = Math.max(0, Math.min(4, Math.floor((ly - P.Y0 - 1) / P.BAY))), f = wrap(me.yaw - P.angleOf(i)), side = Math.abs(f) > .35 && Math.abs(f) < 2.8 ? (f < 0 ? 1 : -1) : lx < 0 ? -1 : 1, y = decades[i] + b * 2 + (side > 0 ? 1 : 0); o = { wing: i, decade: decades[i], year: y >= first && y <= last ? y : null }; k = i + ':' + y; }
    if (k !== where) { where = k; onWhere(o); }
  }

  // ---------- drawing ----------
  let scale = 1, vw = 1, vh = 1; const dpr = Math.min(devicePixelRatio || 1, 2);
  function resize() { vw = canvas.clientWidth || innerWidth; vh = canvas.clientHeight || innerHeight; renderer.setPixelRatio(Math.max(.6, dpr * scale)); renderer.setSize(vw, vh, false); cam.aspect = vw / vh; cam.fov = vw < vh ? Math.min(78, 2 * Math.atan(Math.tan(FOV * Math.PI / 360) * Math.min(1.35, 1.05 / Math.sqrt(cam.aspect))) * 180 / Math.PI) : FOV; cam.updateProjectionMatrix(); draw(); dirty = 2; }      // drawn at once: a resized canvas is blank
  function draw() {
    const sway = idle ? 0 : Math.sin(bob * 4.2) * .012; cam.position.set(me.x, me.y + sway, me.z); cam.rotation.set(me.pitch, me.yaw, 0); cam.updateMatrixWorld();
    renderer.info.reset();
    if (mirror && mU.uMk.value) {
      mCam.fov = cam.fov; mCam.aspect = cam.aspect; mCam.near = .1; mCam.far = 40; mCam.updateProjectionMatrix(); mCam.position.set(cam.position.x, -cam.position.y, cam.position.z); mCam.rotation.set(-cam.rotation.x, cam.rotation.y, 0); mCam.updateMatrixWorld(); mCam.matrixWorldInverse.copy(mCam.matrixWorld).invert(); mU.uMir.value.multiplyMatrices(mCam.projectionMatrix, mCam.matrixWorldInverse);
      floors.forEach(f => { f.visible = false; }); const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; mU.tMir.value = null; renderer.setRenderTarget(mirror); renderer.render(scene, mCam); renderer.setRenderTarget(null); renderer.toneMapping = tm; mU.tMir.value = mirror.texture; floors.forEach(f => { f.visible = true; });
    }
    renderer.render(scene, cam);
  }
  // keep it smooth: fewer pixels when frames take too long. If that does not help (a phone saving battery runs at 30), the sharp picture comes back.
  let lastT = 0, sum = 0, count = 0, tries = 0, base = 0, settled = false;
  function pace() {
    const now = performance.now(), ms = now - lastT; if (settled || !lastT || ms > 150) { lastT = now; return; } lastT = now; sum += ms; if (++count < 40) return; const avg = sum / count; sum = count = 0;
    if (avg < 21) return; if (!tries) base = avg;
    if (tries === 2 && avg > base * .9) { scale = 1; mU.uMk.value = 0; settled = true; } else if (tries < 3) { tries++; scale *= .82; } else { mU.uMk.value = 0; settled = true; }
    resize(); lastT = 0;
  }
  function frame(dt) {
    if (dead) return; dt = Math.min(dt, .05); clock += dt;
    if (idle && !trip) { me.yaw -= dt * .05; me.x = -Math.sin(me.yaw) * -3.6; me.z = Math.cos(me.yaw) * 3.6; me.pitch = .07; dirty = 1; }      // slow look round behind the title
    else { step(dt); if (!trip) look(dt); }
    if (ready.length) show(...ready.shift());
    if (Math.abs(swing) + Math.abs(swingV) > .0005) { swingV += (-swing * 19 - swingV * .55) * dt; swing += swingV * dt; bell.rotation.x = swing; dirty = 2; }
    tStream -= dt; if (tStream < 0) { tStream = .25; stream(); }
    report(); if (dirty <= 0) { lastT = 0; return; } dirty--; draw();
    pace();
  }

  // ---------- pointing ----------
  const ray = new THREE.Raycaster(); ray.far = 34;
  function pick(px, py, act = false) {
    ray.setFromCamera({ x: px / vw * 2 - 1, y: 1 - py / vh * 2 }, cam); const h = ray.intersectObjects([...targets, ...solid], false)[0]; if (!h) return null; const u = h.object.userData;
    if (u.photo) return { type: 'photo', photo: u.photo, d: h.distance }; if (u.empty) return { type: 'empty', year: u.empty, future: u.future, d: h.distance }; if (u.bell) return { type: 'bell', d: h.distance };
    if (u.sign !== undefined) return { type: 'sign', wing: u.sign }; if (u.floor && act) return { type: 'floor', x: h.point.x, z: h.point.z }; return u.floor ? { type: 'floor' } : null;
  }
  function goPhoto(id) {
    const s = spots[id]; if (!s) return Promise.resolve(false); const t = Math.tan(cam.fov * Math.PI / 360), D = Math.min(2.75, Math.max(.95, (s.H / 2 * 1.35) / t, (s.W / 2 * 1.18) / (t * cam.aspect)));
    const [x, z] = P.nearest(s.c.x + s.n.x * D, s.c.z + s.n.z * D); return travel(x, z, { yaw: Math.atan2(x - s.c.x, z - s.c.z), y: P.EYE + (s.c.y - P.EYE) * .7, pitch: Math.atan2((s.c.y - P.EYE) * .3, D), speed: 5.5, max: 4.5 });
  }
  function goBatch(y) { const b = P.batchSpot(decades, y); if (!b || y < first) return Promise.resolve(false); const [x, z] = P.toWorld(b.wing, -b.side * (cam.aspect < 1 ? P.WH - .5 : .95), P.bayY(b.bay)), [ax, az] = P.toWorld(b.wing, b.side * P.WH, P.bayY(b.bay)), q = P.nearest(x, z); return travel(...q, { yaw: Math.atan2(q[0] - ax, q[1] - az), pitch: .06, speed: 6.5, max: 5 }); }
  resize(); stream(); await renderer.compileAsync(scene, cam); trash.forEach(t => t.isTexture && !t.isRenderTargetTexture && t.image && renderer.initTexture(t)); draw();      // everything ready before the first step
  return {
    small, decades, resize, frame, pick, goPhoto, goBatch, halt, me, info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, scale, mirror: mU.uMk.value, loaded: pics.filter(s => s.state === 2).length, pics: pics.length }),
    has: id => !!spots[id],
    enter() { idle = false; me.x = 0; me.z = 6.3; me.yaw = 0; me.pitch = .03; me.y = P.EYE; dirty = 3; }, leave() { halt(); input.x = input.y = input.turn = 0; me.yaw = 0; me.y = P.EYE; idle = true; },
    goHome: () => travel(0, 5.6, { yaw: 0, pitch: .03, speed: 7, max: 4.5 }), goWing: i => { const [x, z] = P.toWorld(i, .0, P.Y0 + 1.2); return travel(x, z, { yaw: P.angleOf(i), pitch: .02, speed: 6 }); },
    walkTo(x, z) { const q = P.nearest(x, z), far = Math.hypot(q[0] - me.x, q[1] - me.z); if (far > .2) return travel(...q, { yaw: far > 5 ? Math.atan2(me.x - q[0], me.z - q[1]) : me.yaw, pitch: me.pitch * .3, speed: 3.6, max: 6 }); return Promise.resolve(true); },
    set(o) { Object.assign(me, o); halt(); idle = false; dirty = 3; },
    move(x, y, run = false) { if ((x || y) && trip) halt(); input.x = x; input.y = y; input.run = run; }, turnRate(t) { if (t && trip) halt(); input.turn = t; },
    turn(dx, dy) { if (trip) halt(); pend.x += dx; pend.y += dy; },
    hold() { glide.x = glide.y = 0; }, fling(x, y) { const c = q => Math.max(-3.2, Math.min(3.2, q)); if (!trip) { glide.x = c(x); glide.y = c(y) * .6; } },
    ring() { swingV += 1.5; dirty = 2; }, wake() { dirty = 3; },
    dispose() { if (dead) return; dead = true; halt(); pics.forEach(s => { s.q.material.map && s.q.material.map.dispose(); s.q.material.dispose(); }); scene.traverse(o => { o.geometry && o.geometry.dispose(); [].concat(o.material || []).forEach(m => m.dispose()); }); trash.reverse().forEach(t => t.dispose && t.dispose()); }
  };
}
