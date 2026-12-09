// 2.5D "depth" parallax for a photo: every pixel moves according to how far away it is (from an AI depth map),
// so when the camera walks forward the near ground grows faster than the distant trees and sky, and a small
// sideways move of the camera reveals real parallax. WebGL1, one full-screen quad; returns null if unavailable.

const VS = `attribute vec2 p; varying vec2 uv; void main(){ uv = vec2(p.x * .5 + .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }`;
const FS = `precision highp float;
varying vec2 uv; uniform sampler2D img, dep; uniform vec2 c, off; uniform float A;
// depth map: 1 = nearest, 0 = farthest; .35 is the "pivot" depth that keeps the arch-aligned framing
float m(float d){ return 1. + A * (d - .35); }
void main(){
  vec2 s = uv;
  for (int i = 0; i < 5; i++) {                 // find the source pixel that lands here (fixed-point iteration)
    float d = texture2D(dep, s).r;
    s = c + (uv - c - off * (1. - d)) / m(d);    // farther things slide more against the arch when the camera moves sideways
  }
  gl_FragColor = texture2D(img, clamp(s, 0., 1.));
}`;

function load(url) { return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; }); }

export async function createParallax(canvas, imgUrl, depthUrl, center = [.5, .65]) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const [im, dm] = await Promise.all([load(imgUrl), load(depthUrl)]);
  if (Math.max(im.width, im.height) > gl.getParameter(gl.MAX_TEXTURE_SIZE)) return null;
  const tex = (unit, source) => {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
  };
  tex(0, im); tex(1, dm);
  gl.uniform1i(gl.getUniformLocation(pr, 'img'), 0); gl.uniform1i(gl.getUniformLocation(pr, 'dep'), 1);
  gl.uniform2f(gl.getUniformLocation(pr, 'c'), center[0], center[1]);
  const uA = gl.getUniformLocation(pr, 'A'), uOff = gl.getUniformLocation(pr, 'off');
  let last = '', lost = false;
  canvas.addEventListener('webglcontextlost', () => { lost = true; });
  const fit = () => {                                 // render no sharper than needed (and never above the photo itself)
    const r = Math.min(1.5, devicePixelRatio || 1), w = Math.min(im.width, Math.round(canvas.clientWidth * r)), h = Math.round(w * im.height / im.width);
    if (w > 0 && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; last = ''; }
  };
  return {
    get lost() { return lost; },
    /** A = how much nearer things outgrow far things (0 = flat photo); ox, oy = how far the most distant point slides (photo units) */
    draw(A, ox, oy) {
      if (lost) return;
      fit();
      const key = A.toFixed(4) + ',' + ox.toFixed(5) + ',' + oy.toFixed(5) + ',' + canvas.width;
      if (key === last) return; last = key;   // nothing moved: keep the old frame
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1f(uA, A); gl.uniform2f(uOff, ox, oy);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    destroy() { const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); }
  };
}
