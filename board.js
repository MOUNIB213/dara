// هندسة اللوحة: مسارات وثقوب ونقاط لحام بإحداثيات الصفحة. لا يعرف هذا الملف شيئاً عن WebGL.
import { seeded } from './model.js';

export const KIND = { trace: 0, via: 1, pad: 2, silk: 3, name: 4, part: 5, hole: 6 };
const SIZE = 8; // لكل قطعة: x0 y0 x1 y1، نصف العرض، وقت وصول التيار في أولها وآخرها، النوع

/** قائمة القطع التي تُرسم. s هو «وقت» وصول التيار، بوحدة بكسل السكرول. */
export function createParts() {
  const data = []; let count = 0;
  const seg = (x0, y0, x1, y1, r, s0, s1, kind) => { data.push(x0, y0, x1, y1, r, s0, s1, kind); };
  return {
    /** مسار من نقاط، يصل التيار أوله عند s0 وآخره عند s1. */
    trace(points, s0, s1, r = 1.7, kind = KIND.trace) {
      let total = 0; for (let i = 1; i < points.length; i++) total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
      let at = 0;
      for (let i = 1; i < points.length; i++) {
        const [a, b] = [points[i - 1], points[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!len) continue;
        seg(...a, ...b, r, s0 + (s1 - s0) * at / total, s0 + (s1 - s0) * (at + len) / total, kind); at += len;
      }
      if (kind === KIND.trace) count++;
    },
    via(x, y, s, r = 4.6) { seg(x, y, x + .01, y, r, s, s, KIND.via); },
    pad(x0, y0, x1, y1, s, r = 3) { seg(x0, y0, x1, y1, r, s, s, KIND.pad); },
    line(points, r = 1) { for (let i = 1; i < points.length; i++) seg(...points[i - 1], ...points[i], r, 0, 0, KIND.silk); },
    part(x0, y0, x1, y1, r) { seg(x0, y0, x1, y1, r, 0, 0, KIND.part); },
    hole(x, y, r) { seg(x, y, x + .01, y, r, 0, 0, KIND.hole); },
    get traces() { return count; },
    data: () => new Float32Array(data), size: SIZE,
  };
}

/** يزيح مساراً إلى جانبه مسافة d، فتبقى الخطوط متوازية عند المنعطفات. */
export function offset(points, d) {
  const dir = points.slice(1).map((p, i) => { const x = p[0] - points[i][0], y = p[1] - points[i][1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; });
  return points.map((p, i) => {
    const a = dir[Math.max(0, i - 1)], b = dir[Math.min(dir.length - 1, i)], nx = -(a[1] + b[1]), ny = a[0] + b[0], l2 = nx * nx + ny * ny;
    const k = l2 < .2 ? 0 : 2 / l2; // طول وتر الزاوية
    return [p[0] + nx * k * d, p[1] + ny * k * d];
  });
}

/**
 * يصل صفاً من النقاط بصف تحته دون أي تقاطع: ينزل كل مسار، ثم يعبر في قناته، ثم ينزل.
 * الترتيب من اليسار إلى اليمين نفسه في الصفين. channel هو ارتفاع أول قناة.
 */
export function connect(from, to, channel, pitch = 11, bend = 46) {
  const right = from.map((_, i) => i).filter((i) => to[i].x > from[i].x + 1).reverse(), left = from.map((_, i) => i).filter((i) => to[i].x < from[i].x - 1);
  return from.map((a, i) => {
    const b = to[i], dx = b.x - a.x, rank = Math.max(right.indexOf(i), left.indexOf(i));
    if (rank < 0) return [[a.x, a.y], [b.x, b.y]];
    const y = channel + rank * pitch, c = Math.abs(dx) < bend * 2 + 26 ? Math.abs(dx) / 2 : bend, way = Math.sign(dx);
    return [[a.x, a.y], [a.x, y - c], [a.x + way * c, y], [b.x - way * c, y], [b.x, y + c], [b.x, b.y]];
  });
}

export const row = (cx, y, n, pitch) => Array.from({ length: n }, (_, i) => ({ x: cx + (i - (n - 1) / 2) * pitch, y }));

/**
 * مروحة مسارات تتولد من اسم: الاسم نفسه يعطي الشكل نفسه دائماً.
 * box الشريحة، reach أقصى مدى لكل جهة، free أرقام الأرجل الحرة في كل جهة.
 */
export function fan(name, box, reach, free, pitch = 11) {
  const r = seeded(name || '؟'), out = [];
  const sides = {
    left: { at: (i) => [box.x, free.y[i]], d: [-1, 0], t: [0, 1] }, right: { at: (i) => [box.x + box.w, free.y[i]], d: [1, 0], t: [0, 1] },
    top: { at: (i) => [free.x[i], box.y], d: [0, -1], t: [1, 0] }, bottom: { at: (i) => [free.x[i], box.y + box.h], d: [0, 1], t: [1, 0] },
  };
  for (const [side, { at, d, t }] of Object.entries(sides)) {
    const list = free[side]; if (!list?.length || !(reach[side] > 24)) { r(); r(); r(); continue; }
    // تنقسم الأرجل المتجاورة مجموعتين: واحدة تميل يميناً والأخرى يساراً
    const groups = []; for (const i of list) { const g = groups.at(-1); if (g && i === g.at(-1) + 1) g.push(i); else groups.push([i]); }
    for (const [g, group] of groups.entries()) { // حول التيار: ما على يساره يميل يساراً، وما على يمينه يميناً
      const cut = groups.length === 1 ? Math.round(group.length * (.25 + r() * .5)) : g === 0 ? group.length : 0;
      [group.slice(0, cut), group.slice(cut)].forEach((g, half) => {
        const way = half ? 1 : -1, n = g.length; if (!n) return;
        const first = 10 + r() * 16, slant = 14 + r() * 40, flat = r() < .45;
        g.forEach((pin, j) => {
          const rank = way < 0 ? j : n - 1 - j, [x, y] = at(pin), far = reach[side] - 8 - (j % 2) * 13;
          const a = Math.min(far, first + (n > 1 ? rank * pitch * .8 : 0) + 6), c = Math.min(slant + r() * 22, Math.max(6, far - a)), tail = flat ? 8 + r() * 46 : Math.min(8 + r() * 60, Math.max(0, far - a - c));
          const p1 = [x + d[0] * a, y + d[1] * a], p2 = [p1[0] + (d[0] + t[0] * way) * c, p1[1] + (d[1] + t[1] * way) * c];
          const p3 = flat ? [p2[0] + t[0] * way * tail, p2[1] + t[1] * way * tail] : [p2[0] + d[0] * tail, p2[1] + d[1] * tail];
          out.push([[x, y], p1, p2, p3]);
        });
      });
    }
  }
  return out;
}

// ---- الاسم مساراتٍ. الوحدة مربع، وص يزيد إلى الأعلى، ومن اليمين إلى اليسار في العربية.

const box2 = [[0, 1.9], [.5, 2.4], [1.5, 2.4], [2, 1.9]];
const LETTERS = {
  M: { w: 3.2, p: [[[0, 0], [0, 4], [1.6, 2.4], [3.2, 4], [3.2, 0]]] },
  o: { w: 2, p: [[[1.45, 0], [.5, 0], ...box2, [2, .5], [1.75, .25]]] },
  u: { w: 2, p: [[[0, 2.4], [0, .5], [.5, 0], [1.5, 0], [2, .5], [2, 2.4]]] },
  n: { w: 2, p: [[[0, 0], ...box2, [2, 0]]] },
  i: { w: 0, p: [[[0, 0], [0, 2.4]]], v: [[0, 3.5]] },
  b: { w: 2, p: [[[0, 4], [0, .5], [.5, 0], [1.5, 0], [2, .5], [2, 1.9], [1.5, 2.4], [.75, 2.4]]] },
  K: { w: 2.3, p: [[[0, 0], [0, 4]], [[2.3, 4], [.55, 2.25], [.55, 1.75], [2.3, 0]]] },
  h: { w: 2, p: [[[0, 4], [0, 0]], [[.55, 2.4], [1.5, 2.4], [2, 1.9], [2, 0]]] },
  a: { w: 2, p: [[[2, 0], [2, 1.9], [1.5, 2.4], [.5, 2.4], [0, 1.9], [0, .5], [.5, 0], [1.3, 0]]] },
  l: { w: .5, p: [[[0, 4], [0, .5], [.5, 0]]] },
  d: { w: 2, p: [[[2, 4], [2, .5], [1.5, 0], [.5, 0], [0, .5], [0, 1.9], [.5, 2.4], [1.25, 2.4]]] },
};
const T = .26; // ارتفاع سنّ الحرف عن محور السطر: يبدأ من حافته لا من وسطه
const ARABIC = [
  { w: 11, p: [ // منيب
    [[1.3, 0], [.5, 0], [0, .5], [0, 1.6], [.5, 2.1], [1.6, 2.1], [2.1, 1.6], [2.1, .5], [2.6, 0], [10.5, 0], [11, .5], [11, 2.2]],
    [[4.4, T], [4.4, 2.2]], [[7, T], [7, 2.2]]],
  v: [[4.4, 3.2], [6.6, -1.1], [7.5, -1.1], [9.2, -1.1]] },
  { w: 14.6, p: [ // خالدي
    [[2.9, 1.35], [2.9, 2.2], [.4, 2.2], [.4, 1.9], [2.3, 0], [4.3, 0], [4.8, .5], [4.8, 4.4]],
    [[6.6, 4.4], [6.6, .5], [7.1, 0], [9.5, 0]], [[8.1, T], [8.1, 1.2], [9.1, 2.2]],
    [[10.7, 2.1], [11.8, 2.1], [12.3, 1.6], [12.3, 1.4], [11.8, .9], [11.1, .9], [10.6, .4], [10.6, -.7], [11.1, -1.2], [14.1, -1.2], [14.6, -.7], [14.6, .7]]],
  v: [[1.6, 3.3], [12.1, -2.3], [13.1, -2.3]] },
];
const english = (word) => { let w = 0; const p = [], v = []; for (const c of word) { const l = LETTERS[c]; l.p.forEach((s) => p.push(s.map(([x, y]) => [x + w, y]))); l.v?.forEach(([x, y]) => v.push([x + w, y])); w += l.w + 1.25; } return { w: w - 1.25, p, v }; };

/** الاسم داخل عرض معيّن: سطر واحد إن اتسع، وإلا فسطران. يعيد المسارات والثقوب والارتفاع. */
export function nameTraces(lang, width, max) {
  const ar = lang === 'ar', words = ar ? ARABIC : ['Mounib', 'Khaldi'].map(english), gap = 2.4;
  const oneLine = width / (words[0].w + words[1].w + gap + .6), stacked = width / (Math.max(...words.map((w) => w.w)) + .6), two = oneLine < 25;
  const u = Math.min(two ? stacked : oneLine, max), up = 4.75, down = ar ? 2.8 : .4, line = ar ? 6.1 : 5.5;
  const total = two ? 0 : (words[0].w + words[1].w + gap) * u, out = { paths: [], vias: [], unit: u, height: (up + down + (two ? line : 0)) * u, left: Infinity, right: -Infinity };
  let x = (width - total) / 2, y = up * u;
  words.forEach((w, i) => {
    if (two) { x = (width - w.w * u) / 2; y = (up + i * line) * u; }
    const place = ([px, py]) => [ar ? width - x - px * u : x + px * u, y - py * u];
    w.p.forEach((p) => out.paths.push(p.map(place))); w.v.forEach((p) => out.vias.push(place(p)));
    out.left = Math.min(out.left, ar ? width - x - w.w * u : x); out.right = Math.max(out.right, ar ? width - x : x + w.w * u);
    x += (w.w + gap) * u;
  });
  return out;
}

/** صورة صغيرة لشريحة اسم ومساراتها، للوحة التحكم ولأعلى صفحة التفاصيل. */
export function motif(canvas, name, W = 440, H = 220) {
  const k = 2, g = canvas.getContext('2d'), w = 150, h = 92, box = { x: (W - w) / 2, y: (H - h) / 2, w, h };
  canvas.width = W * k; canvas.height = H * k; g.scale(k, k);
  g.fillStyle = '#0c4fc0'; g.fillRect(0, 0, W, H);
  const xs = Array.from({ length: 11 }, (_, i) => box.x + 15 + i * 12), ys = Array.from({ length: 6 }, (_, i) => box.y + 16 + i * 12), all = (a) => a.map((_, i) => i);
  const reach = { left: box.x, right: box.x, top: box.y, bottom: box.y }, paths = fan(name, box, reach, { x: xs, y: ys, left: all(ys), right: all(ys), top: all(xs), bottom: all(xs) }, 9);
  g.lineJoin = 'round';
  for (const [style, width] of [['#083c99', 7], ['#cfeaff', 2.4]]) { g.strokeStyle = style; g.lineWidth = width; for (const p of paths) { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); } }
  for (const p of paths) { const [x, y] = p.at(-1); g.fillStyle = '#d5dee7'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); g.fillStyle = '#062a6b'; g.beginPath(); g.arc(x, y, 1.8, 0, 7); g.fill(); }
  g.fillStyle = '#c3ced9'; for (const x of xs) { g.fillRect(x - 2.5, box.y - 7, 5, h + 14); } for (const y of ys) g.fillRect(box.x - 7, y - 2.5, w + 14, 5);
  g.fillStyle = '#15181d'; g.fillRect(box.x, box.y, w, h);
  g.fillStyle = '#e9eef3'; g.font = '600 20px Changa, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, W / 2, H / 2 + 2, w - 16);
  return canvas;
}
