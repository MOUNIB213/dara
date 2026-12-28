// يرسم اللوحة والتيار بـ WebGL2. القطع من board.js، وكل قطعة مستطيل يحسب المظلّل شكلها.
import { KIND } from './board.js';

const COMMON = `#version 300 es
precision highp float;
uniform vec2 uSize; uniform float uTop, uTime, uHead, uDpr; uniform vec3 uPointer; uniform vec3 uBuild; uniform vec2 uZone;
`;
const PART_VS = COMMON + `
layout(location=0) in vec4 a; layout(location=1) in vec4 b;
uniform float uGrow;
out vec2 vP; flat out vec4 vA; flat out vec4 vB; flat out float vSeed;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  bool box = b.w == 2. || b.w == 5.;
  vec2 d = a.zw - a.xy, m = (a.xy + a.zw) * .5; float l = length(d);
  float g = b.w == 7. ? 12. : uGrow; vec2 p;
  if (box) p = m + q * (abs(d) * .5 + g);
  else { vec2 u = l > .02 ? d / l : vec2(1, 0); float r = b.x * 1.5 + g; p = m + u * q.x * (l * .5 + r) + vec2(-u.y, u.x) * q.y * r; }
  vP = p; vA = a; vB = b; vSeed = fract(sin(float(gl_InstanceID) * 12.9898) * 43758.5453);
  gl_Position = vec4(p.x / uSize.x * 2. - 1., 1. - (p.y - uTop) / uSize.y * 2., 0, 1);
}`;
const SHAPE = `
in vec2 vP; flat in vec4 vA; flat in vec4 vB; flat in float vSeed; out vec4 o;
float box(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
// حين تُركَّب شريحة جديدة تُحفر مساراتها من مركزها إلى الخارج
float built() { return vP.y < uZone.x || vP.y > uZone.y ? 1. : step(length((vP - uBuild.xy) * vec2(.8, 1.)), uBuild.z); }
float front() { return vP.y < uZone.x || vP.y > uZone.y ? 0. : exp(-abs(length((vP - uBuild.xy) * vec2(.8, 1.)) - uBuild.z) / 9.); }
float charge() { vec2 d = vP - uPointer.xy; return exp(-dot(d, d) / 30000.); }
`;
const PART_FS = COMMON + SHAPE + `
uniform float uPass;
void main() {
  float k = vB.w, r = vB.x, px = 1. / uDpr; vec2 ab = vA.zw - vA.xy, ap = vP - vA.xy;
  if (built() < .5) discard;
  if (k == 2. || k == 5.) {
    vec2 m = (vA.xy + vA.zw) * .5; float d = box(vP - m, abs(ab) * .5, r);
    if (uPass < .5) { o = vec4(0, .03, .12, 1) * smoothstep(7., -2., d) * .55; return; }
    vec2 h = (vP - m) / (abs(ab) * .5 + .001);
    vec3 c = k == 2. ? mix(vec3(.60, .66, .73), vec3(.93, .96, .99), smoothstep(.9, -.5, h.y + h.x * .3)) : vec3(.085, .1, .13) + .1 * smoothstep(-.7, -1., h.y);
    if (k == 2.) c = mix(c, vec3(.72, .9, 1.), smoothstep(0., 60., uHead - vB.y) * .45);
    float al = smoothstep(px, -px, d); o = vec4(c, 1) * al; gl_FragDepth = .5; return;
  }
  float t = clamp(dot(ap, ab) / max(dot(ab, ab), 1e-4), 0., 1.), d = length(ap - ab * t);
  if (k == 7.) { if (uPass < .5) discard; float w = exp(-d / 1.1) + .25 * exp(-d / 4.); o = vec4(vec3(.75, .92, 1.) * w, w * .7) * vB.y; gl_FragDepth = 0.; return; }
  if (k == 3.) { if (uPass < .5) discard; o = vec4(.9, .95, 1., 1) * .82 * smoothstep(r + px, r - px, d); gl_FragDepth = .9; return; }
  if (uPass < .5) { // الفراغ المحفور حول النحاس، وظله
    float gut = k == 4. ? 5. : 3.2; o = vec4(.012, .1, .36, 1) * smoothstep(r + gut + 1., r + gut - 1., d) * .92; return; }
  float s = mix(vB.y, vB.z, t), lit = smoothstep(-8., 40., uHead - s), near = charge() * uPointer.z;
  if ((k == 1. || k == 6.) && d > r + px) discard;
  if (k == 1. || k == 6.) {
    vec3 c = mix(vec3(.62, .68, .75), vec3(.95, .97, 1.), clamp(.5 - (vP.y - vA.y) / r * .5, 0., 1.));
    c = mix(c, vec3(.78, .93, 1.), lit * .6 + near * .3);
    float hole = r * (k == 6. ? .66 : .46); c = mix(k == 6. ? vec3(.80, .85, .91) : vec3(.01, .06, .2), c, smoothstep(hole - px, hole + px, d));
    o = vec4(c, 1) * smoothstep(r + px, r - px, d); gl_FragDepth = k == 6. ? .01 : .02; return;
  }
  vec2 u = length(ab) > .02 ? normalize(ab) : vec2(1, 0), n = vec2(-u.y, u.x), q = ap - ab * t;
  float side = dot(q, n) / r, e = d / r;
  float light = dot(normalize(q + 1e-4), normalize(vec2(-.35, -1.))) * e * e;
  if (d > r + px) discard;
  vec3 c = vec3(.74, .47, .33) * (.86 + .34 * light) + vec3(.3, .2, .16) * pow(max(0., 1. - abs(side + .45) * 2.4), 2.) * (k == 4. ? 1. : .5);
  // التيار: لبّ أبيض يميل نحو شحنة الماوس كما تميل الشحنات الحقيقية على سطح الموصل
  vec2 toward = uPointer.xy - vP; float lean = dot(normalize(toward + 1e-3), n) * charge() * uPointer.z * .62;
  float core = exp(-pow(abs((t > 0. && t < 1. ? side : e) - lean) / (k == 4. ? .42 : .8), 2.) * 1.6);
  float run = fract((s * 1.0 - uTime * 150.) / 260. + (k == 4. ? 0. : vSeed * .0)); run = exp(-pow((1. - run) * 7., 2.)) * smoothstep(1., .93, run);
  c = mix(c, mix(vec3(.18, .55, .98), vec3(.9, .98, 1.), core), lit * (.35 + .65 * core));
  c += vec3(.5, .8, 1.) * (run * lit * (k == 4. ? .18 : .5) + near * .5 * (1. - lit * .6));
  c = mix(c, vec3(1), front() * step(uBuild.z, 2000.));
  o = vec4(min(c, 1.), 1) * smoothstep(r + px, r - px, d); gl_FragDepth = .05 + min(e, 1.5) * .4;
}`;
const GLOW_FS = COMMON + SHAPE + `
void main() {
  float k = vB.w, r = vB.x; if (k == 2. || k == 5. || k == 3. || k == 6. || built() < .5) discard;
  vec2 ab = vA.zw - vA.xy, ap = vP - vA.xy; float t = clamp(dot(ap, ab) / max(dot(ab, ab), 1e-4), 0., 1.), d = max(0., length(ap - ab * t) - r);
  if (k == 7.) { o = vec4(vec3(.5, .8, 1.) * exp(-d / 5.) * vB.y * .8, 1); return; }
  float s = mix(vB.y, vB.z, t), lit = smoothstep(-8., 40., uHead - s), run = fract((s - uTime * 150.) / 260.); run = exp(-pow((1. - run) * 6., 2.)) * smoothstep(1., .9, run);
  float edge = exp(-pow((uHead - s) / 46., 2.)), near = charge() * uPointer.z;
  float w = k == 4. ? 1. : .62, wide = k == 4. ? 19. : 8.;
  float f = exp(-d / wide) * (1. - smoothstep(4., 33., d));
  o = vec4(vec3(.13, .46, .95) * f * (lit * w * (.75 + .5 * near) + near * .5) + vec3(.4, .72, 1.) * f * (lit * run * (k == 4. ? .25 : .7) + edge * .9 + front() * step(uBuild.z, 2000.)), 1);
}`;
const FULL_VS = `#version 300 es
out vec2 uv; void main() { uv = vec2(gl_VertexID & 1, gl_VertexID >> 1); gl_Position = vec4(uv * 2. - 1., 0, 1); }`;
const BOARD_FS = COMMON + `
in vec2 uv; out vec4 o;
float h(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
void main() {
  vec2 p = vec2(uv.x * uSize.x, uTop + (1. - uv.y) * uSize.y);
  // قماش الألياف الزجاجية تحت الطلاء الأزرق
  vec2 w = p / 5.; float over = step(.5, fract((floor(w.x) + floor(w.y)) * .5));
  vec2 f = fract(w) - .5; float thread = over > .5 ? cos(f.x * 3.14159) : cos(f.y * 3.14159);
  float cloud = n(p / 340.) * .6 + n(p / 120. + 7.) * .4;
  vec3 c = mix(vec3(.028, .205, .60), vec3(.05, .29, .76), cloud) * (.955 + .06 * thread);
  vec2 d = p - uPointer.xy; float spot = exp(-dot(d, d) / 90000.);
  c += vec3(.05, .16, .26) * spot * (.35 + .65 * uPointer.z) * (.85 + .3 * thread);
  float screen = (p.y - uTop) / uSize.y; c *= 1.05 - .16 * abs(screen - .4);
  o = vec4(c + (h(p) - .5) * .012, 1);
}`;
const ADD_FS = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D uGlow; out vec4 o; void main() { o = vec4(texture(uGlow, uv).rgb, 0); }`;

function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join('') || gl.getProgramInfoLog(p));
  const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const { name } = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name); }
  return { p, u };
}

/** يعيد null إن لم يتوفر WebGL2، فيستعمل الموقع الرسم البسيط. */
export function createBoard(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, depth: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  let part, glow, board, add;
  try { part = program(gl, PART_VS, PART_FS); glow = program(gl, PART_VS, GLOW_FS); board = program(gl, FULL_VS, BOARD_FS); add = program(gl, FULL_VS, ADD_FS); } catch (e) { console.error(e); return null; }
  const buffer = gl.createBuffer(), vao = gl.createVertexArray(), empty = gl.createVertexArray(), tex = gl.createTexture(), fbo = gl.createFramebuffer();
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(i, 1); }
  let count = 0, size = [1, 1], pixels = [1, 1], gw = 1, gh = 1, dpr = 1;
  const SPARKS = 48; let room = 0;

  const use = ({ p, u }, s) => {
    gl.useProgram(p); gl.uniform2f(u.uSize, ...size); gl.uniform1f(u.uTop, s.top); gl.uniform1f(u.uTime, s.time); gl.uniform1f(u.uHead, s.head); gl.uniform1f(u.uDpr, dpr);
    gl.uniform3f(u.uPointer, ...s.pointer); gl.uniform3f(u.uBuild, ...(s.build?.at || [0, 0, 1e5])); gl.uniform2f(u.uZone, ...(s.build?.zone || [1e9, 1e9]));
    return u;
  };
  return {
    get lost() { return gl.isContextLost(); },
    setParts(data) { // يبقى مكان في الآخر للشرر الذي يتغير كل إطار
      room = data.length; gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, (data.length + SPARKS * 8) * 4, gl.DYNAMIC_DRAW); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data); count = data.length / 8;
    },
    resize(w, h, ratio) {
      dpr = ratio; size = [w, h]; pixels = [Math.round(w * dpr), Math.round(h * dpr)]; [canvas.width, canvas.height] = pixels;
      gw = Math.max(1, Math.round(w / 2.4)); gh = Math.max(1, Math.round(h / 2.4));
      gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gw, gh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },
    draw(s) {
      if (gl.isContextLost()) return;
      const sparks = s.sparks?.slice(0, SPARKS * 8) || [];
      if (sparks.length) { gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferSubData(gl.ARRAY_BUFFER, room * 4, new Float32Array(sparks)); }
      const n = count + sparks.length / 8;
      // الوهج في صورة صغيرة، ويؤخذ الأقوى لا المجموع حتى لا تحترق المنعطفات
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, gw, gh); gl.disable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
      let u = use(glow, s); gl.uniform1f(u.uGrow, 34); gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, ...pixels); gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
      use(board, s); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      u = use(part, s); gl.uniform1f(u.uGrow, 7); gl.bindVertexArray(vao);
      gl.uniform1f(u.uPass, 0); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      gl.useProgram(add.p); gl.bindVertexArray(empty); gl.bindTexture(gl.TEXTURE_2D, tex); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.useProgram(part.p); gl.bindVertexArray(vao); gl.uniform1f(u.uPass, 1); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.disable(gl.DEPTH_TEST);
    },
  };
}

/** رسم بسيط لمن لا يعمل عنده WebGL: القطع نفسها مرة واحدة، والتيار فيها كلها. */
export function paintBoard(canvas, data, w, h) {
  const k = Math.min(devicePixelRatio, 1.5, 16000 / h), g = canvas.getContext('2d');
  canvas.width = w * k; canvas.height = h * k; g.scale(k, k); g.lineCap = 'round';
  g.fillStyle = '#0b43a8'; g.fillRect(0, 0, w, h);
  for (const pass of [0, 1]) for (let i = 0; i < data.length; i += 8) {
    const [x0, y0, x1, y1, r, , , kind] = data.subarray(i, i + 8);
    if (kind === KIND.pad || kind === KIND.part) { if (pass) { g.fillStyle = kind === KIND.pad ? '#cbd5df' : '#15181d'; g.fillRect(x0, y0, x1 - x0, y1 - y0); } continue; }
    if (kind === KIND.silk && !pass) continue;
    g.strokeStyle = pass ? { [KIND.silk]: '#dce8f5', [KIND.via]: '#cbd5df', [KIND.hole]: '#cbd5df' }[kind] || '#cfeaff' : '#083284';
    g.lineWidth = r * 2 + (pass ? 0 : 6); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    if (pass && (kind === KIND.via || kind === KIND.hole)) { g.strokeStyle = '#062a6b'; g.lineWidth = r; g.stroke(); }
  }
}
