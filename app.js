import { $, root, clamp, mix, smooth, plain, el, t, say, visible, number, image, links, contacts, render, start, loop, onResize, pointer, view, wake, site } from './shell.js';
import { createBoard, paintBoard } from './current.js';
import { createParts, connect, row, fan, nameTraces, motif, KIND } from './board.js';

const text = {
  ar: { calm: 'أوقف الحركة', rise: 'إلى أعلى اللوحة', note: 'لكل مشروع شريحة، ومساراتها تتولد من اسمه.', ask: 'عندك فكرة؟ راسلني.', plug: 'اختر المنفذ الذي يناسبك.' },
  en: { calm: 'Stop motion', rise: 'Back to top', note: 'Every project is a chip. Its traces grow from its name.', ask: 'Have an idea? Message me.', plug: 'Pick the port that suits you.' },
};
const PAD = .16; // جزء زائد من اللوحة فوق الشاشة وتحتها، فلا يظهر فراغ حين يسبق السكرول الرسم
let board = null, main, width = 0, quality = 1, head = 0, wanted = 0, booted = 0, traces = [], stops = [], pads = [], build = null, sparks = [], sparkAge = 9;

// ---- الأقسام

function draw() {
  $('story').textContent = say(site.content.about);
  $('services').replaceChildren(...site.content.services.map((s) => el('li', { className: 'unit', data: { live: '' } }, el('i', { className: 'led', ariaHidden: true }), el('h3', {}, say(s.name)), el('p', {}, say(s.text)))));
  const list = visible();
  $('projects').replaceChildren(...list.map((p, i) => el('article', { className: `project${i % 2 ? ' flip' : ''}`, id: `p-${p.id}` },
    el('div', { className: 'chip', data: { live: '', name: plain(p.title.ar || p.title.en) } },
      el('i', { className: 'led', ariaHidden: true }), el('h3', {}, plain(say(p.title))), el('p', {}, say(p.summary)),
      p.tags.length > 0 && el('ul', { className: 'marks' }, p.tags.map((x) => el('li', {}, el('bdi', {}, x)))), links(p)),
    p.images[0] && el('a', { className: 'screen', href: `#project=${p.id}`, tabIndex: -1, ariaHidden: true, data: { live: '' }, style: `--r:${clamp(p.images[0].w / p.images[0].h, .5, 1.9)}` }, image(p.images[0], { alt: '' })))));
  if (!list.length && $('problem').hidden) $('projects').append(el('p', { className: 'none' }, t('empty')));
  $('ports').replaceChildren(...contacts('port', () => el('i', { className: 'plug', ariaHidden: true })));
  layout();
}

// ---- توصيل اللوحة: تُقاس العناصر، ثم تُمدّ المسارات بينها

function layout() {
  const box = main.getBoundingClientRect(), page = (n) => { const r = n.getBoundingClientRect(); return { x: r.left, y: r.top + scrollY, w: r.width, h: r.height, r: r.right, b: r.bottom + scrollY }; };
  width = root.clientWidth;
  const small = box.width < 820, rtl = site.lang === 'ar', L = box.left, W = box.width, n = small ? 4 : 8, pitch = small ? 8 : 11, parts = createParts();
  const edge = small ? 26 : W * .11, busX = rtl ? L + edge : L + W - edge; // عمود التيار في الجهة المقابلة للنصوص
  stops = []; pads = [];

  // الاسم
  const h1 = $('name'), space = { x: L + W * (small ? .045 : .035), w: W * (small ? .91 : .93) };
  const word = nameTraces(site.lang, space.w, Math.min(62, view.h * (W < 620 ? .075 : .066)));
  h1.style.height = `${word.height}px`;
  h1.replaceChildren(el('span', { data: { ink: '' }, style: `left:${space.x - L + word.left}px;width:${word.right - word.left}px` }, t('name')));
  const top = page(h1).y, r = word.unit * .235, order = (x) => 60 + (rtl ? space.x + word.right - x : x - space.x - word.left) / (word.right - word.left) * view.h * .42;
  for (const p of word.paths) {
    const q = p.map(([x, y]) => [x + space.x, y + top]);
    for (let i = 1; i < q.length; i++) parts.trace([q[i - 1], q[i]], order(q[i - 1][0]), order(q[i][0]), r, KIND.name);
  }
  for (const [x, y] of word.vias) parts.via(x + space.x, y + top, order(x + space.x), r * 1.22);

  // التيار ينزل من تحت الاسم إلى العمود
  const foot = top + word.height;
  const from = Array.from({ length: n }, (_, i) => ({ x: L + W * (small ? .1 : .06) + (W * (small ? .8 : .88)) * i / (n - 1), y: foot + (small ? 14 : 24) }));
  let last = row(busX, foot + (small ? 78 : 60 + n * pitch + 60), n, pitch);
  const wire = (a, b, channel) => connect(a, b, channel, pitch, small ? 14 : 40).forEach((p, i) => parts.trace(p, a[i].y, b[i].y, small ? 1.5 : 2));
  if (small) { // على الهاتف يخرج التيار من طرف الاسم وينزل على الحافة
    last = row(busX, foot + 40, n, pitch); last.forEach((q, i) => { parts.via(q.x, foot + 2 + (i % 2) * 11, foot, 4); parts.trace([[q.x, foot + 2 + (i % 2) * 11], [q.x, q.y]], foot, q.y, 1.5); });
  } else {
    from.forEach((q) => parts.via(q.x, q.y, q.y, 6)); wire(from, last, foot + 62);
  }

  /** يُدخل التيار إلى صف من القطع ويخرجه من تحتها. */
  const through = (nodes, channel) => {
    const boxes = nodes.map(page), rtlSort = [...boxes].sort((a, b) => a.x - b.x), each = n / rtlSort.length, into = [], out = [];
    rtlSort.forEach((b, j) => {
      const mine = last.map((_, i) => i).filter((i) => Math.floor(i / each) === j);
      const cx = mine.length === n && small ? busX : clamp(busX, b.x + 30 + n * pitch, b.r - 30 - n * pitch), at = rtlSort.length > 1 ? b.x + b.w / 2 : cx;
      mine.forEach((_, k) => { const x = at + (k - (mine.length - 1) / 2) * (small ? pitch : 24 - (mine.length > 4 ? 12 : 0)); into.push({ x, y: b.y - 1 }); out.push({ x, y: b.b + 1 }); });
    });
    into.forEach((q, i) => { parts.pad(q.x - 2.6, q.y - 9, q.x + 2.6, q.y + 6, q.y, 1.5); parts.pad(out[i].x - 2.6, out[i].y - 6, out[i].x + 2.6, out[i].y + 9, out[i].y, 1.5); });
    wire(last, into, channel ?? Math.min(...into.map((q) => q.y)) - n * pitch - 44);
    last = out; return boxes;
  };

  // الخدمات: صف واحد أو أكثر، ويمر التيار فيها كلها
  const units = [...$('services').children], rows = new Map();
  for (const u of units) { const y = Math.round(page(u).y); rows.set(y, [...(rows.get(y) || []), u]); }
  for (const list of rows.values()) through(list);
  if (!small && units.length) { const y = last[0].y; const next = row(busX, y + n * pitch + 110, n, pitch); wire(last, next, y + 52); last = next; }

  // المشاريع
  const chips = [...document.querySelectorAll('.chip')], shots = [...document.querySelectorAll('.project')];
  chips.forEach((chip, j) => {
    const b = page(chip), before = last, prev = j ? page(shots[j - 1]).b : before[0].y, screen = shots[j].querySelector('.screen'), room = b.y - prev, side = small ? 44 : 62;
    const channel = j === 0 ? prev + 10 : prev + (small ? 0 : 30);
    const [me] = through([chip], small ? undefined : channel + 44), bus = last.map((q) => q.x), reach = { top: small ? 0 : clamp(room - (channel + 44 + n * pitch - prev) - 20, 0, 130), bottom: small ? 0 : 60, left: b.x - L - 14, right: L + W - b.r - 14 };
    const step = 24, xs = [], ys = []; for (let x = b.x + 26; x < b.r - 20; x += step) if (bus.every((q) => Math.abs(q - x) > 15)) xs.push(x); for (let y = b.y + 26; y < b.b - 20; y += step) ys.push(y);
    const all = (a) => a.map((_, i) => i), s = screen && page(screen), to = s && (s.x > b.x ? 'right' : 'left'), beside = s && s.y < b.b;
    const free = { x: xs, y: ys, top: all(xs), bottom: all(xs), left: all(ys), right: all(ys) };
    if (beside) { // خطوط مستقيمة بين الشريحة والشاشة
      free[to] = [];
      ys.filter((y) => y > s.y + 12 && y < s.b - 12).forEach((y) => parts.trace(to === 'right' ? [[b.r, y], [s.x, y]] : [[b.x, y], [s.r, y]], b.y + 40, b.y + 160, 2));
    } else if (s) xs.filter((x) => x > s.x + 14 && x < s.r - 14).forEach((x) => parts.trace([[x, b.b], [x, s.y]], b.b, s.y, 1.5));
    for (const p of fan(chip.dataset.name, b, reach, free, 13)) { const y = b.y + b.h * .35, e = p.at(-1); parts.trace(p, y + 60, y + 260, small ? 1.5 : 2); parts.via(e[0], e[1], y + 260, small ? 3.6 : 5); pads.push(e); }
    for (const y of ys) { parts.pad(b.x - 9, y - 3, b.x + 5, y + 3, b.y + 60, 1.5); parts.pad(b.r - 5, y - 3, b.r + 9, y + 3, b.y + 60, 1.5); }
    for (const x of xs) { parts.pad(x - 3, b.y - 9, x + 3, b.y + 5, b.y, 1.5); parts.pad(x - 3, b.b - 5, x + 3, b.b + 9, b.b, 1.5); }
    chip._zone = [b.y - Math.max(20, reach.top + 20), Math.max(b.b, s?.b || 0) + side]; void me;
  });

  // إلى المنافذ
  const ports = [...$('ports').querySelectorAll('.port')];
  if (!small && ports.length) { const next = row(busX, last[0].y + n * pitch + 110, n, pitch); wire(last, next, last[0].y + 52); last = next; }
  if (ports.length) {
    const bs = ports.map(page).sort((a, b) => a.x - b.x), into = last.map((_, i) => { const b = bs[Math.min(bs.length - 1, Math.floor(i / (n / bs.length)))], k = i % (n / bs.length); return { x: b.x + b.w / 2 + (small ? 0 : (k - .5) * 40), y: b.y + 4 }; });
    if (small && bs.length > 1 && Math.abs(bs[0].y - bs[1].y) < 4) wire(last, into, into[0].y - n * pitch - 18);
    else if (small) last.forEach((q, i) => { const b = bs.sort((a, c) => a.y - c.y)[i % bs.length]; const y = b.y + b.h / 2; parts.trace([[q.x, q.y], [q.x, y - 10], [q.x + (rtl ? 10 : -10), y], [rtl ? b.x : b.r, y]], q.y, y, 1.5); });
    else { wire(last, into, into[0].y - n * pitch - 50); into.forEach((q) => parts.pad(q.x - 6, q.y - 16, q.x + 6, q.y + 6, q.y, 2)); }
  }
  // ثقوب التثبيت في أركان اللوحة
  for (const [x, y] of [[L + 30, 34], [L + W - 30, 34], [L + 30, page(main).b - 290], [L + W - 30, page(main).b - 290]]) if (!small) parts.hole(x, y + (y < 60 ? 60 : 0), 15);

  document.querySelectorAll('[data-live]').forEach((node) => { const b = page(node); stops.push([b.y + Math.min(60, b.h * .3), node]); });
  const data = parts.data(); traces = []; for (let i = 0; i < data.length; i += 8) if (data[i + 7] === KIND.trace) traces.push(data[i + 6]); traces.sort((a, b) => a - b);
  if (board) { board.setParts(data); size(); } else { paintBoard($('flat'), data, width, Math.round(page(main).b)); stops.forEach(([, node]) => node.classList.add('lit')); }
  wake();
}

function size() {
  const h = Math.ceil(view.h * (1 + PAD * 2)), dpr = Math.min(devicePixelRatio, width < 820 ? 2 : 1.75) * quality;
  $('board').style.height = `${h}px`; board.resize(width, h, dpr);
}

// ---- كل إطار

let frames = 0, slow = 0;
function frame({ dt, raw, time, y }) {
  if (!board) return;
  if (board.lost) { root.classList.remove('gl'); board = null; $('flat').replaceWith(el('canvas', { id: 'flat', ariaHidden: true })); layout(); return; }
  if (frames < 60 && !site.calm) { frames++; if (raw > .03) slow++; if (frames === 60 && slow > 30 && quality > .45) { quality *= .7; frames = slow = 0; size(); } }
  const span = Math.max(1, root.scrollHeight - innerHeight), part = clamp(y / span);
  wanted = y + view.h * mix(.62, 1.3, part * part);
  booted = site.calm ? 1 : Math.min(1, booted + raw / 1.9);
  head = site.calm ? 1e6 : booted < 1 ? wanted * smooth(0, 1, booted) : head + (wanted - head) * (1 - Math.exp(-7 * dt));
  for (const [at, node] of stops) node.classList.toggle('lit', head > at);
  if (build) { build.t += raw / 1.5; build.at[2] = build.t * build.t * build.far; if (build.t >= 1) build = null; }
  const px = pointer.x, py = pointer.y + y, power = pointer.live ? pointer.press : 0;
  // شرارة إلى أقرب ثقب حين يقترب الماوس منه
  sparkAge += raw;
  if (power > .4 && sparkAge > .07) {
    sparkAge = 0; sparks = [];
    pads.map(([x, z]) => [Math.hypot(x - px, z - py), x, z]).filter(([d]) => d < 130).sort((a, b) => a[0] - b[0]).slice(0, 3).forEach(([d, x, z]) => {
      const n = 6, nx = -(z - py) / d, ny = (x - px) / d; let a = [px, py];
      for (let i = 1; i <= n; i++) { const j = i === n ? 0 : (Math.random() - .5) * d * .28, b = [mix(px, x, i / n) + nx * j, mix(py, z, i / n) + ny * j]; sparks.push(...a, ...b, .8, power * (1 - d / 150), 0, 7); a = b; }
    });
  } else if (power <= .4) sparks = [];
  const pad = Math.round(view.h * PAD), top = Math.min(y - pad, document.body.offsetHeight - Math.ceil(view.h * (1 + PAD * 2)));
  $('board').style.transform = `translate3d(0,${top}px,0)`;
  board.draw({ top, time, head, pointer: [px, py, power], build, sparks });
  const lit = traces.findIndex((s) => s > head); $('count').textContent = `${number((lit < 0 ? 1 : lit / traces.length), { style: 'percent' })}`;
}

/** مشروع جديد: تُحفر مساراته، ثم تهبط الشريحة وتُلحم أرجلها، ثم يصلها التيار. */
function added(id) {
  const chip = document.querySelector(`#p-${CSS.escape(id)} .chip`); if (!chip) return;
  chip.scrollIntoView({ block: 'center', behavior: site.calm ? 'auto' : 'smooth' });
  if (site.calm || !board) return;
  chip.parentElement.classList.add('landing');
  setTimeout(() => {
    const r = chip.getBoundingClientRect();
    build = { t: 0, far: Math.max(620, r.width), at: [r.left + r.width / 2, r.top + scrollY + r.height / 2, 0], zone: chip._zone };
    chip.parentElement.classList.add('land');
    setTimeout(() => chip.parentElement?.classList.remove('landing', 'land'), 2600);
  }, 700);
}

start({
  text, draw, added, fonts: ['600 40px Changa', '400 18px Changa'],
  motif, motifNote: 'مسارات هذا المشروع. تتولد من اسمه العربي، وتتغيّر إذا غيّرته.',
  before() { main = document.querySelector('main'); board = createBoard($('board')); root.classList.toggle('gl', !!board); },
  ready() { onResize(layout); loop(frame); },
  sheetTop: (p) => motif(el('canvas', { className: 'swatch', ariaHidden: true }), plain(p.title.ar || p.title.en), 900, 230),
});
export { render };
