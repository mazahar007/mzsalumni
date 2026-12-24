import * as THREE from 'three';
import { SUN } from './materials.js';

/* Trees and shrubs: leaf cards lit like a soft round crown, sunlight glowing through, a light breeze */
const WIND = /* glsl */`
  vec3 sway(vec3 wp, float k) { float t = uTime; float g = .6 + .4 * sin(t * .31 + wp.x * .05);
    return vec3(sin(t * 1.1 + wp.x * .35 + wp.y * .2) + .5 * sin(t * 2.7 + wp.z * 1.3 + wp.x), .35 * sin(t * 1.9 + wp.x * .9), cos(t * .9 + wp.z * .3 + wp.y * .15) + .5 * sin(t * 3.1 + wp.x * 1.7)) * k * g; }`;

export function leafMaterial(map, u, { sway = .035, cut = .42 } = {}) {
  const m = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, alphaTest: cut, alphaToCoverage: true });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = u.uTime; sh.uniforms.uSunW = { value: SUN };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n uniform float uTime; attribute float ao; attribute float tone; varying float vAo, vTone; varying vec3 vWn, vWq; ${WIND}`)
      .replace('#include <project_vertex>', /* glsl */`
        vec4 wq = modelMatrix * instanceMatrix * vec4(transformed, 1.); wq.xyz += sway(wq.xyz, ${sway.toFixed(3)} * (uv.y * .8 + .4)); vWq = wq.xyz;
        vec4 mvPosition = viewMatrix * wq; gl_Position = projectionMatrix * mvPosition; vAo = ao; vTone = tone; vWn = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n varying float vAo, vTone; varying vec3 vWn, vWq; uniform vec3 uSunW;')
      // far-away leaves would thin out with ordinary mipmaps: keep the crown dense
      .replace('#include <map_fragment>', `#include <map_fragment>\n { vec2 tz = vMapUv * 512.; float lod = max(0., .5 * log2(max(dot(dFdx(tz), dFdx(tz)), dot(dFdy(tz), dFdy(tz))))); diffuseColor.a *= 1. + lod * .28; }`)
      .replace('#include <opaque_fragment>', /* glsl */`
        vec3 N = normalize(vWn), Vd = normalize(cameraPosition - vWq); float nl = dot(N, uSunW);
        float wrap = clamp(nl * .62 + .38, 0., 1.), thru = pow(clamp(dot(-Vd, uSunW) * .5 + .5, 0., 1.), 4.) * .55 + .16;
        vec3 al = diffuseColor.rgb * mix(vec3(.215, .21, .17), vec3(.47, .40, .29), vTone);
        vec3 sunC = vec3(3.1, 2.92, 2.55), skyC = vec3(.62, .74, .92);
        outgoingLight = al * (sunC * wrap * mix(.18, 1., vAo) + skyC * mix(.22, 1., vAo) * (.7 + .3 * N.y)) + al * vec3(1.25, 1.30, .42) * thru * vAo * 1.1;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'leaf' + sway;
  return m;
}
export function barkMaterial(map) {
  const m = new THREE.MeshLambertMaterial({ map, color: 0xb8aa98 });
  return m;
}

/* leaf normals that point away from the middle of the crown + how deep inside the crown a leaf sits */
export function puff(geo, trunk = .25) {
  const p = geo.attributes.position, n = p.count, nr = new Float32Array(n * 3), ao = new Float32Array(n), tone = new Float32Array(n);
  geo.computeBoundingBox(); const b = geo.boundingBox, c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()).multiplyScalar(.5); c.y -= s.y * trunk;
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i += 4) {
    let x = 0, y = 0, z = 0; for (let k = 0; k < 4; k++) { x += p.getX(i + k) / 4; y += p.getY(i + k) / 4; z += p.getZ(i + k) / 4; }
    const h = Math.sin(i * 12.9898) * 43758.5453, r = h - Math.floor(h);
    const d = Math.hypot((x - c.x) / s.x, (y - c.y) / (s.y * (1 + trunk)), (z - c.z) / s.z), a = Math.min(1, Math.max(0, (d - .22) / .62)) * .8 + .2 * Math.min(1, Math.max(0, (y - b.min.y) / (2 * s.y)));
    for (let k = 0; k < 4; k++) { v.set(p.getX(i + k) - c.x, (p.getY(i + k) - c.y) * 1.3 + s.y * .15, p.getZ(i + k) - c.z).normalize(); nr.set([v.x, v.y, v.z], (i + k) * 3); ao[i + k] = a; tone[i + k] = r * .7 + .3 * a; }
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); geo.setAttribute('ao', new THREE.BufferAttribute(ao, 1)); geo.setAttribute('tone', new THREE.BufferAttribute(tone, 1));
  return geo;
}

/* Grass: tufts that always surround the walker. The field of tufts wraps around the camera, so a few thousand are enough. */
export function createGrass(count, size, tx, u, B) {
  const blades = 6, pos = [], side = [], idx = [];
  for (let b = 0; b < blades; b++) {
    const a = b / blades * 6.283 + (b % 3) * .7, r = .015 + .05 * ((b * 37 % 11) / 11), ox = Math.cos(a) * r * 1.6, oz = Math.sin(a) * r * 1.6, h = .55 + .45 * ((b * 53 % 7) / 7), dx = Math.cos(a + 1.3), dz = Math.sin(a + 1.3), lean = .28 + .3 * ((b * 29 % 5) / 5), o = pos.length / 3;
    for (const [t, w] of [[0, 1], [.5, .8], [1, 0]]) for (const s of w ? [-1, 1] : [0]) { pos.push(ox + dx * s * .0065 * w + Math.cos(a) * lean * t * t * .1, h * t, oz + dz * s * .0065 * w + Math.sin(a) * lean * t * t * .1); side.push(t); }
    idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4);
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('t', new THREE.Float32BufferAttribute(side, 1)); g.setIndex(idx);
  const off = new Float32Array(count * 4); let s = 1234.5; const R = () => { s = Math.sin(s * 91.345) * 47453.545; s -= Math.floor(s); return s; };
  for (let i = 0; i < count; i++) off.set([R() * size, R() * size, R(), R()], i * 4);
  g.setAttribute('off', new THREE.InstancedBufferAttribute(off, 4)); g.instanceCount = count;
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uSize: { value: size }, uB: { value: new THREE.Vector4(...B) }, uC: { value: new THREE.Vector2() } }]),
    vertexShader: /* glsl */`
      attribute float t; attribute vec4 off; uniform float uSize, uTime; uniform vec4 uB; uniform vec2 uC; uniform sampler2D tMask, tSun, tInd, tNoise; varying vec3 vC; varying float vT;
      #include <fog_pars_vertex>
      ${WIND}
      void main() {
        vec2 w = off.xy + floor((uC - off.xy) / uSize + .5) * uSize;
        vec2 uvg = vec2((w.x - uB.x) / uB.y, (-w.y - uB.z) / uB.w); vec3 n1 = texture2D(tNoise, w * .035).rgb, n2 = texture2D(tNoise, w * .31).rgb;
        vec4 mk = texture2D(tMask, uvg); float e = (n1.r - .5) * .45 + (n2.g - .5) * .55;
        float k = smoothstep(.50, .78, mk.r + e * .8) * (1. - smoothstep(.12, .4, mk.g + e * .3)); if (uvg.x < 0. || uvg.x > 1. || uvg.y < 0. || uvg.y > 1.) k = 0.;
        vec3 id = texture2D(tInd, uvg).rgb; k *= smoothstep(.03, .10, id.g);      // nothing grows under a floor
        float d = distance(w, uC) / (uSize * .5); k *= 1. - smoothstep(.62, .98, d);
        float a = off.z * 6.283, hs = k * (.055 + .085 * off.w * off.w) * (.7 + .8 * n2.r); vec3 p = position; p.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xz * (.6 + .6 * k);
        vec3 wp = vec3(w.x + p.x * step(.02, k), p.y * hs, w.y + p.z * step(.02, k)); wp += sway(wp * 3., .010 * t * t * k);
        vec3 al = mix(vec3(.050, .085, .018), mix(vec3(.12, .172, .045), vec3(.25, .245, .09), smoothstep(.3, .8, n1.g) * .7 + off.w * .3), .25 + .75 * t);
        float sv = texture2D(tSun, uvg).g / .7415;
        vC = al * (vec3(3.05, 2.9, 2.5) * sv * (.42 + .38 * t) + id * vec3(3.4) * (.45 + .55 * t)); vT = t;
        vec4 mvPosition = viewMatrix * vec4(wp, 1.); gl_Position = projectionMatrix * mvPosition; if (k < .02) gl_Position = vec4(2., 2., 2., 1.);
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`varying vec3 vC; varying float vT;
      #include <common>
      #include <fog_pars_fragment>
      void main() { gl_FragColor = vec4(vC, 1.);
        #include <fog_fragment>
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  Object.assign(m.uniforms, { uTime: u.uTime, tMask: { value: tx.mask }, tSun: { value: tx.gsun }, tInd: { value: tx.gind }, tNoise: { value: tx.noise } });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 1; return mesh;
}

/* a lighter copy of a crown for trees far away or for phones: fewer, larger leaf cards / only the thick branches */
export function thinLeaves(geo, every, grow) {
  const out = new THREE.BufferGeometry(), quads = geo.attributes.position.count / 4, keep = [];
  for (let q = 0; q < quads; q += every) keep.push(q);
  for (const [n, a] of Object.entries(geo.attributes)) { const k = a.itemSize, o = new Float32Array(keep.length * 4 * k); keep.forEach((q, i) => o.set(a.array.subarray(q * 4 * k, (q + 1) * 4 * k), i * 4 * k)); out.setAttribute(n, new THREE.BufferAttribute(o, k)); }
  const p = out.attributes.position.array, ix = [];
  for (let i = 0; i < keep.length; i++) { const b = i * 12; for (let j = 0; j < 3; j++) { const c = (p[b + j] + p[b + 3 + j] + p[b + 6 + j] + p[b + 9 + j]) / 4; for (let v = 0; v < 4; v++) p[b + v * 3 + j] = c + (p[b + v * 3 + j] - c) * grow; } }
  const src = geo.index.array, first = Array.from(src.slice(0, 6)); for (let i = 0; i < keep.length; i++) for (const v of first) ix.push(v + i * 4);
  out.setIndex(ix); return out;
}
