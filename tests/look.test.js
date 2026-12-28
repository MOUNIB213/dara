// هندسة اللوحة: ما يجب أن يبقى صحيحاً مهما تغيّر المحتوى.
import test from 'node:test';
import assert from 'node:assert/strict';
import { connect, row, fan, nameTraces, createParts, KIND } from '../board.js';

const segments = (paths) => paths.flatMap((p, k) => p.slice(1).map((b, i) => [p[i], b, k]));
const side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
const cross = ([a, b], [c, d]) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
const crossings = (paths) => { const s = segments(paths); let n = 0; for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) if (s[i][2] !== s[j][2] && cross(s[i], s[j])) n++; return n; };

test('مسارات التيار لا تتقاطع، يميناً ويساراً وعند التوزيع والتجميع', () => {
  const bus = row(200, 0, 8, 11), far = row(1100, 400, 8, 11), wide = [100, 124, 430, 454, 760, 784, 1090, 1114].map((x) => ({ x, y: 400 }));
  for (const [a, b] of [[bus, far], [far.map((p) => ({ ...p, y: 0 })), bus.map((p) => ({ ...p, y: 400 }))], [bus, wide], [wide.map((p) => ({ ...p, y: 0 })), bus.map((p) => ({ ...p, y: 400 }))]]) {
    const paths = connect(a, b, 90, 11, 40);
    assert.equal(crossings(paths), 0);
    paths.forEach((p, i) => { assert.deepEqual(p[0], [a[i].x, a[i].y]); assert.deepEqual(p.at(-1), [b[i].x, b[i].y]); });
  }
});

test('مسارات الشريحة تتولد من الاسم: ثابتة له، ومختلفة عن غيره، وداخل المدى', () => {
  const box = { x: 100, y: 100, w: 300, h: 200 }, free = { x: [120, 144, 168, 192, 216], y: [120, 144, 168, 192], left: [0, 1, 2, 3], right: [], top: [0, 1, 2, 3, 4], bottom: [0, 1, 2, 3, 4] }, reach = { left: 90, right: 90, top: 80, bottom: 60 };
  const of = (name) => fan(name, box, reach, free);
  assert.deepEqual(of('فصل'), of('فصل'));
  assert.notDeepEqual(of('فصل'), of('الكهف'));
  assert.equal(of('فصل').length, 14);
  for (const name of ['فصل', 'الكهف', 'أذكار ومواقيت', '']) for (const p of of(name)) { const [x, y] = p.at(-1); assert.ok(x > 10 && y > 20 && y < 360, `${name}: ${x} ${y}`); }
});

test('الاسم يسع العرض في اللغتين، بسطر أو بسطرين', () => {
  for (const lang of ['ar', 'en']) for (const width of [320, 390, 700, 1024, 1900]) {
    const n = nameTraces(lang, width, 62), xs = n.paths.flat().map((p) => p[0]), ys = n.paths.flat().map((p) => p[1]);
    assert.ok(Math.min(...xs) >= 0 && Math.max(...xs) <= width, `${lang} ${width}`);
    assert.ok(Math.min(...ys) >= 0 && Math.max(...ys) <= n.height, `${lang} ${width}`);
    assert.equal(n.vias.length, lang === 'ar' ? 7 : 2);
  }
});

test('وقت وصول التيار يتقدم على طول المسار بلا قفز', () => {
  const parts = createParts(); parts.trace([[0, 0], [0, 100], [50, 150], [50, 300]], 10, 310);
  const d = parts.data();
  assert.equal(d.length / 8, 3); assert.equal(d[5], 10); assert.equal(Math.round(d.at(-2)), 310);
  for (let i = 8; i < d.length; i += 8) assert.equal(d[i + 5], d[i - 2]);
  assert.equal(d[7], KIND.trace);
});
