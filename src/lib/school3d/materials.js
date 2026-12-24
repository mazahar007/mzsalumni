import * as THREE from 'three';

/* Sunlight and sky light were calculated beforehand (Blender Cycles, see source/school3d) and stored in light maps:
   tSun = how much direct sun reaches a spot, tInd = light from the sky + light bounced off walls and ground.
   The browser only adds the fine surface relief, the moving gate's shadow and reflections. That is what keeps it both
   realistic and light enough for phones. */
export const SUN = new THREE.Vector3(.4826, .7415, .4662).normalize();      // three.js axes: x right, y up, z towards the street
const SRGB = c => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace);

const PEEL = /* glsl */`
  { float w = texture2D(tNoise, vec2(vWp.x + vWp.z, vWp.y * .8) * .9).r * .55 + texture2D(tNoise, vec2(vWp.x - vWp.z, vWp.y) * .23).g * .55, hb = 1. - smoothstep(1.2, 2.9, vWp.y); float k = smoothstep(.86 - .13 * hb, .90 - .13 * hb, w) * .75 * smoothstep(1.4, .9, abs(vWp.z)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.52, .46, .41) * (.7 + .5 * texture2D(tNoise, vWp.xy * 2.1).b), k); }`;
const LIGHT_PARS = /* glsl */`
  uniform sampler2D tSun, tInd, tNoise; varying vec2 vLm; varying vec3 vWp;
`;
export function sunlit(chunk) { return chunk.replace(/RE_Direct\( directLight,/g, 'directLight.color *= sunVis; RE_Direct( directLight,'); }

function patch(mat, u, { vertex = '', albedo = '', ground = false }) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${ground ? '' : 'attribute vec2 uv1;'} varying vec2 vLm; varying vec3 vWp;`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n vLm = ${ground ? 'uv' : 'uv1'}; vWp = (modelMatrix * vec4(transformed, 1.)).xyz; ${vertex}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${LIGHT_PARS}${mat.userData.pars || ''}`)
      .replace('#include <map_fragment>', ground ? albedo : `#include <map_fragment>\n${albedo}`)
      .replace('#include <lights_fragment_begin>', `
        vec3 ind = texture2D(tInd, vLm).rgb;
        float sunVis = min(texture2D(tSun, vLm).g / max(dot(normalize(vNormal) * faceDirection, directionalLights[0].direction), .06), 1.);
        ${sunlit(THREE.ShaderChunk.lights_fragment_begin)}`)
      .replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', 'irradiance += ind * PI * uInd;')
        + '\n radiance *= min(1., dot(ind, vec3(1.1)));');
    sh.fragmentShader = sh.fragmentShader.replace('uniform sampler2D tSun', 'uniform float uInd; uniform sampler2D tSun');
  };
  mat.customProgramCacheKey = () => (ground ? 'g' : 's') + albedo.length + vertex.length;
  return mat;
}

/* photographic tone curve: AgX (soft highlights, no neon colours) with a little more contrast */
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
  'vec3 CustomToneMapping( vec3 color ) { vec3 c = AgXToneMapping( color ); c = pow( c, vec3( 1.28 ) ) * 1.10; float l = dot( c, vec3( .2126, .7152, .0722 ) ); return clamp( mix( vec3( l ), c, 1.13 ), 0., 1. ); }');

/* name: [colour, texture, size of one tile in metres, normal map, strength, roughness, dirt] */
const SPEC = {
  brick:  [[136, 50, 45], 'brick', 1.9, 'brick_n', 1.1, .8, .6], redp: [[142, 52, 47], 'plaster', 2.4, 'plaster_n', .7, .75, .6], redt: [[146, 34, 28], 'plaster', 2.4, 'plaster_n', .2, .35, .3],
  white:  [[232, 228, 216], 'plaster', 2.8, 'plaster_n', .7, .85, .5], whited: [[224, 220, 212], 'plaster', 3.1, 'plaster_n', 1, .9, .9], whitec: [[236, 234, 228], 'plaster', 2.2, 'plaster_n', .4, .7, .35],
  cream:  [[212, 200, 174], 'aged', 3.4, 'plaster_n', 1.1, .92, .7], conc: [[164, 156, 142], 'conc', 2.2, 'plaster_n', 1, .92, .7], concd: [[120, 113, 102], 'conc', 2.6, 'plaster_n', 1.2, .95, 1.1], concf: [[166, 160, 147], 'drive', 2.6, 'drive_n', .5, .85, .5],
  greyp:  [[196, 195, 190], 'plaster', 3.6, 'plaster_n', .8, .88, .6], yellowp: [[206, 188, 132], 'plaster', 2.8, 'plaster_n', .8, .88, .8], yellow: [[206, 146, 54], 'plaster', 2, 'plaster_n', .4, .8, .4], tile: [[224, 219, 206], 'plaster', 2, null, 0, .4, .3],
  green:  [[24, 66, 46], 'plaster', 1.2, null, 0, .55, .4], teal: [[58, 112, 110], 'plaster', 1.6, null, 0, .6, .4], maroon: [[104, 20, 24], 'plaster', 2, null, 0, .5, .3], black: [[26, 26, 28], 'plaster', 2, null, 0, .5, .2], dark: [[22, 23, 25], 'plaster', 2, null, 0, .4, .2],
  soil:   [[84, 60, 42], 'dirt', 1.2, null, 0, 1, 0], steel: [[214, 214, 208], 'plaster', 1.2, null, 0, .45, .3], steelg: [[122, 124, 124], 'plaster', 1.2, null, 0, .5, .3], sheet: [[190, 192, 194], 'plaster', 2, 'plaster_n', .25, .42, .4], brass: [[168, 132, 62], 'plaster', 1, null, 0, .35, .2]
};
const MEAN = { brick: .72, plaster: .78, conc: .62, aged: .66, drive: .66, dirt: .5 };
const lin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;

const GRIME = /* glsl */`
  { vec3 nz = texture2D(tNoise, vec2(vWp.x + vWp.z, vWp.y * .8 + (vWp.x - vWp.z) * .3) * .11).rgb, nf = texture2D(tNoise, vec2(vWp.x + vWp.z, vWp.y * .35) * .42).rgb;
    float g = smoothstep(.45, .85, nz.r * .6 + nf.g * .4) * .30 + exp(-max(vWp.y, 0.) * 3.2) * (.25 + .5 * nf.r) * .75;
    diffuseColor.rgb *= mix(vec3(1.), vec3(.47, .43, .37), clamp(g * uDirt, 0., .85)); diffuseColor.rgb *= .84 + .30 * nz.g; }`;

export function wallMaterial(name, tx, u) {
  const s = SPEC[name] || SPEC.white, col = SRGB(s[0]), k = 1 / lin(MEAN[s[1]]);
  const m = new THREE.MeshStandardMaterial({ map: tx[s[1]], roughness: s[5], metalness: name === 'brass' ? .8 : 0, envMapIntensity: .55 });
  if (s[3]) { m.normalMap = tx[s[3]]; m.normalScale.setScalar(s[4]); }
  m.color = col.multiplyScalar(k); m.name = name;
  m.userData.pars = 'uniform float uDirt;'; m.userData.tile = s[2];
  return patch(m, { ...u, uDirt: { value: s[6] } }, { albedo: name === 'brick' ? PEEL + GRIME : GRIME });
}
export function boardMaterial(tx, u) {
  const m = new THREE.MeshStandardMaterial({ map: tx.board, roughness: .5, envMapIntensity: .15 }); m.userData.pars = 'uniform float uDirt;';
  return patch(m, { ...u, uDirt: { value: 0 } }, { albedo: GRIME });
}

/* ---- the ground: grass, worn earth and the concrete drive melt into each other along ragged edges ---- */
export function groundMaterial(tx, u) {
  const m = new THREE.MeshStandardMaterial({ map: tx.grass, normalMap: tx.drive_n, roughness: .95, envMapIntensity: .3 });
  m.normalScale.setScalar(.55);
  m.userData.pars = 'uniform sampler2D tMask, tDirt, tDrive;';
  const a = /* glsl */`
    vec2 w = vWp.xz; vec4 mk = texture2D(tMask, vLm); vec3 n1 = texture2D(tNoise, w * .035).rgb, n2 = texture2D(tNoise, w * .31).rgb;
    float e = (n1.r - .5) * .45 + (n2.g - .5) * .55;
    float gW = smoothstep(.34, .66, mk.r + e * .8), cW = smoothstep(.38, .62, mk.g + e * .42);
    vec3 gr = texture2D(map, w * .43).rgb * .62 + texture2D(map, w.yx * .127).rgb * .38;
    gr *= mix(vec3(.74, .84, .62), vec3(1.12, 1.03, .70), smoothstep(.3, .75, n1.g)) * (.82 + .36 * n2.r) * 1.12;
    vec3 di = texture2D(tDirt, w * .37).rgb * mix(vec3(.92, .88, .80), vec3(1.16, 1.08, .96), n1.b) * 1.02;
    float dv = texture2D(tDrive, w * .23).g * .65 + texture2D(tDrive, w.yx * .071).g * .35;
    vec3 co = vec3(.505, .465, .395) * dv * 2.25; co = mix(co, di * 1.05, smoothstep(.52, .80, n1.r * .5 + n2.b * .5) * .65); co *= .86 + .28 * n1.g;
    vec2 jt = abs(fract(vec2(vWp.x * .24 + .1, vWp.z * .25)) - .5); float seam = smoothstep(.4955, .4985, max(jt.x * step(vWp.z, 3.), jt.y)); co *= 1. - .30 * seam * step(vWp.z, 2.5);
    vec3 al = mix(di, gr, gW); al = mix(al, co, cW);
    diffuseColor.rgb *= al;`;
  patch(m, { ...u, tMask: { value: tx.mask }, tDirt: { value: tx.dirt }, tDrive: { value: tx.drive } }, { ground: true, albedo: a });
  return m;
}

/* ---- things without a light map (gate leaves, flag, poles far away) ---- */
export function plainMaterial(name, tx, u, gate = false) {
  const s = SPEC[name] || SPEC.steel, m = new THREE.MeshStandardMaterial({ map: tx[s[1]], color: SRGB(s[0]).multiplyScalar(1 / lin(MEAN[s[1]])), roughness: s[5], metalness: name === 'brass' ? .8 : 0, envMapIntensity: .9 });
  if (s[3]) { m.normalMap = tx[s[3]]; m.normalScale.setScalar(s[4]); }
  m.userData.tile = s[2];
  if (gate) shadeGate(m, u, s[6]);
  return m;
}
/* the gate leaves stand in the shade of the arch or in the sun depending on how far they are open: traced exactly, per pixel */
export function shadeGate(m, u, dirt = .3) {
  m.onBeforeCompile = sh => {
    sh.uniforms.tNoise = u.tNoise; sh.uniforms.uSunW = { value: SUN };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vWp;').replace('#include <project_vertex>', '#include <project_vertex>\n vWp = (modelMatrix * vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
      varying vec3 vWp; uniform vec3 uSunW; uniform sampler2D tNoise;
      float inArch(vec2 q) { float hw = 2., e = q.y < 3.3 ? hw - abs(q.x) : (1. - length(vec2(q.x / hw, (q.y - 3.3) / 1.62))) * 1.7; return max(smoothstep(-.02, .02, e), smoothstep(6., 6.05, q.y)); }
      float archSun(vec3 p) { float l = 1.; for (int i = 0; i < 2; i++) { float zp = i == 0 ? .5 : -.5; float t = (zp - p.z) / uSunW.z; if (t > 0.) l *= inArch(p.xy + uSunW.xy * t); } return l; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n { float nz = texture2D(tNoise, vec2(vWp.x + vWp.z, vWp.y) * .7).r, r = texture2D(tNoise, vec2(vWp.x + vWp.z, vWp.y) * 2.3).g; diffuseColor.rgb *= mix(vec3(1.), vec3(.62, .46, .33), smoothstep(.58, .9, nz * .6 + r * .4 + exp(-vWp.y * 5.) * .25) * ${dirt.toFixed(2)} * 1.6); }`)
      .replace('#include <lights_fragment_begin>', `float sunVis = archSun(vWp);\n${sunlit(THREE.ShaderChunk.lights_fragment_begin)}`);
  };
  m.customProgramCacheKey = () => 'gate' + dirt;
}

export function skyMaterial(map, u0) {
  return new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: true, toneMapped: false, fog: false, uniforms: { map: { value: map }, uRot: { value: u0 }, uHaze: { value: new THREE.Color() }, uWarm: { value: 0 } },
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */`varying vec3 d; uniform sampler2D map; uniform float uRot, uWarm; uniform vec3 uHaze;
      void main(){ vec3 n = normalize(d); float az = atan(-n.z, n.x), el = asin(clamp(n.y, -1., 1.)); float u = .5 - az / 6.2831853 + uRot, v = (.5 - el / 3.14159265) / .56;
        vec2 dx = dFdx(vec2(az, el)), dy = dFdy(vec2(az, el)); if (abs(dx.x) > 1.) dx.x = 0.; if (abs(dy.x) > 1.) dy.x = 0.;
        vec3 c = textureGrad(map, vec2(u, 1. - v), dx * vec2(-.159, .568), dy * vec2(-.159, .568)).rgb;
        c = mix(c, uHaze * 1.03, .20 + .70 * exp(-max(el, 0.) * 5.)); if (el < 0.) c = uHaze; c = mix(c, c * vec3(1.10, .99, .86), uWarm);
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }` });
}
