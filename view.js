'use strict';
const $ = (s) => document.querySelector(s), cv = $('#cv'), layer = document.createElement('canvas'), heap = document.createElement('canvas'); let g2 = cv.getContext('2d'), layerKey = '';
const WORLDS = [
  { grass: ['#86cc4e', '#7cc246'], blade: '#4c9a2b', light: '#b4e676', rim: '#62b338', soil: ['#523c1f', '#523c1f', '#36270f', '#735830'], leaf: ['#d8352a', '#fff3dc', '#b98048', '#7cb342'], veg: ['cabbage', 'tomato', 'cabbage', 'carrot', 'red'] },
  { grass: ['#6fc97c', '#64bf72'], blade: '#33894c', light: '#a9eba4', rim: '#4aa860', soil: ['#483b25', '#483b25', '#2f2614', '#665537'], leaf: ['#d8352a', '#fff3dc', '#b98048', '#7cb342'], veg: ['lettuce', 'aubergine', 'cabbage', 'radish'] },
  { grass: ['#57ad94', '#4ea38a'], blade: '#2b7263', light: '#97dfc0', rim: '#3c8e78', soil: ['#3f3322', '#3f3322', '#281f12', '#5c4c36'], leaf: ['#d8352a', '#fff3dc', '#b98048', '#7cb342'], veg: ['pumpkin', 'red', 'cabbage'] },
];
const WORLD_NAMES = ['Vegetable Garden', 'Pond Garden', 'Evening Garden'], TAU = Math.PI * 2;
let shake = 0, pops = [], smoke = [], notes = [], warps = [], motes = [], laughAt = 0, yumAt = 0, rustleAt = 0;
const FEAST = 300; // seeds, counted across levels, that earn an extra life
const eatenSoFar = () => run.fed + (game.banked ? 0 : game.fed);
const POP = 1.25; // seconds that the startled eyes stay on screen
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let game = null, run = null, duel = null, paused = true, C = 40, bits = [], after = 0, soundOn = true, held = [];

// On touch screens the garden fills the whole screen and the picture follows the hedgehog. cam: whether it does, the visible part in cells, where the canvas lies.
const cam = { on: false, x: 0, y: 0, w: W, h: H, left: 0, top: 0, at: 0, box: null };
function resize() {
  const s = $('#stage'), r = s.getBoundingClientRect(), css = getComputedStyle(s), pad = (k) => parseFloat(css['padding' + k]) || 0, vw = r.width, vh = r.height, fit = Math.min(vw / W, vh / H);
  cam.on = isTouch() && !duel && !party; s.classList.toggle('cover', cam.on);
  C = Math.max(12, Math.floor(cam.on ? Math.min(Math.max(vw / (W - 1), vh / (H - 1)), Math.max(fit, Math.min(vw / 10, vh / 8))) : fit)); // cover, but always show at least 10 by 8 cells
  const d = Math.min(devicePixelRatio || 1, 2, cam.on ? 2200 / (C * W) : 2);
  cv.style.width = C * W + 'px'; cv.style.height = C * H + 'px'; cv.width = Math.round(C * W * d); cv.height = Math.round(C * H * d); g2.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
  const bar = cam.on ? document.getElementById('mini').offsetHeight : 0, thumbs = vw > vh ? 100 : 0, stick = vw > vh ? 130 : 0; cam.box = { vw, vh, bar, l: Math.max(0, stick + pad('Left') - C), r: Math.max(0, thumbs + pad('Right') - C), b: Math.max(0, pad('Bottom') - C) }; cam.at = 0; if (game) draw();
}
// Moves the picture so that the hedgehog stays in the middle, but not past the edge of the garden; next to the thumbs a little further, so they never cover it.
function follow(p) {
  if (!cam.on) { if (cv.style.transform) cv.style.transform = ''; Object.assign(cam, { x: 0, y: 0, w: W, h: H }); return; }
  const { vw, vh, bar, l, r, b } = cam.box, now = performance.now(), k = cam.at ? 1 - Math.exp(-(now - cam.at) / 140) : 1; cam.at = now;
  const wide = C * W, high = C * H, left = wide <= vw ? (vw - wide) / 2 : Math.min(l, Math.max(vw - wide - r, vw / 2 - (p.x + .5) * C)), top = high <= vh - bar ? bar : Math.min(Math.max(0, bar - C), Math.max(vh - high - b, (vh + bar) / 2 - (p.y + .5) * C));
  cam.left += (left - cam.left) * k; cam.top += (top - cam.top) * k; cv.style.transform = `translate(${Math.round(cam.left * 2) / 2}px, ${Math.round(cam.top * 2) / 2}px)`;
  const x = Math.max(0, -cam.left / C), y = Math.max(0, (bar - cam.top) / C); Object.assign(cam, { x, y, w: Math.min(W, (vw - cam.left) / C) - x, h: Math.min(H, (vh - cam.top) / C) - y });
}
// Points to the open burrow while it lies outside the picture.
function pointer(g, t) {
  if (!cam.on || !g.exit || !g.open || g.result) return; const x = g.exit.x + .5, y = g.exit.y + .5, m = .6, px = Math.min(cam.x + cam.w - m, Math.max(cam.x + m, x)), py = Math.min(cam.y + cam.h - m, Math.max(cam.y + m, y)); if (Math.hypot(px - x, py - y) < .3) return;
  at(px, py, Math.atan2(y - py, x - px), () => { g2.fillStyle = '#d8344a'; g2.strokeStyle = '#fff3d0'; g2.lineWidth = .08; g2.lineJoin = 'round'; g2.beginPath(); g2.moveTo(-.28, -.32); g2.lineTo(.36, 0); g2.lineTo(-.28, .32); g2.closePath(); g2.stroke(); g2.fill(); }, 1 + Math.sin(t * 6) * .1);
}
new ResizeObserver(resize).observe($('#stage'));

/* ---- Sound: own effects and an own short tune per room ---- */
let ac = null;
const FX = { dash: [260, 620, .13], gift: [440, 880, .16], crack: [700, 300, .1, 'square'], hole: [200, 600, .2], hop: [90, 200, .3], puff: [240, 55, .45], pop: [620, 240, .1], sneeze: [760, 150, .28] };
function tone(f, to, len, type = 'triangle', vol = .09, at = ac.currentTime) { const o = ac.createOscillator(), v = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(to, at + len); v.gain.setValueAtTime(vol, at); v.gain.exponentialRampToValueAtTime(.001, at + len); o.connect(v).connect(ac.destination); o.start(at); o.stop(at + len); }
let band = null, musicOn = true;
function music() {
  if (!ac) return; if (!band) band = makePlayer(ac, ac.destination);
  const n = LEVELS.indexOf(game.level); band.play(n < 0 ? LEVELS.length : n, soundOn && musicOn && !paused && !game.result, game.time <= SIEGE, !!game.level.boss && !game.boss); // a beaten mayor laughs no more
}

/* ---- Drawing, one unit is one cell ---- */
const disc = (x, y, r, c, ry = r) => { g2.fillStyle = c; g2.beginPath(); g2.ellipse(x, y, r, ry, 0, 0, TAU); g2.fill(); };
// A round thing lit from the upper left: colours of the lit side, the middle and the shaded rim.
const lit = (x, y, r, a, b, c) => { const f = g2.createRadialGradient(x - r * .35, y - r * .45, r * .05, x, y, r * 1.05); f.addColorStop(0, a); f.addColorStop(.55, b); f.addColorStop(1, c); return f; };
// The same light as a ready-made picture, laid over any flat shape to make it look round; k is its strength.
let sheen = null;
const gloss = (x, y, r, ry = r, k = 1) => {
  if (!sheen) { const main = g2; sheen = document.createElement('canvas'); sheen.width = sheen.height = 96; g2 = sheen.getContext('2d'); disc(48, 48, 48, lit(48, 48, 48, 'rgb(255 255 255 / .5)', 'rgb(128 100 120 / 0)', 'rgb(10 0 20 / .48)')); g2 = main; }
  const a = g2.globalAlpha; g2.globalAlpha = a * k; g2.drawImage(sheen, x - r, y - ry, r * 2, ry * 2); g2.globalAlpha = a;
};
const line = (c, w, ...p) => { g2.strokeStyle = c; g2.lineWidth = w; g2.lineCap = 'round'; g2.beginPath(); p.forEach(([x, y], i) => (i ? g2.lineTo(x, y) : g2.moveTo(x, y))); g2.stroke(); };
const eyes = (x, y, d, gap = .1, r = .07) => { for (const s of [-gap, gap]) { disc(x + s, y, r, '#fff'); disc(x + s + d[0] * r * .4, y + d[1] * r * .4, r * .55, '#22161f'); } };
const noise = (x, y, k) => { const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5; return v - Math.floor(v); };
const at = (x, y, a, f, sx = 1, sy = sx) => { g2.save(); g2.translate(x, y); g2.rotate(a); g2.scale(sx, sy); f(); g2.restore(); };
const blades = (x, y, n, c, h = .2, k = 0) => { for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * .42 + (noise(x, y, i + k) - .5) * .3, l = h * (.7 + noise(x, y, i + k + 9) * .5), bx = x + (i - (n - 1) / 2) * .045; g2.fillStyle = c; g2.beginPath(); g2.moveTo(bx - .028, y); g2.quadraticCurveTo(bx - .02 + Math.sin(a) * l * .4, y - l * .6, bx + Math.sin(a) * l, y - Math.cos(a) * l); g2.quadraticCurveTo(bx + .03 + Math.sin(a) * l * .4, y - l * .5, bx + .028, y); g2.fill(); } };
const PETALS = ['#ffffff', '#ff6b8b', '#ffd83d', '#b78bff', '#ff9a3d', '#7cc8ff'];
function flower(x, y, k, s = 1) {
  const c = PETALS[Math.floor(k * 5.99)]; line('#3c8a2c', .035 * s, [x, y + .2 * s], [x, y]); disc(x + .05 * s, y + .13 * s, .05 * s, '#57ab38', .025 * s);
  if (k * 10 % 1 > .7) { g2.fillStyle = c; g2.beginPath(); g2.moveTo(x - .09 * s, y - .1 * s); g2.lineTo(x - .04 * s, y - .04 * s); g2.lineTo(x, y - .13 * s); g2.lineTo(x + .04 * s, y - .04 * s); g2.lineTo(x + .09 * s, y - .1 * s); g2.quadraticCurveTo(x + .1 * s, y + .07 * s, x, y + .07 * s); g2.quadraticCurveTo(x - .1 * s, y + .07 * s, x - .09 * s, y - .1 * s); g2.fill(); return; } // tulip
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + k; disc(x + Math.cos(a) * .072 * s, y + Math.sin(a) * .072 * s, .05 * s, c); } disc(x, y, .045 * s, c === '#ffd83d' ? '#c8641e' : '#ffc928');
}
// One curly leaf that points away from the origin.
function curl(c, vein, l, w) { g2.fillStyle = c; g2.beginPath(); g2.moveTo(0, 0); g2.bezierCurveTo(l * .2, -w * 1.1, l * .75, -w * 1.15, l * .9, -w * .5); g2.quadraticCurveTo(l * 1.08, -w * .3, l, 0); g2.quadraticCurveTo(l * 1.08, w * .3, l * .9, w * .5); g2.bezierCurveTo(l * .75, w * 1.15, l * .2, w * 1.1, 0, 0); g2.fill(); g2.lineCap = 'round'; line(vein, .022, [l * .1, 0], [l * .88, 0]); for (const q of [.4, .62]) for (const e of [-1, 1]) line(vein, .014, [l * q, 0], [l * (q + .2), e * w * .5]); }
const HEADS = { cabbage: ['#2f8a3c', '#58b54a', '#97da6c', '#d3f5a2'], lettuce: ['#5cab2f', '#8fd544', '#c3ef6d', '#eeffb0'], red: ['#5d2a72', '#8d3f98', '#bd6cc0', '#ecb4e2'] };
function head(x, y, [a, b, c, d]) {
  for (const [n, l, w, col, vein, o] of [[8, .47, .19, a, b, 0], [7, .38, .17, b, c, .4], [5, .27, .14, c, d, .1]]) for (let i = 0; i < n; i++) at(x, y, i / n * TAU + o + noise(x, y, i) * .2, () => curl(col, vein, l, w), 1);
  disc(x, y, .17, c); disc(x - .02, y - .025, .135, d); g2.strokeStyle = b; g2.lineWidth = .022; for (const [r, s] of [[.12, .3], [.075, 2.6]]) { g2.beginPath(); g2.arc(x, y, r, s, s + 3.6); g2.stroke(); } disc(x - .06, y - .08, .035, 'rgb(255 255 255 / .7)');
}
function bush(x, y, fruit, dark, long) { // tomato or aubergine plant tied to a stake
  line('#a8743c', .06, [x, y + .38], [x, y - .5]); for (const [c, r, o] of [['#2c7a34', .2, 0], ['#46a03e', .16, .5], ['#6cc24e', .1, .9]]) for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + o; disc(x + Math.cos(a) * .24, y + Math.sin(a) * .23, r, c); } disc(x, y, .16, '#46a03e');
  for (const [a, b] of [[-.2, -.12], [.19, -.16], [.01, .05], [-.23, .19], [.23, .16]]) { disc(x + a, y + b + .015, .115, dark, long ? .16 : .115); disc(x + a, y + b, .1, fruit, long ? .145 : .1); disc(x + a - .035, y + b - .04, .028, 'rgb(255 255 255 / .8)'); for (const e of [-.05, 0, .05]) line('#2c7a34', .025, [x + a, y + b - (long ? .13 : .09)], [x + a + e, y + b - (long ? .08 : .05)]); }
}
function roots(x, y, c, dark, lite) { // carrots or radishes that peek out of the bed
  for (const [a, b] of [[-.22, .02], [.22, .02], [0, .2]]) { for (let i = -2; i <= 2; i++) { const ex = x + a + i * .085, ey = y + b - .44 + Math.abs(i) * .06; line('#2f8a3c', .035, [x + a, y + b], [ex, ey]); for (const q of [.5, .7, .9]) for (const e of [-1, 1]) line(i % 2 ? '#7fd052' : '#54ae3e', .03, [x + a + i * .085 * q, y + b + (ey - y - b) * q], [x + a + i * .085 * q + e * .055, y + b + (ey - y - b) * q - .045]); } disc(x + a, y + b + .06, .155, dark, .165); disc(x + a, y + b + .045, .135, c, .145); line(dark, .02, [x + a - .06, y + b + .08], [x + a + .02, y + b + .08]); disc(x + a - .05, y + b - .005, .035, lite); }
}
function pumpkin(x, y) { y += .04; disc(x, y + .02, .46, '#b3500f', .37); for (const [a, r, c] of [[-.28, .17, '#e8761a'], [.28, .17, '#e8761a'], [-.15, .19, '#f58d24'], [.15, .19, '#f58d24'], [0, .16, '#ffa63b']]) { disc(x + a, y, r + .015, '#c9600f', .355); disc(x + a, y - .005, r - .012, c, .335); } disc(x - .2, y - .16, .05, '#ffe0a0', .09); line('#4c7a2a', .1, [x, y - .3], [x + .07, y - .45]); at(x + .06, y - .32, -.3, () => curl('#58b54a', '#97da6c', .34, .13)); g2.strokeStyle = '#4c9a2b'; g2.lineWidth = .03; g2.beginPath(); g2.arc(x - .16, y - .38, .07, 0, 5); g2.stroke(); }
const TALL = .13; // how far a bed rises above the soil
function vegetable(cx, cy, w) {
  const x = cx + .5, y = cy + .5, kind = w.veg[Math.floor(noise(cx, cy, 7) * w.veg.length)];
  const wall = g2.createLinearGradient(0, cy + .85, 0, cy + 1.06); wall.addColorStop(0, w.blade); wall.addColorStop(1, '#173a1c'); g2.fillStyle = wall; g2.beginPath(); g2.roundRect(cx - .03, cy + .1, 1.06, .96, .16); g2.fill();
  g2.save(); g2.translate(0, -TALL); for (const [e, c] of [[.03, w.blade], [0, w.rim], [-.07, w.grass[0]]]) { g2.fillStyle = c; g2.beginPath(); g2.roundRect(cx - e, cy - e + (e > 0 ? .03 : 0), 1 + e * 2, 1 + e * 2, .16); g2.fill(); }
  for (const [a, b] of [[-.4, -.32], [-.13, -.4], [.14, -.4], [.4, -.32], [-.43, .02], [.43, .02], [-.43, .3], [.43, .3]]) blades(x + a, y + b, 3, a * b > 0 ? w.blade : w.light, .16, 5); if (noise(cx, cy, 11) > .4) flower(x + (noise(cx, cy, 12) > .5 ? .41 : -.41), y - .4, noise(cx, cy, 13), .8);
  line('rgb(255 255 255 / .3)', .03, [cx + .14, cy + .05], [cx + .86, cy + .05]); disc(x + .04, y + .12, .46, 'rgb(10 40 15 / .42)', .41);
  if (HEADS[kind]) head(x, y, HEADS[kind]); else if (kind === 'tomato') bush(x, y, '#f0382b', '#a81c1c'); else if (kind === 'aubergine') bush(x, y, '#7a3fb0', '#41206a', true); else if (kind === 'carrot') roots(x, y, '#ff8a24', '#c9560f', '#ffd09a'); else if (kind === 'radish') roots(x, y, '#ee3f78', '#a81c50', '#ffc3d8'); else pumpkin(x, y);
  if (HEADS[kind]) gloss(x, y, .45, .45, .85); else if (kind === 'pumpkin') gloss(x, y + .04, .45, .36, .9); else gloss(x, y, .42, .42, .45);
  for (let i = 0; i < 4; i++) blades(x - .36 + i * .24, y + .53, 3, i % 2 ? w.light : w.blade, .14, i + 30); g2.restore();
}
// One real mushroom per cell: fly agaric, penny bun or chanterelle, each a little different in size and tilt.
function growth(cx, cy) {
  const n = noise(cx, cy, 6), kind = n < .5 ? 'agaric' : n < .8 ? 'bun' : 'chanterelle', size = .92 + noise(cx, cy, 14) * .12, tilt = (noise(cx, cy, 15) - .5) * .16, flip = noise(cx, cy, 16) > .5 ? 1 : -1;
  const shade = (x, y, r, ...c) => { const f = g2.createRadialGradient(x, y, 0, x, y, r); c.forEach((q, i) => f.addColorStop(i / (c.length - 1), q)); return f; }, across = (w, ...c) => { const f = g2.createLinearGradient(-w, 0, w, 0); c.forEach((q, i) => f.addColorStop(i / (c.length - 1), q)); return f; };
  const shape = (fill, f) => { g2.fillStyle = fill; g2.beginPath(); f(); g2.fill(); };
  at(cx + .66, cy + .87, -.22, () => { disc(0, 0, .42, 'rgb(0 0 0 / .16)', .15); disc(-.06, .01, .33, 'rgb(0 0 0 / .26)', .1); });
  at(cx + .5, cy + .92, tilt, () => {
    if (kind === 'agaric') {
      shape(across(.15, '#fffaf0', '#f6ecd8', '#c3b08e'), () => { g2.moveTo(-.065, -.5); g2.quadraticCurveTo(-.07, -.2, -.12, -.08); g2.quadraticCurveTo(-.13, .02, 0, .02); g2.quadraticCurveTo(.13, .02, .12, -.08); g2.quadraticCurveTo(.07, -.2, .065, -.5); });
      for (const q of [-.1, -.05]) { g2.strokeStyle = '#cdbb98'; g2.lineWidth = .014; g2.beginPath(); g2.ellipse(0, q, .1, .025, 0, .2, 2.9); g2.stroke(); }
      disc(0, -.44, .37, '#c9b58f', .085); disc(0, -.45, .33, '#fff5de', .065); for (let i = -7; i <= 7; i++) line('#d9c7a2', .009, [i * .012, -.45], [i * .043, -.45 + .055 * Math.sqrt(1 - (i / 8) ** 2)]);
      shape('#fff8ea', () => { g2.moveTo(-.07, -.37); g2.quadraticCurveTo(-.15, -.29, -.12, -.25); g2.quadraticCurveTo(0, -.2, .12, -.25); g2.quadraticCurveTo(.15, -.29, .07, -.37); });
      shape(shade(-.12, -.72, .58, '#ff6a4a', '#e02a1c', '#a81410'), () => { g2.moveTo(-.41, -.45); g2.bezierCurveTo(-.42, -.76, -.18, -.88, 0, -.88); g2.bezierCurveTo(.18, -.88, .42, -.76, .41, -.45); g2.quadraticCurveTo(0, -.55, -.41, -.45); });
      for (const [a, b, r, e] of [[-.02, -.78, .055, .7], [-.2, -.7, .05, .8], [.17, -.72, .045, .8], [.03, -.63, .05, .75], [-.31, -.56, .036, 1], [.3, -.57, .038, 1], [-.13, -.57, .034, .7], [.17, -.585, .03, .7], [-.12, -.82, .025, .7]]) { disc(a * 1 + .006, b + .01, r, 'rgb(110 10 5 / .5)', r * e); disc(a, b, r, '#fffaf0', r * e); }
    } else if (kind === 'bun') {
      shape(across(.21, '#fdf3dc', '#ecd9b2', '#b0935f'), () => { g2.moveTo(-.11, -.45); g2.bezierCurveTo(-.13, -.25, -.23, -.16, -.19, -.04); g2.quadraticCurveTo(-.14, .03, 0, .03); g2.quadraticCurveTo(.14, .03, .19, -.04); g2.bezierCurveTo(.23, -.16, .13, -.25, .11, -.45); });
      for (let i = -3; i <= 3; i++) line('rgb(160 125 75 / .45)', .009, [i * .03, -.38], [i * .045, -.2]);
      disc(0, -.42, .35, '#a98f50', .08); disc(0, -.43, .31, '#e6d592', .055);
      shape(shade(-.13, -.68, .56, '#d99a58', '#a8662f', '#6d3c17'), () => { g2.moveTo(-.4, -.44); g2.bezierCurveTo(-.45, -.68, -.22, -.83, 0, -.83); g2.bezierCurveTo(.22, -.83, .45, -.68, .4, -.44); g2.quadraticCurveTo(.2, -.47, 0, -.47); g2.quadraticCurveTo(-.2, -.47, -.4, -.44); });
      g2.strokeStyle = 'rgb(255 236 200 / .55)'; g2.lineWidth = .016; g2.beginPath(); g2.moveTo(-.38, -.45); g2.quadraticCurveTo(0, -.505, .38, -.45); g2.stroke();
    } else {
      shape(across(.36, '#ffd25a', '#f7ab25', '#c4740f'), () => { g2.moveTo(-.4, -.62); g2.bezierCurveTo(-.2, -.45, -.12, -.3, -.09, 0); g2.quadraticCurveTo(0, .04, .09, 0); g2.bezierCurveTo(.12, -.3, .2, -.45, .4, -.62); });
      for (let i = -4; i <= 4; i++) line('#c27712', .013, [i * .017, -.14], [i * .035, -.36], [i * .083, -.58]);
      shape('#e8951a', () => { g2.moveTo(-.42, -.62); g2.bezierCurveTo(-.4, -.8, -.2, -.72, -.1, -.78); g2.bezierCurveTo(.05, -.84, .2, -.72, .28, -.76); g2.bezierCurveTo(.42, -.78, .45, -.62, .36, -.59); g2.bezierCurveTo(.2, -.52, .1, -.6, 0, -.56); g2.bezierCurveTo(-.15, -.5, -.3, -.6, -.42, -.62); });
      disc(-.02, -.66, .27, '#ffc546', .075); disc(.02, -.645, .15, '#d98512', .04);
    }
    disc(-.17, -.63, .05, 'rgb(255 255 255 / .3)', .028);
  }, flip * size, size);
  blades(cx + .34, cy + .98, 4, '#5c9c36', .17, 3); blades(cx + .68, cy + .97, 3, '#86bd4a', .13, 8); disc(cx + .5 + flip * .3, cy + .93, .055, '#5f8f35', .03);
}
// Mushrooms and seeds have layers of their own. When a few cells change, only their surroundings are painted again.
function patch(l, value, paintCell) {
  const full = l.width !== cv.width || l.height !== cv.height || !l.was, now = Array.from({ length: N }, (_, i) => value(i)), todo = []; if (!full) for (let i = 0; i < N; i++) if (now[i] !== l.was[i]) todo.push(i); if (!full && !todo.length) return;
  const main = g2, sx = cv.width / W, sy = cv.height / H, some = (x0, y0, x1, y1) => { for (let y = Math.max(1, y0); y <= Math.min(H - 2, y1); y++) for (let x = Math.max(1, x0); x <= Math.min(W - 2, x1); x++) if (now[id(x, y)]) paintCell(x, y, now[id(x, y)]); };
  if (full) { l.width = cv.width; l.height = cv.height; } g2 = l.getContext('2d'); l.was = now;
  if (full || todo.length > 25) { g2.setTransform(1, 0, 0, 1, 0, 0); g2.clearRect(0, 0, l.width, l.height); g2.setTransform(sx, 0, 0, sy, 0, 0); some(1, 1, W, H); }
  else for (const i of todo) { const [x, y] = xy(i), a = Math.round((x - 1) * sx), b = Math.round((y - 1) * sy), w = Math.round((x + 2) * sx) - a, h = Math.round((y + 2) * sy) - b; g2.save(); g2.setTransform(1, 0, 0, 1, 0, 0); g2.beginPath(); g2.rect(a, b, w, h); g2.clip(); g2.clearRect(a, b, w, h); g2.setTransform(sx, 0, 0, sy, 0, 0); some(x - 2, y - 2, x + 2, y + 2); g2.restore(); }
  g2 = main;
}
const feed = document.createElement('canvas'), beds = document.createElement('canvas');
function bloom(x, y, n) { disc(x + .5, y + .84, .3, 'rgb(0 0 0 / .25)', .07); blades(x + .5, y + .88, 6, '#4c9a2b', .22, x + y); for (let k = 0; k < n; k++) { const q = n === 1 ? 0 : k / (n - 1) - .5, h = noise(x, y, k + 120); flower(x + .5 + q * .62, y + .36 + (k % 2) * .2 + h * .06, (h * 7.3 + k * .17) % 1, 1.55); } }

function piles(g) { patch(heap, (i) => +(g.grid[i] === LEAF), growth); patch(feed, (i) => g.seeds.get(i) || 0, (x, y, n) => seeds(n, id(x, y))); patch(beds, (i) => g.flowers.get(i) || 0, bloom); }
// Everything that stands still is painted once and reused until the level or the size changes.
function garden(g, w) {
  const key = [cv.width, cv.height, g.level.name, Array.from(g.grid, (v) => (v === LEAF || v === WATER ? EMPTY : v)).join('')].join(); if (key === layerKey) return; layerKey = key;
  const main = g2; layer.width = cv.width; layer.height = cv.height; g2 = layer.getContext('2d'); g2.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
  const cell = (x, y) => g.grid[id(x, y)], inside = (x, y) => x > 0 && y > 0 && x < W - 1 && y < H - 1, all = (f) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) f(x, y); };
  all((x, y) => { g2.fillStyle = w.grass[(x + y) % 2]; g2.fillRect(x, y, 1.02, 1.02); });
  // One plain bed of soil. Nothing here follows the cells, so no tiles show through.
  g2.fillStyle = w.soil[0]; g2.fillRect(1, 1, W - 2, H - 2); const sx = (i) => 1 + noise(i, 3, 50) * (W - 2), sy = (i) => 1 + noise(i, 7, 60) * (H - 2);
  for (let i = 0; i < 90; i++) { const r = .9 + noise(i, 1, 9) * 1.3, x = sx(i), y = sy(i), f = g2.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, i % 2 ? 'rgb(255 225 160 / .03)' : 'rgb(20 10 0 / .04)'); f.addColorStop(1, i % 2 ? 'rgb(255 225 160 / 0)' : 'rgb(20 10 0 / 0)'); g2.fillStyle = f; g2.fillRect(x - r, y - r, r * 2, r * 2); }
  // Small angular stones with a darker side and a lighter facet, not round glossy drops.
  g2.globalAlpha = .55; for (let i = 100; i < 800; i++) { const r = .018 + noise(i, 2, 4) ** 3 * .045, x = sx(i), y = sy(i), n = 5, pts = []; for (let k = 0; k < n; k++) { const a = k / n * TAU + noise(i, k, 21) * .7, q = r * (.7 + noise(i, k, 22) * .4); pts.push([x + Math.cos(a) * q, y + Math.sin(a) * q * .75]); } const stone = (dx, dy, s, c) => { g2.fillStyle = c; g2.beginPath(); pts.forEach(([px, py], k) => (k ? g2.lineTo : g2.moveTo).call(g2, x + (px - x) * s + dx, y + (py - y) * s + dy)); g2.closePath(); g2.fill(); }; stone(0, r * .25, 1, w.soil[2]); stone(0, 0, .8, w.soil[3]); stone(-r * .15, -r * .15, .45, w.soil[3]); } g2.globalAlpha = 1;
  // Shadows on the soil: from the lawn around it and from the raised beds.
  for (const [x1, y1, ww, hh] of [[0, .75, W, 0], [.45, 0, 0, H]]) { const f = ww ? g2.createLinearGradient(0, 1, 0, 1 + y1) : g2.createLinearGradient(1, 0, 1 + x1, 0); f.addColorStop(0, 'rgb(0 0 0 / .5)'); f.addColorStop(1, 'rgb(0 0 0 / 0)'); g2.fillStyle = f; g2.fillRect(1, 1, ww ? W - 2 : x1, ww ? y1 : H - 2); }
  for (const [e, c] of [[.1, .12], [.05, .14], [0, .18]]) { g2.fillStyle = `rgb(0 0 0 / ${c})`; g2.beginPath(); all((x, y) => { if (inside(x, y) && cell(x, y) === STUMP) g2.roundRect(x + .1 - e, y + .16 - e, 1.02 + e * 2, 1 + e * 2, .18 + e); }); g2.fill(); }
  all((x, y) => { if (!inside(x, y)) { g2.fillStyle = w.rim; g2.fillRect(x, y, 1.02, 1.02); } });
  for (let i = 1; i < (W - 2) * 2.5; i++) { const x = 1 + i / 2.5; disc(x, .98, .22, w.rim, .13); disc(x, H - .98, .22, w.rim, .13); } for (let i = 1; i < (H - 2) * 2.5; i++) { const y = 1 + i / 2.5; disc(.98, y, .13, w.rim, .22); disc(W - .98, y, .13, w.rim, .22); }
  all((x, y) => { if (inside(x, y)) return; for (let i = 0; i < 9; i++) blades(x + noise(x, y, i + 80), y + .2 + (i / 9) * .85, 4, [w.blade, w.light, w.grass[0]][i % 3], .24, i); for (let i = 0; i < 2; i++) if (noise(x, y, i + 90) > .22) flower(x + .25 + i * .5 + (noise(x, y, i + 92) - .5) * .2, y + .3 + noise(x, y, i + 94) * .4, noise(x, y, i + 96), 1.2); });
  all((x, y) => { if (!inside(x, y)) return; if (cell(x, y) === STUMP) vegetable(x, y, w); });
  g2 = main;
}
// Puddles come and go while a room is played, so they are painted every frame: repainting the whole garden for them would make the game stutter.
function puddles(g, w) {
  const cell = (x, y) => g.grid[id(x, y)], inside = (x, y) => x > 0 && y > 0 && x < W - 1 && y < H - 1, all = (f) => { for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) f(x, y); };
  for (const [r, c] of [[.56, w.blade], [.51, '#e4d6a4'], [.45, '#3a9cc4'], [.36, '#5fbddc']]) all((x, y) => { if (inside(x, y) && cell(x, y) === WATER) { disc(x + .5, y + .5, r, c, r * .94); for (const [dx, dy] of [[1, 0], [0, 1]]) if (inside(x + dx, y + dy) && cell(x + dx, y + dy) === WATER) line(c, r * 1.8, [x + .5, y + .5], [x + .5 + dx, y + .5 + dy]); } });
  all((x, y) => { if (inside(x, y) && cell(x, y) === WATER && noise(x, y, 8) > .4) { const a = noise(x, y, 9) * TAU, px = x + .62, py = y + .63; g2.fillStyle = '#2f8a3c'; g2.beginPath(); g2.moveTo(px, py); g2.ellipse(px, py, .19, .14, 0, a, a + 5.5); g2.fill(); if (noise(x, y, 10) > .5) { for (let i = 0; i < 5; i++) disc(px + Math.cos(i * 1.26) * .05, py - .03 + Math.sin(i * 1.26) * .04, .042, '#ffc4e0'); disc(px, py - .03, .03, '#ffd83d'); } } });
}
function butterflies(t) { if (calm.matches) return; for (let i = 0; i < 4; i++) { const x = (noise(i, 1, 1) * W + t * (.35 + i * .08) * (i % 2 ? 1 : -1)) % W, bx = (x + W) % W, by = (i % 2 ? H - .55 : .5) + Math.sin(t * 1.7 + i * 2) * .22, f = .35 + Math.abs(Math.sin(t * 9 + i)) * .65; for (const s of [-1, 1]) { disc(bx + s * .1 * f, by - .05, .11 * f, PETALS[[1, 2, 5, 4][i]], .12); disc(bx + s * .08 * f, by + .08, .075 * f, '#fff', .075); } line('#2b2233', .035, [bx, by - .1], [bx, by + .12]); } }
// While rolling the hedgehog is seen from behind, turning as it goes and hopping a little.
function rollBall(p, t) {
  const hop = p.moving ? Math.abs(Math.sin(t * 16)) * .07 : 0, turn = (p.x + p.y) * 2;
  disc(p.x + .5, p.y + .86, .3 - hop, 'rgb(0 0 0 / .22)', .08);
  at(p.x + .5, p.y + .5 - hop, turn, () => hedgehog({ ...p, x: -.5, y: -.5, dir: [0, -1], safe: 0, moving: false, dashing: false, fresh: 0, flat: true }, t)); shade(p.x + .5, p.y + .5 - hop); // the light stays where it is while the ball turns
}
// Light from the upper left and a shaded belly.
const shade = (x, y) => disc(x, y - .02, .4, lit(x, y - .02, .4, 'rgb(255 236 226 / .34)', 'rgb(90 50 70 / 0)', 'rgb(18 6 20 / .5)'), .37);
function hedgehog(p, t) {
  const x = p.x + .5, y = p.y + .5 + (p.moving ? Math.abs(Math.sin(t * (p.dashing ? 22 : 14))) * -.05 : 0), [dx, dy] = p.dir; if (p.safe > 0 && Math.floor(t * 12) % 2) g2.globalAlpha = .45;
  if (!p.flat) { disc(x + .05, y + .38, .43, 'rgb(0 0 0 / .16)', .13); disc(x + .02, y + .37, .31, 'rgb(0 0 0 / .24)', .09); } for (const s of [-.14, .14]) disc(x + s, y + .33 - (p.moving ? Math.max(0, Math.sin(t * 14) * Math.sign(s)) * .06 : 0), .09, '#3a2430', .06);
  g2.fillStyle = '#ffe9bd'; g2.beginPath(); for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, r = i % 2 ? .4 : .52; g2.lineTo(x + Math.cos(a) * r, y - .02 + Math.sin(a) * r * .92); } g2.fill();
  g2.fillStyle = '#4a2f3a'; g2.beginPath(); for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, r = i % 2 ? .34 : .47; g2.lineTo(x + Math.cos(a) * r, y - .02 + Math.sin(a) * r * .92); } g2.fill();
  // Shorter and lighter rows of quills towards the top make the back round.
  for (const [c, out, up] of [['#5d3c4a', .37, .045], ['#714c5b', .26, .08], ['#87606d', .15, .105]]) { g2.fillStyle = c; g2.beginPath(); for (let i = 0; i < 26; i++) { const a = (i + .5) / 26 * TAU, r = i % 2 ? out * .74 : out; g2.lineTo(x + Math.cos(a) * r, y - .02 - up + Math.sin(a) * r * .9); } g2.fill(); }
  for (let i = 0; i < 20; i++) { const a = i * 2.4, r = .06 + i * .016; line(i % 3 ? '#77505c' : '#b58a78', .028, [x + Math.cos(a) * r, y - .04 + Math.sin(a) * r * .9], [x + Math.cos(a) * (r + .08), y - .04 + Math.sin(a) * (r + .08) * .9]); }
  if (!p.flat) shade(x, y);
  if (dy >= 0 || dx) { const fx = x + dx * .15, fy = y + .05; disc(fx + .015, fy + .03, .285, 'rgb(30 12 24 / .35)', .25); disc(fx, fy, .265, '#b9835a', .235); disc(fx, fy, .25, lit(fx, fy, .25, '#fff3da', '#f8dcb3', '#dca878'), .22); for (const s of [-.15, .15]) disc(fx + s, fy + .06, .05, '#ff9d8f', .035); eyes(fx + dx * .04, fy - .05, p.dir, .1, .065); disc(fx + dx * .2, fy + .07, .055, '#22161f'); disc(fx + dx * .2 - .015, fy + .052, .016, '#fff'); if (t - (p.ate ?? -9) < .3) { const o = Math.abs(Math.sin((t - p.ate) * 21)); disc(fx + dx * .1, fy + .135, .06, '#5a1f22', .015 + o * .045); disc(fx + dx * .1, fy + .15 + o * .02, .03, '#f08a8a', .01 + o * .015); for (const q of [-1, 1]) disc(fx + q * .16, fy + .09, .05 + o * .015, '#ffb3a0', .045); } const lick = (t - (p.ate ?? -9) - .28) / .4; if (lick > 0 && lick < 1) { const q = Math.sin((lick - .5) * Math.PI) * .085; disc(fx + dx * .1 + q, fy + .15, .045, '#b8434f', .036); disc(fx + dx * .1 + q, fy + .148, .034, '#f58a94', .026); } g2.strokeStyle = '#7d4a3a'; g2.lineWidth = .022; g2.beginPath(); g2.arc(fx + dx * .1, fy + .1, .06, .3, 2.8); g2.stroke(); }
  const [cloth, fold] = p.i ? ['#2c8c99', '#1b626c'] : ['#d8344a', '#9c1f33'];
  if (dx) { // from the side the scarf hugs the neck under the chin and its ends flutter behind
    const nx = x + dx * .15, ny = y + .05, wave = Math.sin(t * (p.moving ? 16 : 3)) * (p.moving ? .035 : .012), kx = nx - dx * .235, ky = ny + .13;
    for (const [len, drop, w] of [[.2, .1, .075], [.15, .17, .065]]) { line(fold, w + .025, [kx, ky], [kx - dx * len * .5, ky + drop * .4 + wave], [kx - dx * len, ky + drop - wave]); line(cloth, w, [kx, ky], [kx - dx * len * .5, ky + drop * .4 + wave], [kx - dx * len, ky + drop - wave]); }
    for (const [c2, w] of [[fold, .115], [cloth, .085]]) { g2.strokeStyle = c2; g2.lineWidth = w; g2.lineCap = 'round'; g2.beginPath(); for (let i = 0; i <= 10; i++) { const a = (62 + i * 9.2) * Math.PI / 180; g2.lineTo(nx + dx * Math.cos(a) * .262, ny + Math.sin(a) * .235); } g2.stroke(); }
    disc(kx, ky, .062, fold); disc(kx, ky, .048, cloth);
  } else { // from the front or the back it is a soft band with a knot
    for (const [c2, w] of [[fold, .125], [cloth, .095]]) { g2.strokeStyle = c2; g2.lineWidth = w; g2.lineCap = 'round'; g2.beginPath(); g2.moveTo(x - .2, y + .21); g2.quadraticCurveTo(x, y + .32, x + .2, y + .21); g2.stroke(); }
    for (const q of [-1, 1]) line(fold, .075, [x + .02, y + .27], [x + .02 + q * .05, y + .37]); for (const q of [-1, 1]) line(cloth, .05, [x + .02, y + .27], [x + .02 + q * .05, y + .365]); disc(x + .02, y + .27, .058, fold); disc(x + .02, y + .27, .044, cloth);
  }
  wand(p, x, y, t); if (p.roll > 0) { g2.strokeStyle = '#ff9ad5'; g2.lineWidth = .06; g2.beginPath(); g2.arc(x, y, .5, 0, TAU); g2.stroke(); } g2.globalAlpha = 1;
}
// Every garden has diamonds of its own colour, and their fire burns in it too. [hue of the stone, its strength, hue of the outer flame, how far the hue drifts towards the hot core]
const STONES = {
  sapphire: [214, .94, 220, -30], ruby: [350, .9, 346, 28], emerald: [146, .85, 150, -45], amethyst: [276, .85, 272, 40], topaz: [36, .96, 14, 40], aquamarine: [180, .85, 186, -22],
  rose: [326, .9, 322, 30], citrine: [51, .96, 40, 16], peridot: [84, .85, 100, -36], 'fire opal': [18, .95, 4, 40], moonstone: [215, .3, 220, -10], tanzanite: [244, .85, 240, 60],
};
const rgbOf = (h, s, l) => [0, 8, 4].map((n) => { const k = (n + ((h % 360) + 360) % 360 / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); });
const paints = {}, paint = () => { // all colours made from the stone of the current garden
  const name = game?.level.gem || 'sapphire'; if (paints[name]) return paints[name]; const [h, s, f, d] = STONES[name], css = (c, a = 1) => `rgb(${c.join(' ')} / ${a})`, c = (l, a) => css(rgbOf(h, s, l), a), stops = (k, l, ...as) => as.map(([p, a, dim = 0]) => [p, css(rgbOf(f + d * k, Math.min(1, s + .05), l - dim), a)]);
  return paints[name] = { name, tones: [rgbOf(h, s, .21), rgbOf(h, s, .42), rgbOf(h, s, .6), rgbOf(h, s, .8), [255, 255, 255]], rim: c(.24), edge: c(.94, .55), halo: [[0, c(.63, .6)], [.5, c(.56, .25)], [1, c(.45, 0)]], gust: [c(.38), c(.9)], mark: c(.56), icon: [c(.5), c(.76), c(.62)],
    fire: { red: stops(0, .44, [0, .95], [.55, .75, .05], [1, 0, .2]), orange: stops(.4, .55, [0, .95], [.5, .6, .04], [1, 0, .1]), yellow: stops(.8, .67, [0, .85], [.45, .45, .1], [1, 0, .15]), white: stops(1, .94, [0, .9], [.4, .45, .14], [1, 0, .3]) } };
};
// A cut diamond with a charge inside: a real solid that turns slowly, so its facets catch the light one after another. It pulses faster and faster and glows white-hot just before it bursts.
const GEM = (() => { // eight-sided brilliant cut: flat table on top, crown, widest edge, point at the bottom; y goes down, z towards the viewer
  const N = 8, ring = (r, y, o) => Array.from({ length: N }, (_, i) => { const a = (i + o) / N * TAU; return [Math.cos(a) * r, y, Math.sin(a) * r]; }), top = ring(.25, -.27, 0), edge = ring(.41, -.1, .5), tip = [0, .37, 0], faces = [];
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; faces.push([edge[i], edge[j], tip], [top[i], top[j], edge[i]], [edge[i], edge[j], top[j]]); } faces.push(top); return faces;
})();
const GEM_TILT = .42, GEM_LIGHT = [-.46, -.66, .59];
const gemTone = (v, GEM_TONES) => { const q = Math.max(0, Math.min(.999, v)) * 4, i = Math.floor(q), f = q - i; return `rgb(${GEM_TONES[i].map((c, j) => Math.round(c + (GEM_TONES[i + 1][j] - c) * f)).join(' ')})`; };
function gemShape(x, y, s, turn = .3, heat = 0) {
  const ca = Math.cos(turn), sa = Math.sin(turn), ct = Math.cos(GEM_TILT), st = Math.sin(GEM_TILT), seen = [], P = paint();
  GEM.forEach((face, n) => {
    const p = face.map(([a, b, c]) => { const u = a * ca - c * sa, w = a * sa + c * ca; return [u, b * ct + w * st, w * ct - b * st]; }), [A, B, C] = p;
    const u = B.map((v, i) => v - A[i]), w = C.map((v, i) => v - A[i]); let m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const size = Math.hypot(...m) * (m[0] * A[0] + m[1] * A[1] + m[2] * A[2] < 0 ? -1 : 1); m = m.map((v) => v / size); if (m[2] <= .01) return; // turned away from us
    const lit = m[0] * GEM_LIGHT[0] + m[1] * GEM_LIGHT[1] + m[2] * GEM_LIGHT[2], shine = Math.max(0, 2 * lit * m[2] - GEM_LIGHT[2]) ** 10; // plain light and mirror flash
    seen.push([p.map(([a, b]) => [x + a * s, y + b * s]), .3 + lit * .42 + shine * .5 + heat, n === GEM.length - 1, n % 3 === 0]);
  });
  const path = (p) => { g2.beginPath(); for (const [a, b] of p) g2.lineTo(a, b); g2.closePath(); }; g2.lineJoin = 'round';
  for (const [c, w] of [['#f2fbff', .13], [P.rim, .065]]) { g2.strokeStyle = c; g2.lineWidth = w * s; for (const [p] of seen) { path(p); g2.stroke(); } }
  for (const [p, v, table, low] of seen) {
    const mid = [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2], end = table ? [x + .2 * s, y - .12 * s] : p[2], from = table ? [x - .2 * s, y - .32 * s] : mid, f = g2.createLinearGradient(...from, ...end); // light travels through the stone, so no facet has one flat colour
    f.addColorStop(0, gemTone(v + (low ? -.1 : .1), P.tones)); f.addColorStop(.55, gemTone(v, P.tones)); f.addColorStop(1, gemTone(v + (low ? .3 : -.12), P.tones)); g2.fillStyle = f; path(p); g2.fill();
    g2.strokeStyle = P.edge; g2.lineWidth = .014 * s; g2.stroke();
  }
}
// In the last second the stone whirls like a tornado: streaks of wind circle it in a funnel, wide on top and narrow at the ground.
const WHIRL = 1.1;
function wind(x, y, a, front) {
  g2.lineCap = 'butt'; for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) {
    const h = i / 5, r = .2 + h * .4, cy = y + .38 - h * .72, cx = x, from = a + i * 1.3 + j * Math.PI;
    for (const [col, wide] of [[paint().gust[0], .085], [paint().gust[1], .045]]) for (let n = 0; n < 14; n++) { // each streak tapers off behind its head
      const u = from - n * .15, v = u - .17; if (Math.sin(u - .08) > 0 !== front) continue; g2.globalAlpha = (front ? .9 : .6) * (1 - n / 15); g2.strokeStyle = col; g2.lineWidth = wide * (1 - n / 15); g2.beginPath(); g2.moveTo(cx + Math.cos(u) * r, cy + Math.sin(u) * r * .3); g2.lineTo(cx + Math.cos(v) * r, cy + Math.sin(v) * r * .3); g2.stroke();
    }
  } g2.globalAlpha = 1;
}
// The turning stone and its wind are painted once per position and then only copied; the stone looks the same after every eighth of a turn, the wind after every half.
const TURNS = 24, HEATS = 4, SPAN = 1.6, sprites = new Map(); let spriteKey = '';
function sprite(name, paintIt) {
  const u = cv.width / W, key = paint().name + u; if (key !== spriteKey) { sprites.clear(); spriteKey = key; } let c = sprites.get(name); if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = Math.ceil(SPAN * u); const main = g2; g2 = c.getContext('2d'); g2.setTransform(u, 0, 0, u, 0, 0); paintIt(SPAN / 2, SPAN / 2); g2 = main; sprites.set(name, c); return c;
}
const phase = (a, period) => Math.floor((((a % period) + period) % period) / period * TURNS) % TURNS;
const stone = (a, heat) => { const h = Math.round(Math.min(1, Math.max(0, heat) / .45) * HEATS), n = phase(a, TAU / 8), i = h ? n - n % 3 : n; return sprite('s' + i + ' ' + h, (x, y) => gemShape(x, y, 1, i / TURNS * TAU / 8, h / HEATS * .45)); };
const gale = (a, front) => { const i = phase(a, Math.PI); return sprite('w' + i + front, (x, y) => wind(x, y, i / TURNS * Math.PI, front)); };
function warm() { for (let i = 0; i < TURNS; i++) { stone((i + .5) / TURNS * TAU / 8, 0); gale((i + .5) / TURNS * Math.PI, true); gale((i + .5) / TURNS * Math.PI, false); } const P = paint(); for (const [name] of FIRE) puffOf(name + ' ' + P.name, P.fire[name]); puffOf('halo ' + P.name, P.halo); puffOf('smoke', SMOKE); puffOf('energy', [[0, 'rgb(255 226 122 / .9)'], [.5, 'rgb(255 208 66 / .4)'], [1, 'rgb(255 190 40 / 0)']]); } // done before a level starts, so nothing has to be prepared during play
function diamond(b, t) {
  const storm = b.remote ? 0 : Math.max(0, Math.min(1, 1 - b.t / WHIRL)), turn = b.remote ? t * 1.3 + b.x : (FUSE - b.t) * 1.3 + b.x + storm * storm * 11; // speeds up smoothly to about 20 radians a second
  const k = b.remote ? .3 : 1 - b.t / FUSE, beat = Math.sin(t * (6 + k * 18)), x = b.x + .5, y = b.y + .5, s = 1 + k * .1 + beat * .05; disc(x, y + .37, .26, 'rgb(0 0 0 / .35)', .07);
  g2.globalCompositeOperation = 'lighter'; const glow = puffOf('halo ' + paint().name, paint().halo), r = .62 + k * .2 + beat * .05; g2.drawImage(glow, x - r, y - r, r * 2, r * 2); g2.globalCompositeOperation = 'source-over';
  const put2 = (c, cx, k2, a = 1) => { const q = SPAN * k2; g2.globalAlpha *= a; g2.drawImage(c, cx - q / 2, y - q / 2, q, q); g2.globalAlpha = 1; }, gust = .75 + storm * .25;
  if (storm) put2(gale(turn, false), x, gust, storm);
  put2(stone(turn, k > .55 ? (k - .55) * (.6 + .4 * beat) : 0), x + Math.sin(turn * .7) * .03 * storm, s);
  if (storm) put2(gale(turn, true), x, gust, storm);
  const tw = Math.abs(Math.sin(t * 2.6 + b.x)) * .13 * (1 - storm); if (tw > .01) { line('#ffffff', .03, [x - .2 - tw, y - .2], [x - .2 + tw, y - .2]); line('#ffffff', .03, [x - .2, y - .2 - tw], [x - .2, y - .2 + tw]); } if (b.remote) { line('#dfe6ea', .035, [x, y - .3 * s], [x + .08, y - .47]); disc(x + .08, y - .47, .06, Math.floor(t * 4) % 2 ? '#ff3b52' : '#8f1526'); }
}
/* ---- Magic: stars, whirls, and the wand ---- */
const WARP = .8, STARS = .3, GROW = .25; // seconds: a trip through a burrow, stars before a diamond, the diamond growing
function star(x, y, r, c) { g2.fillStyle = c; g2.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? r * .28 : r; g2.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g2.fill(); }
function twinkles(x, y, r, t, n, a) { const c = ['#ffffff', '#ffe27a', paint().icon[1]]; for (let i = 0; i < n; i++) { const q = i / n * TAU + t * 5, d = r * (.7 + .3 * Math.sin(i * 5.3)); g2.globalAlpha = Math.max(0, a) * (.55 + .45 * Math.sin(t * 24 + i * 2)); star(x + Math.cos(q) * d, y + Math.sin(q) * d * .85, .09 + (i % 3) * .035, c[i % 3]); } g2.globalAlpha = 1; }
const ageOf = (b) => (b.remote ? 9 : FUSE) - b.t;
// The diamond itself counts from the moment it is planted; only its picture waits for the stars.
function appear(b, t) { const k = Math.min(1, (ageOf(b) - STARS) / GROW); if (k <= 0) return; if (k === 1) return diamond(b, t); const s = k * (1 + Math.sin(k * Math.PI) * .35); at(b.x + .5, b.y + .5, 0, () => { g2.translate(-b.x - .5, -b.y - .5); diamond(b, t); }, s); }
function conjure(b) { const a = ageOf(b), end = STARS + GROW + .15; if (a < end) twinkles(b.x + .5, b.y + .5, a < STARS ? .75 - a / STARS * .5 : .25 + (a - STARS) * 1.7, a, 11, Math.min(1, a * 12) * Math.min(1, (end - a) * 5)); }
// A whirlpool of light; everything in it turns inwards.
function whirl(x, y, r, t) {
  const a0 = g2.globalAlpha, c = ['#ffffff', '#c9a2ff', '#7cd8ff']; disc(x, y, r, '#2a1458', r * .86); disc(x, y, r * .7, '#4a22a0', r * .6); g2.lineCap = 'round';
  for (let i = 0; i < 6; i++) { g2.strokeStyle = c[i % 3]; g2.lineWidth = r * .1; g2.globalAlpha = a0 * .85; g2.beginPath(); for (let k = 0; k <= 26; k++) { const q = k / 26, a = i / 6 * TAU + t * 5 - q * 3.4, d = r * (.1 + q * .85); g2.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d * .86); } g2.stroke(); }
  g2.globalAlpha = a0; disc(x, y, r * .16, '#ffffff', r * .14);
}
// The way home: the whirl opens wide, pulls the hedgehog in, closes again and leaves a puff of stars.
function sucked(g, p, t) {
  const x = g.exit.x + .5, y = g.exit.y + .5, k = Math.min(1, after / 1.15), big = k < 1 ? Math.min(1, after * 4) : Math.max(0, 1 - (after - 1.15) * 5); if (big > 0) whirl(x, y + .05, .35 + big * .95, after * 2);
  if (k < 1) { for (let i = 0; i < 16; i++) { const q = (after * 1.4 + i / 16) % 1, a = i * 2.4 + q * 5, d = (1 - q) * 2.3; g2.globalAlpha = Math.min(1, q * 3); star(x + Math.cos(a) * d, y + Math.sin(a) * d * .86, .07 + (1 - q) * .12, ['#ffffff', '#ffe27a', '#c9a2ff'][i % 3]); } g2.globalAlpha = 1;
    const d = Math.sin(k * Math.PI) * .45, a = k * k * 13; at(x + Math.cos(a) * d, y + Math.sin(a) * d, a, () => hedgehog({ ...p, x: -.5, y: -.5, safe: 0, moving: false }, t), 1.3 * (1 - k * k)); } else twinkles(x, y, .3 + (after - 1.15) * 2.2, after, 16, 1 - (after - 1.15) / .75);
}
// The last garden is won: a short party. Two friends lift the hedgehog, and fireworks go off over the garden.
let party = null; const PARTY_LEN = 10;
const FIREWORKS = Array.from({ length: 14 }, (_, i) => ({ t: .5 + i * .5 + (i % 3) * .15, x: 2.5 + (i * 5.3) % 16, y: 1.8 + (i * 2.9) % 4, c: i, r: 1.4 + (i * .37) % .9 }));
const FANFARE = [[523, .16], [659, .16], [784, .16], [1047, .5], [784, .16], [1047, .16], [1319, 1.4]]; // notes and their lengths in seconds
function startParty(purse) {
  party = { t: 0, purse }; resize();
  if (ac && soundOn) { if (!band) band = makePlayer(ac, ac.destination); let at = ac.currentTime + .05; for (const [f, len] of FANFARE) { tone(f, f, len, 'triangle', .11, at); tone(f / 2, f / 2, len, 'square', .03, at); at += len; } for (const f of FIREWORKS) band.boom(ac.currentTime + f.t + .9, .5); }
}
function endParty() { const purse = party.purse; party = null; show(`<h2>Home at last!</h2><p>You finished all ${LEVELS.length} levels with ${purse} energy.</p><div class="menu">${btn('menu', 'Main menu')}</div>`); }
function celebrate(g, t) {
  const P = party.t, cols = paint().icon.concat(['#ffe27a', '#ffffff']), ease = (q) => 1 - (1 - Math.min(1, Math.max(0, q))) ** 3;
  for (const f of FIREWORKS) { // a spark rises, then a ring of stars spreads, falls and fades
    const a = P - f.t; if (a < 0) continue;
    if (a < .9) { disc(f.x, 11.5 - (11.5 - f.y) * (a / .9), .07, '#ffe27a'); continue; }
    const b = a - .9, k = Math.min(1, b / 1.4); if (k >= 1) continue;
    g2.globalAlpha = 1 - k; for (let i = 0; i < 18; i++) { const an = i / 18 * TAU + f.c, d = f.r * ease(b / .5), x = f.x + Math.cos(an) * d, y = f.y + Math.sin(an) * d + 1.2 * b * b; star(x, y, .14 * (1 - k) + .04, cols[(f.c + i) % cols.length]); } g2.globalAlpha = 1;
  }
  // the hedgehog rises out of the portal, carried by a ladybird and a bee
  const lift = ease(P / 1.1) * 1.1 + (P > 1.1 ? Math.sin(P * 5) * .04 : 0), X = g.exit.x + .5, Y = g.exit.y + .5 - lift, fly = 1 - ease(P / 1.1);
  const lx = X - .95 - fly * 1.5, ly = Y + .15 + Math.sin(P * 4) * .08, bx = X + .95 + fly * 1.5, by = Y + .05 + Math.cos(P * 4) * .08;
  line('#22161f', .04, [lx + .18, ly - .03], [X - .3, Y + .02]); line('#2b1d2b', .04, [bx - .18, by - .03], [X + .3, Y + .02]);
  sized(X - .5, Y - .5, 1.3, () => hedgehog({ ...g.players[0], x: X - .5, y: Y - .5, safe: 0, moving: false, dashing: false, fresh: 0, dir: [0, 1] }, t));
  disc(lx, ly, .2, '#d8344a'); line('#22161f', .03, [lx, ly - .2], [lx, ly + .2]); disc(lx, ly - .2, .09, '#22161f'); for (const [sx, sy] of [[-.09, -.06], [.08, -.04], [-.02, .1]]) disc(lx + sx, ly + sy, .045, '#22161f');
  const flap = Math.abs(Math.sin(P * 30)); disc(bx - .05, by - .25, .1 + flap * .04, 'rgb(255 255 255 / .85)'); disc(bx, by, .19, '#ffd042'); for (const sx of [-.1, .06]) line('#2b1d2b', .05, [bx + sx, by - .19], [bx + sx, by + .19]); disc(bx + .14, by - .1, .035, '#2b1d2b');
}
function wand(p, x, y, t) {
  const [dx] = p.dir, sway = Math.sin(t * (p.moving ? 14 : 2.2)) * (p.moving ? .025 : .012);
  const age = t - (p.cast ?? -9), up = age < .5 ? Math.sin(Math.min(1, age / .5) * Math.PI) : 0, side = dx || 1, hx = x + side * .34, hy = y + .2, a = -.95 - up * .75 + sway * 2, ex = hx + side * Math.cos(a) * .32, ey = hy + Math.sin(a) * .32;
  line('#fff1d0', .095, [hx, hy], [ex, ey]); line('#6b3f1f', .055, [hx, hy], [ex, ey]); line('#f7ead0', .06, [ex - side * Math.cos(a) * .05, ey - Math.sin(a) * .05], [ex, ey]); disc(hx, hy, .065, '#c9966a'); disc(hx, hy, .05, '#f7d9ae'); if (up) star(ex, ey, .1 + up * .16, '#fff6b8'); else star(ex, ey, .06 + Math.abs(Math.sin(t * 3)) * .03, '#ffe27a');
}
// A puffball of the given radius standing on the ground at (x, y): round, pale and freckled, with a little mouth on top. ripe 0..1 makes it look awake and ready to puff.
function puffball(x, y, r, t, ripe, face = true) {
  const sh = ripe > .8 ? Math.sin(t * 38) * r * .03 : 0, w = r * (1 + Math.sin(t * 3 + x) * .025), cy = y - r * .88; x += sh;
  disc(x, y + r * .04, r * .95, 'rgb(0 0 0 / .22)', r * .22); disc(x, y - r * .08, r * .42, '#cbb58a', r * .2); disc(x, cy, w + .035, '#fff6dc', r * .93 + .035); disc(x, cy, w, '#d9c59b', r * .93); disc(x - r * .07, cy - r * .07, w * .88, '#eedfbd', r * .8); disc(x - r * .22, cy - r * .3, r * .46, '#fbf3de', r * .34); gloss(x, cy, w, r * .93, .75);
  for (let i = 0; i < 9; i++) { const a = i * 2.4 + 1, d = r * (.3 + (i % 4) * .17); disc(x + Math.cos(a) * d, cy + Math.sin(a) * d * .9, r * (.035 + (i % 3) * .014), '#b99c68'); }
  disc(x, cy - r * .88, r * (.17 + ripe * .07), '#8d6f45', r * .085); disc(x, cy - r * .88, r * (.1 + ripe * .06), '#3d2c1a', r * .045);
  if (!face) { for (const s of [-1, 1]) line('#5f4a2e', r * .05, [x + s * r * .32, cy + r * .02], [x + s * r * .22, cy + r * .07], [x + s * r * .12, cy + r * .02]); return; } // still asleep
  for (const s of [-1, 1]) disc(x + s * r * .52, cy + r * .2, r * .17, `rgb(232 120 100 / ${.25 + ripe * .5})`, r * .12); eyes(x, cy - r * .05, [0, 1], r * .26, r * .17); disc(x, cy + r * .36, r * (.16 - ripe * .05), '#4a3120', r * (.05 + ripe * .07));
}
// Little puffballs on the ground, and the spot where a spore is going to land.
function younglings(g, t) {
  for (const s of g.spores) { disc(s.x + .5, s.y + .7, .1 + s.t * .24, 'rgb(255 246 220 / .28)', .05 + s.t * .12); disc(s.x + .5, s.y + .7, .06 + s.t * .16, 'rgb(0 0 0 / .3)', .03 + s.t * .08); }
  for (const f of g.puffs) { const k = Math.min(1, f.age / PUFF.grow); puffball(f.x + .5, f.y + .88, .12 + k * .26, t, k < 1 ? 0 : .5 + .5 * Math.sin(t * 5 + f.x), k >= 1); }
}
function spores(g, t) { for (const s of g.spores) { const x = s.fx + .5 + (s.x - s.fx) * s.t, y = s.fy - .4 + (s.y + 1 - s.fy) * s.t - Math.sin(s.t * Math.PI) * 1.9; for (let i = 0; i < 6; i++) { const a = -Math.PI * (i + .5) / 6; line('#fff6dc', .025, [x, y], [x + Math.cos(a) * .24, y + Math.sin(a) * .24 - .03]); disc(x + Math.cos(a) * .24, y + Math.sin(a) * .24 - .03, .035, '#ffffff'); } disc(x, y + .05, .12, '#fff6dc'); disc(x, y + .05, .09, '#9c7c4c'); } }
// Marks the cells that are about to be hit during the last moments of the fuse.
function warnings(g) {
  for (const b of g.balls) if (!b.remote && b.t < .7) {
    g2.globalAlpha = .35 + .35 * (1 - b.t / .7); const mark = (x, y) => { disc(x + .5, y + .5, .18, '#fff'); disc(x + .5, y + .5, .13, paint().mark); };
    for (const [dx, dy] of DIRS) for (let r = 1; r <= b.range; r++) { const x = b.x + dx * r, y = b.y + dy * r, v = g.grid[id(x, y)]; if (v === STUMP) break; mark(x, y); if (v === LEAF) break; } g2.globalAlpha = 1;
  }
}
// Fire is built from many soft, glowing puffs that flicker and lick upwards: white-hot inside, then three shades of the garden's stone, cooling into smoke.
const puffs = {}, puffOf = (name, stops) => { if (puffs[name]) return puffs[name]; const p = puffs[name] = document.createElement('canvas'); p.width = p.height = 64; const q = p.getContext('2d'), f = q.createRadialGradient(32, 36, 0, 32, 32, 32); stops.forEach(([at2, col]) => f.addColorStop(at2, col)); q.fillStyle = f; q.fillRect(0, 0, 64, 64); return p; };
const FIRE = [ // name, radius, puffs per cell, sideways spread, lift, moment it starts to cool, blending
  ['red', .4, 5, .13, .12, .75, 'source-over'],
  ['orange', .32, 6, .11, .09, .6, 'source-over'],
  ['yellow', .24, 6, .07, .05, .45, 'lighter'],
  ['white', .17, 5, .035, .02, .3, 'lighter'],
];
const SMOKE = [[0, 'rgb(150 140 130 / .6)'], [.5, 'rgb(135 126 118 / .3)'], [1, 'rgb(120 112 104 / 0)']];
function bursts(g, t) {
  const P = paint(), thrift = g.clouds.length > 60 ? .6 : 1; // huge chains get by with fewer puffs per cell
  const stamp = (img, x, y, r, tall = 1.2) => g2.drawImage(img, x - r, y - r * tall * 1.1, r * 2, r * 2 * tall);
  g2.globalCompositeOperation = 'lighter'; for (const c of g.clouds) if (!c.d) { const k = 1 - c.t / CLOUD; g2.globalAlpha = .5 * (1 - k); stamp(puffOf('orange ' + P.name, P.fire.orange), c.x + .5, c.y + .5, 1.9 + k * .5, 1); } // light on the ground
  for (const [name, radius, full, spread, lift, cool, blend] of FIRE) {
    const img = puffOf(name + ' ' + P.name, P.fire[name]), count = Math.ceil(full * thrift); g2.globalCompositeOperation = blend;
    for (const c of g.clouds) {
      const k = 1 - c.t / CLOUD, grow = Math.min(1, .45 + k * 4) * (k < .5 ? 1 : 1 - (k - .5) * .75), [dx, dy] = c.d || [0, 0]; g2.globalAlpha = Math.max(0, Math.min(1, 1 - (k - cool) / (1 - cool) * 1.05)); if (!g2.globalAlpha) continue;
      for (let i = 0; i < count; i++) {
        const q = (i + .5) / count - .5, a = Math.sin(t * 21 + i * 2.4 + c.x * 5.1 + c.y * 3.3), b = Math.sin(t * 33 + i * 4.1 + c.x * 2.3 + c.y * 7.7), tip = c.end ? 1 - Math.max(0, q + .15) * .85 : c.d ? 1 : 1.3, r = radius * grow * tip * (.95 + b * .16), ang = i / count * TAU;
        const px = c.x + .5 + (c.d ? dx * q * 1.06 - dy * a * spread : Math.cos(ang) * spread * 1.3), py = c.y + .54 + (c.d ? dy * q * 1.06 + dx * a * spread : Math.sin(ang) * spread * 1.3) - lift * (.5 + b * .5) - k * k * .16;
        stamp(img, px, py, r, 1.25 + b * .18);
      }
    }
  }
  g2.globalCompositeOperation = 'source-over'; for (const s of smoke) { const k = s.t / s.life; g2.globalAlpha = Math.min(1, k * 6) * (1 - k) * .8; stamp(puffOf('smoke', SMOKE), s.x + Math.sin(s.t * 3 + s.x * 9) * .06, s.y - s.t * .75, .2 + k * .32, 1); } g2.globalAlpha = 1;
}
// A few loose seeds per cell: sunflower, maize and pumpkin.
function seeds(n, i) {
  const [cx, cy] = xy(i), kind = Math.floor(noise(cx, cy, 42) * 3);
  for (let k = 0; k < n; k++) { const a = k * 2.4 + noise(cx, cy, 43) * 6, r = .09 * Math.sqrt(k) + (k ? .06 : 0); at(cx + .5 + Math.cos(a) * r, cy + .55 + Math.sin(a) * r * .85, noise(cx, cy, k + 44) * TAU, () => {
    disc(.012, .02, .098, 'rgb(0 0 0 / .4)', .062);
    if (kind === 0) { disc(0, 0, .095, '#f4ead2', .056); for (const q of [-.026, 0, .026]) line('#2c2620', .013, [-.065, q * .7], [0, q], [.065, q * .7]); }
    else if (kind === 1) { disc(0, 0, .08, '#d98a10', .066); disc(-.008, -.008, .066, '#ffcb2e', .052); disc(.05, 0, .022, '#fff0b8', .026); }
    else { disc(0, 0, .098, '#b9b27a', .06); disc(0, 0, .082, '#f3efc6', .045); line('#cfc88f', .012, [-.05, 0], [.055, 0]); }
    disc(-.03, -.022, .015, 'rgb(255 255 255 / .8)', .01);
  }); }
}
function gift(o) {
  const x = o.x + .5, y = o.y + .5; g2.globalAlpha = .55; disc(x, y, .47, '#fff'); g2.globalAlpha = 1; disc(x + .04, y + .08, .46, 'rgb(0 0 0 / .3)'); disc(x, y, .41, '#43304a'); disc(x, y, .36, '#ffe6a8'); gloss(x, y, .36, .36, .6); const c = '#43304a';
  if (o.kind === 'ball') gemShape(x, y, .62); else if (o.kind === 'range') { line(c, .08, [x - .22, y], [x + .22, y]); line(c, .08, [x, y - .22], [x, y + .22]); } else if (o.kind === 'speed') { for (const s of [-.12, .06]) line(c, .08, [x + s, y - .16], [x + s + .14, y], [x + s, y + .16]); }
  else if (o.kind === 'roll') { for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; line(c, .05, [x + Math.cos(a) * .17, y + Math.sin(a) * .17], [x + Math.cos(a) * .32, y + Math.sin(a) * .32]); } disc(x, y, .17, '#ff9ad5'); } else if (o.kind === 'remote') { disc(x, y + .08, .13, c); line(c, .06, [x, y], [x + .1, y - .22]); disc(x + .1, y - .22, .06, '#d8344a'); }
  else { disc(x - .08, y - .05, .11, '#d8344a'); disc(x + .08, y - .05, .11, '#d8344a'); g2.fillStyle = '#d8344a'; g2.beginPath(); g2.moveTo(x - .18, y); g2.lineTo(x + .18, y); g2.lineTo(x, y + .22); g2.fill(); }
}
function foe(f, t) {
  const x = f.px + .5, y = f.py + .5, d = f.dir, w = Math.sin(t * 10 + f.x); if (f.hurt > 0 && Math.floor(t * 14) % 2) return; disc(x + .07, y + .36, .4, 'rgb(0 0 0 / .15)', .13); disc(x + .02, y + .34, .31, 'rgb(0 0 0 / .22)', .09);
  if (f.kind === 'slug') { disc(x, y + .17, .38 + w * .03, '#c25b7c', .17); disc(x + d[0] * .16, y, .2, '#dd7c99', .24); gloss(x, y + .17, .38 + w * .03, .17, .8); gloss(x + d[0] * .16, y, .2, .24, .8); for (const s of [-.24, -.08, .08, .24]) disc(x + s, y + .2, .04, '#f3a6bd', .03); disc(x - .06, y - .1, .06, '#ffc7d8', .035); for (const s of [-.08, .08]) line('#dd7c99', .045, [x + d[0] * .18 + s, y - .12], [x + d[0] * .18 + s * 1.5, y - .3]); eyes(x + d[0] * .18, y - .17, d, .09); }
  else if (f.kind === 'beetle') {
    const c = f.rush ? ['#b85c00', '#ffa31f'] : ['#23487c', '#4482cc'], big = f.big || 0; for (const q of [-.15, .05, .25]) line('#22161f', .05, [x - .4, y + q + w * .03], [x + .4, y + q - w * .03]);
    disc(x, y + .04, .32, c[0], .34); disc(x, y + .02, .28, c[1], .29); line(c[0], .04, [x, y - .2], [x, y + .34]); gloss(x, y + .03, .32, .33); disc(x - .12, y - .12, .06, 'rgb(255 255 255 / .6)', .035);
    const hx = x + d[0] * .2, hy = y + d[1] * .2 - .1, a = Math.atan2(d[1], d[0]); for (const q of [-1, 1]) at(hx, hy, a, () => line('#1c2f4f', .065, [.08, q * .1], [.26, q * .19], [.38, q * .06])); disc(hx, hy, .17, '#1c2f4f'); if (big > .05) for (const q of [-1, 1]) disc(hx + d[0] * .02 + q * (.07 + big * .055), hy - .03 - big * .05, .05 + big * .085, '#1c2f4f'); eyes(hx + d[0] * .02, hy - .03 - big * .05, d, .07 + big * .055, .05 + big * .068); // eyes on stalks when it has spotted you
   
  }
  else if (f.kind === 'wasp') { const sat = f.rest > 0, z = sat ? y + .1 : y - .1 + w * .04; for (const s of [-1, 1]) if (sat) at(x + s * .17, z - .16, s * .9, () => disc(0, 0, .1, 'rgb(255 255 255 / .75)', .2)); else disc(x + s * .25, z - .15, .2, 'rgb(255 255 255 / .7)', .11 + Math.abs(Math.sin(t * 40)) * .07); disc(x, z, .29, '#a8691a', .25); disc(x, z, .27, '#ffc935', .23); disc(x, z - .11, .14, '#ffeb9a', .05); g2.fillStyle = '#3a2430'; g2.fillRect(x - .12, z - .2, .08, .4); g2.fillRect(x + .06, z - .2, .08, .4); gloss(x, z, .28, .24); disc(x + d[0] * .22, z, .15, '#3a2430'); eyes(x + d[0] * .24, z - .03, d, .06, .05); }
  else if (f.kind === 'snail') { disc(x, y + .24, .38, '#8fa65a', .12); disc(x + d[0] * .28, y + .05, .13, '#a9c06f', .2); gloss(x + d[0] * .28, y + .05, .13, .2, .7); eyes(x + d[0] * .28, y - .1, d, .06, .05); if (f.hp > 1) { disc(x - d[0] * .07, y - .02, .29, '#a5643c'); disc(x - d[0] * .07, y - .02, .18, '#d69a62'); disc(x - d[0] * .07, y - .02, .08, '#a5643c'); gloss(x - d[0] * .07, y - .02, .29); disc(x - d[0] * .07 - .1, y - .15, .05, 'rgb(255 255 255 / .6)', .03); } }
  else { disc(x, y, .29, '#e9dcc0'); for (const [lc, lw] of [['#e9dcc0', .1], ['#22161f', .05]]) for (const s of [-1, 1]) for (const k of [-.2, 0, .2]) line(lc, lw, [x, y], [x + s * .3, y + k - .14 + w * .04], [x + s * .42, y + k + .16]); disc(x, y, .25, '#3a2430'); disc(x - .05, y - .05, .17, '#5a3a4c'); gloss(x, y, .25, .25, .9); disc(x, y + .06, .1, '#e6c14a'); line('#3a2430', .03, [x - .06, y + .06], [x + .06, y + .06]); eyes(x, y - .1, d, .09, .06); }
}
function ladybird(l, t) { // the helper: seen from above, always red with black spots
  const x = l.px + .5, y = l.py + .5, chew = l.chew > 0, w = chew || l.spray ? 0 : Math.sin(t * 13); disc(x + .07, y + .13, .37, 'rgb(0 0 0 / .3)', .35);
  at(x, y, Math.atan2(l.dir[1], l.dir[0]), () => {
    for (const s of [-1, 1]) for (const [k, a] of [[-.16, 1], [.02, -1], [.18, 1]]) line('#1b1516', .05, [k, s * .22], [k + a * w * .05, s * .4]); for (const s of [-1, 1]) { line('#1b1516', .03, [.34, s * .07], [.46, s * .17 + w * .01]); disc(.46, s * .17 + w * .01, .032, '#1b1516'); }
      const m = chew ? Math.abs(Math.sin(t * 16)) * .05 : 0; disc(.27 + m, 0, .18, '#1b1516', .2); for (const s of [-1, 1]) { disc(.33 + m, s * .1, .07, '#fff'); disc(.355 + m, s * .1, .038, '#1b1516'); }
    disc(-.03, 0, .36, '#fff1d0', .35); disc(-.03, 0, .325, '#a3130f', .315); disc(-.02, 0, .3, '#e8261c', .285); disc(.02, -.12, .13, 'rgb(255 255 255 / .22)', .07);
    line('#1b1516', .035, [-.35, 0], [.27, 0]); for (const s of [-1, 1]) for (const [a, b, r] of [[.12, .13, .06], [-.1, .17, .065], [-.2, .07, .045]]) disc(a, s * b, r, '#1b1516');
  }); gloss(x - l.dir[0] * .03, y - l.dir[1] * .03, .32, .32, .9);
  if (chew) { const up = (1.4 - l.chew) * .25; g2.globalAlpha = Math.min(1, l.chew * 2); g2.font = '700 .4px Georgia, serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.lineJoin = 'round'; g2.lineWidth = .12; g2.strokeStyle = '#1d4027'; const ty = Math.max(.4, y - .6 - up), tx = Math.min(W - 1, Math.max(1, x)); g2.strokeText('Yum!', tx, ty); g2.fillStyle = '#fff3c4'; g2.fillText('Yum!', tx, ty); g2.globalAlpha = 1; }
}
// Wasps on their way out or back: they rise over the garden and touch nobody.
// The snake: a long green body that waves from side to side, or a coil on the way out with its head up.
function snake(g, t) {
  const n = g.snake, coil = n.mode === 'coil', pts = [], shiver = n.hurt ? Math.sin(t * 60) * .04 : 0, k = coil ? Math.min(1, n.t / 1.2) : 0; let head = null, dir = [0, 1];
  for (let i = 0; i <= 40; i++) {
    const b = i / 40 * SNAKE, [x, y] = g.along(b), [x2, y2] = g.along(b + .15), l = Math.hypot(x - x2, y - y2), wave = l > .01 ? Math.sin(b * 4.6 + n.d * 4) * .13 : 0; let px = x + .5 - (y - y2) / (l || 1) * wave, py = y + .62 + (x - x2) / (l || 1) * wave;
    if (k) { const a = i / 40 * TAU * 2.3 - .6, r = .1 + i / 40 * .33; px += (g.exit.x + .5 + Math.cos(a) * r - px) * k; py += (g.exit.y + .6 + Math.sin(a) * r * .72 - (1 - i / 40) * .14 - py) * k; }
    pts.push([px + shiver, py, .06 + .1 * Math.sin(Math.min(1, (1 - i / 40) * 1.5 + .08) * Math.PI / 2)]); if (!i && l > .01) dir = [(x - x2) / l, (y - y2) / l];
  }
  for (const [x, y, r] of pts) disc(x, y + .1, r, 'rgb(0 0 0 / .16)', r * .7); for (let i = 40; i >= 0; i--) { const [x, y, r] = pts[i]; disc(x, y, r + .035, '#fff6dc'); }
  for (let i = 40; i >= 0; i--) { const [x, y, r] = pts[i]; if (k > .5 && i % 8 === 7) disc(x, y, r + .03, '#1f5a2c'); disc(x, y, r, '#2f8a3f'); } for (let i = 40; i >= 0; i--) { const [x, y, r] = pts[i]; disc(x, y - r * .2, r * .62, i % 5 < 2 ? '#ffd24a' : '#5cbf55'); }
  const up = coil ? k * .2 : 0; head = [pts[0][0] + dir[0] * .06, pts[0][1] - up - .03]; if (up) line('#2f8a3f', .22, pts[0], head); const [hx, hy] = head, look = coil ? [0, 1] : dir; if (t % 1.3 < .35) { const tx = hx + look[0] * .34, ty = hy + .05 + look[1] * .26; line('#d8344a', .03, [hx, hy + .04], [tx, ty]); for (const q of [-.05, .05]) line('#d8344a', .025, [tx, ty], [tx + look[0] * .07 + look[1] * q, ty + look[1] * .06 + look[0] * q]); }
  disc(hx, hy, .235, '#fff6dc', .2); disc(hx, hy, .2, '#2f8a3f', .165); disc(hx, hy - .04, .15, '#5cbf55', .1); gloss(hx, hy, .2, .165, .8); eyes(hx + look[0] * .05, hy - .05, look, .09, .062); for (const q of [-1, 1]) disc(hx + look[0] * .13 + q * .03, hy + .07, .012, '#173f1f');
}
function flying(q, t) { if (q.mode === 'away') return; const k = q.mode === 'leave' ? q.t : 1 - q.t, f = q.f; g2.save(); g2.globalAlpha = Math.max(0, 1 - k); g2.translate(q.side * k * k * 5, -k * k * 4); sized(f.px, f.py, .88 - k * .3, () => foe({ ...f, rest: 0, hurt: 0, dir: q.mode === 'leave' ? [q.side, 0] : [-q.side, 0] }, t)); g2.restore(); }
function bee(b, t) { // a friend: round and fluffy, rosy cheeks, a daisy on her head
  const x = b.x + .5, y = b.y + .4 + Math.sin(t * 7) * .06, d = b.dir[0]; disc(x, b.y + .92, .22, 'rgb(0 0 0 / .18)', .06); for (const s of [-1, 1]) disc(x - d * .08 + s * .13, y - .27, .13, 'rgb(225 245 255 / .85)', .17 + Math.sin(t * 60) * .04);
  disc(x, y, .34, '#fff6dc', .29); disc(x, y, .3, '#f5a21d', .25); for (const q of [-.16, .02]) { g2.fillStyle = '#6b4020'; g2.beginPath(); g2.ellipse(x - d * (q + .1), y, .045, .22, 0, 0, TAU); g2.fill(); } gloss(x, y, .3, .25, .8);
  disc(x + d * .2, y - .01, .19, '#ffd98a', .18); eyes(x + d * .24, y - .04, b.dir, .075, .055); for (const s of [-.1, .1]) disc(x + d * .24 + s, y + .06, .035, '#ff8f8f', .025); g2.strokeStyle = '#6b4020'; g2.lineWidth = .02; g2.beginPath(); g2.arc(x + d * .24, y + .05, .05, .3, 2.8); g2.stroke();
  for (let i = 0; i < 6; i++) disc(x + d * .16 + Math.cos(i * 1.05) * .065, y - .23 + Math.sin(i * 1.05) * .065, .042, '#ffffff'); disc(x + d * .16, y - .23, .04, '#ffc928');
}
function moth(m, t) { // the big butterfly
  const x = m.x + .5, y = m.y + .5 + Math.sin(t * 2.4) * .3, flap = .45 + Math.abs(Math.sin(t * 6)) * .55, d = Math.sign(m.v), [deep, light, mid] = paint().icon; disc(x, y + 1.5, .8 * flap, 'rgb(0 0 0 / .15)', .15);
  at(x, y, d * .18, () => { for (const s of [-1, 1]) { g2.save(); g2.scale(s * flap, 1); for (const [a, b, rx, ry, rot] of [[.62, -.42, .72, .5, -.6], [.48, .45, .5, .4, .7]]) { g2.save(); g2.translate(a, b); g2.rotate(rot); disc(0, 0, rx + .06, '#fff6dc', ry + .06); disc(0, 0, rx, '#2b1d2b', ry); disc(-.03, 0, rx * .84, deep, ry * .8); disc(-.1, 0, rx * .58, mid, ry * .56); disc(-.16, 0, rx * .3, light, ry * .32); for (const q of [-.5, 0, .5]) disc(rx * .9 * Math.cos(q), ry * .88 * Math.sin(q), .045, '#fff'); g2.restore(); } g2.restore(); }
    disc(0, .05, .11, '#fff6dc', .5); disc(0, .05, .085, '#2b1d2b', .46); disc(0, -.4, .12, '#2b1d2b'); eyes(0, -.42, [d, 0], .06, .045); for (const s of [-1, 1]) { line('#2b1d2b', .03, [s * .04, -.5], [s * .14, -.72], [s * .24, -.8]); disc(s * .24, -.8, .04, '#ffd042'); } }); twinkles(x - d * .9, y + .2, .7, t * .6, 7, .8);
}
// The ladybird's defence: a jet of yellow drops that arcs over to the spider and covers it.
function squirt(l) {
  const f = l.spray.foe, k = 1 - l.spray.t / SPRAY, ax = l.px + .5 + l.dir[0] * .35, ay = l.py + .5 + l.dir[1] * .35, bx = f.px + .5, by = f.py + .5;
  for (let i = 0; i < 16; i++) { const q = k * 2.2 - i * .085; if (q < 0 || q > 1) continue; const wob = Math.sin(i * 7.3) * .09 * q, x = ax + (bx - ax) * q + wob, y = ay + (by - ay) * q - Math.sin(q * Math.PI) * .28 + wob, r = .055 + (i % 3) * .02; disc(x, y, r + .02, '#a86f00'); disc(x, y, r, '#ffd21f'); disc(x - r * .3, y - r * .3, r * .3, '#fff6c0'); }
  const wet = Math.max(0, Math.min(1, (k - .45) * 2.4)); if (wet) for (let i = 0; i < 7; i++) { const a = i * 2.4, r = .05 * i ** .75; disc(bx + Math.cos(a) * r, by + Math.sin(a) * r + wet * .06, .1 * wet, 'rgb(255 205 25 / .9)', .085 * wet); }
}
// A beaten pest is startled: its eyes bulge a little and sink back (kept gentle for young players).
function eyePop(p, t) { // also used for the ladybird

  const x = p.x + .5, y = p.y + .5, k = p.size, out = .42, q = Math.min(1, p.t / out);
  if (p.kind && p.t < .6) { g2.save(); g2.globalAlpha = Math.min(1, (.6 - p.t) * 5); const s = 1 + Math.sin(q * Math.PI) * .18; g2.translate(x + Math.sin(p.t * 70) * .03, y + .37); g2.scale(.88 / s, .88 * s); g2.translate(-x, -y - .37); foe({ kind: p.kind, px: p.x, py: p.y, x: p.x, dir: [0, 1], hurt: 0, hp: 1 }, 0); disc(x, y + .1, .06, '#22161f', .09); g2.restore(); }
  // Gentle startle: the eyes bulge a little and sink back into the head. They never pop out, fall or roll away.
  const reach = .08 * Math.sin(q * Math.PI), late = 0;
  g2.globalAlpha = Math.min(1, (POP - p.t) * 4);
  for (const s of [-1, 1]) {
    const bx = x + s * .1 * k, by = y - .12 * k; let ex = bx + s * reach * .75 * k, ey = by - reach * k, r = .155 * k;
    disc(ex, ey, r + .025 * k, '#22161f'); disc(ex, ey, r, '#fff'); disc(ex, ey, r * .3, '#22161f'); disc(ex - r * .35, ey - r * .4, r * .16, '#cfe6ff');
  }
  g2.globalAlpha = 1;
}
// The mayor: a stout slug in a top hat, with round glasses, a curled moustache, a beard and a pipe that blows soap bubbles.
function mayor(x, y, d, t) {
  const sway = Math.sin(t * 2.4) * .02, shape = (c, f) => { g2.fillStyle = c; g2.beginPath(); f(); g2.fill(); };
  disc(x, y + .5, 1.15 + Math.sin(t * 5) * .05, '#9c3f66', .45); disc(x, y - .05, .72, '#c25b7c', .8); gloss(x, y - .05, .72, .8, .85); for (const s of [-1, 1]) disc(x + s * .5, y - .06, .13, '#e58aa0', .09);
  for (const [c, k] of [['#cdbfae', 1], ['#f6efe2', .93]]) shape(c, () => { // the beard, parted into locks
    g2.moveTo(x - .5 * k, y + .02); g2.quadraticCurveTo(x - .56 * k, y + .36 * k, x - .36 * k + sway, y + .56 * k); g2.quadraticCurveTo(x - .27 * k, y + .55 * k, x - .2 * k + sway, y + .72 * k); g2.quadraticCurveTo(x - .08 * k, y + .68 * k, x + sway, y + .86 * k);
    g2.quadraticCurveTo(x + .08 * k, y + .68 * k, x + .2 * k + sway, y + .72 * k); g2.quadraticCurveTo(x + .27 * k, y + .55 * k, x + .36 * k + sway, y + .56 * k); g2.quadraticCurveTo(x + .56 * k, y + .36 * k, x + .5 * k, y + .02); g2.quadraticCurveTo(x, y + .2, x - .5 * k, y + .02); });
  for (const s of [-.22, 0, .22]) line('#d9ccba', .03, [x + s, y + .3], [x + s * .95 + sway, y + .56]);
  disc(x, y + .17, .13, '#5a1f3a', .07);
  line('#4a2b1a', .07, [x + .08, y + .19], [x + .42, y + .3], [x + .62, y + .26]); shape('#7a4526', () => g2.roundRect(x + .54, y + .02, .26, .3, .08)); disc(x + .67, y + .03, .13, '#3a2013', .045); // the pipe
  for (let i = 0; i < 3; i++) { const q = (t * .45 + i / 3) % 1, bx = x + .67 + Math.sin(q * 7 + i * 2) * .1 + q * .15, by = y - .02 - q * 1.05, r = .05 + q * .08; g2.globalAlpha = Math.min(1, (1 - q) * 3); disc(bx, by, r, 'rgb(190 232 255 / .45)'); g2.strokeStyle = '#e9f8ff'; g2.lineWidth = .02; g2.beginPath(); g2.arc(bx, by, r, 0, TAU); g2.stroke(); disc(bx - r * .35, by - r * .35, r * .25, '#fff'); } g2.globalAlpha = 1;
  for (const s of [-1, 1]) for (const [c, k] of [['#b9a994', 1.12], ['#fffaf0', 1]]) shape(c, () => { g2.moveTo(x, y + .02 - .03 * k); g2.bezierCurveTo(x + s * .2, y - .1 * k, x + s * .36, y + .16, x + s * .6 * k, y - .12 * k); g2.bezierCurveTo(x + s * .56, y + .26 * k, x + s * .18, y + .25 * k, x, y + .09 * k); }); // the moustache
  disc(x, y - .06, .11, '#e27d97', .085);
  eyes(x, y - .32, d, .25, .17); g2.strokeStyle = '#f2c14e'; g2.lineWidth = .05; for (const s of [-1, 1]) { g2.beginPath(); g2.arc(x + s * .25, y - .32, .215, 0, TAU); g2.stroke(); line('rgb(255 255 255 / .8)', .03, [x + s * .25 - .13, y - .36], [x + s * .25 - .05, y - .45]); line('#f2c14e', .045, [x + s * .46, y - .34], [x + s * .66, y - .4]); } line('#f2c14e', .05, [x - .04, y - .34], [x + .04, y - .34]); // the glasses
  g2.save(); g2.translate(x, y - .74); g2.rotate(-.07 + sway); disc(0, .03, .66, '#150f18', .13); disc(0, 0, .66, '#3a2c40', .12); // the hat
  shape('#2a1f2d', () => { g2.moveTo(-.36, 0); g2.lineTo(-.43, -.62); g2.quadraticCurveTo(0, -.72, .43, -.62); g2.lineTo(.36, 0); g2.quadraticCurveTo(0, .09, -.36, 0); }); disc(0, -.62, .43, '#4a3a50', .07);
  shape('#d8344a', () => { g2.moveTo(-.365, -.03); g2.lineTo(-.385, -.2); g2.quadraticCurveTo(0, -.11, .385, -.2); g2.lineTo(.365, -.03); g2.quadraticCurveTo(0, .06, -.365, -.03); }); line('rgb(255 255 255 / .16)', .05, [-.28, -.26], [-.32, -.54]);
  for (let i = 0; i < 5; i++) disc(.24 + Math.cos(i * TAU / 5) * .075, -.14 + Math.sin(i * TAU / 5) * .075, .05, '#fff'); disc(.24, -.14, .05, '#ffc35c'); g2.restore();
}
// The queen wasp leans into her curves and bobs in the air. Sitting, she folds her wings and comes down to her shadow.
function queen(b, x, y, t) {
  const up = b.lift ?? 1, sits = b.rest > 0, d = sits ? [0, 1] : [Math.sign(Math.round(Math.cos(b.turn ?? 1.6) * 2)), 0];
  disc(x, y + .85, .95 - up * .2, `rgb(0 0 0 / ${.32 - up * .14})`, .2); g2.save(); g2.translate(x, y + (1 - up) * .3 + Math.sin(t * 7) * .09 * up); g2.rotate(Math.cos(b.turn ?? 1.6) * .16 * up);
  if (!sits) for (const s of [-1, 1]) disc(s * .75, -.45, .6, 'rgb(255 255 255 / .65)', .28 + Math.abs(Math.sin(t * 35)) * .12);
  disc(0, .15, .8, '#f2b632', .62); g2.fillStyle = '#3a2430'; for (const s of [-.45, -.06, .32]) g2.fillRect(s, -.32, .16, .94); gloss(0, .15, .8, .62, .9);
  if (sits) for (const s of [-1, 1]) { g2.save(); g2.translate(s * .34, .1); g2.rotate(s * -.35); disc(0, .1, .24, 'rgb(255 255 255 / .7)', .58 + Math.sin(t * 2.5) * .02); g2.restore(); }
  disc(0, -.4, .42, '#3a2430'); eyes(0, -.45, d, .18, .13); line('#d8344a', .1, [-.35, -.02], [.35, -.02]); g2.restore();
}
function drawBoss(b, t) {
  const x = b.x + .5, y = b.y + .5, d = [Math.sign(b.tx - b.x), 0]; if (!(b.hurt > 0 && Math.floor(t * 14) % 2)) {
    if (b.kind !== 'matron') disc(x, y + .85, .95, 'rgb(0 0 0 / .2)', .2);
    if (b.kind === 'mayor') mayor(x, y, d, t);
    else if (b.kind === 'matron') queen(b, x, y, t);
    else { const up = b.up === undefined ? 1 : Math.min(1, (t - b.up) / .6), full = Math.max(0, 1 - b.t / (b.span || 2)); puffball(x, y + .85, b.r * 1.08 * (.25 + .75 * up), t, full); }
  }
  const bx = cam.on ? cam.x + cam.w / 2 - 3.5 : MX - 3, by = cam.on ? cam.y + .15 : .3; g2.fillStyle = '#2a1f2d'; g2.fillRect(bx, by, 7, .4); g2.fillStyle = '#d8344a'; g2.fillRect(bx + .06, by + .06, 6.88 * b.hp / b.max, .28);
}
// Energy: little stars that gather, then fly into the hedgehog, which glows for a moment as they arrive.
const FLY = .7;
function energy(g) {
  if (!motes.length) return; const p = g.players[0], px = p.x + .5, py = p.y + .45, c = ['#ffe27a', '#ffffff', paint().icon[1]]; let glow = 0;
  for (const m of motes) { if (m.t < 0) continue; const k = m.t / FLY, q = k * k * (3 - 2 * k) * k, bend = Math.sin(k * Math.PI) * .35, dx = px - m.x, dy = py - m.y, l = Math.hypot(dx, dy) || 1, x = m.x + dx * q - dy / l * bend, y = m.y + dy * q + dx / l * bend; if (k > .75) glow = Math.max(glow, (k - .75) * 4); g2.globalAlpha = Math.min(1, k * 6) * .85; star(x, y, .13 - k * .05, c[m.c]); }
  if (glow) { g2.globalCompositeOperation = 'lighter'; g2.globalAlpha = glow * .35; g2.drawImage(puffOf('energy', [[0, 'rgb(255 226 122 / .9)'], [.5, 'rgb(255 208 66 / .4)'], [1, 'rgb(255 190 40 / 0)']]), px - .8, py - .8, 1.6, 1.6); g2.globalCompositeOperation = 'source-over'; } g2.globalAlpha = 1;
}
function floating(n) { // a short message that rises from the hedgehog
  const life = 1.8, x = Math.min(W - 1.8, Math.max(1.8, n.x + .5)), y = Math.max(.6, n.y - .5 - n.t * .5); g2.globalAlpha = Math.max(0, Math.min(1, (life - n.t) * 2.5)); g2.font = '700 .62px Georgia, serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.lineJoin = 'round'; g2.lineWidth = .14; g2.strokeStyle = '#1d4027'; g2.strokeText(n.text, x, y); g2.fillStyle = '#ffe27a'; g2.fillText(n.text, x, y); g2.globalAlpha = 1;
}
// The way home: a well of round stones. Everything that belongs to it lies under the creatures, so the hedgehog covers it when it walks past.
function wayHome(g, t) {
  const x = g.exit.x + .5, y = g.exit.y + .5; disc(x + .03, y + .13, .55, 'rgb(0 0 0 / .28)', .49);
  for (let i = 0; i < 11; i++) { const a = i / 11 * TAU, q = noise(i, 2, 8), sx = x + Math.cos(a) * .4, sy = y + .03 + Math.sin(a) * .37, r = .115 + q * .02; disc(sx, sy + .03, r + .012, '#35322f'); disc(sx, sy, r, lit(sx, sy, r, '#e2ddd0', q > .5 ? '#a9a59b' : '#948f85', '#55514b')); }
  disc(x, y + .05, .335, '#2b2723', .305); disc(x, y + .07, .315, g.open ? '#ffd98a' : lit(x + .1, y + .2, .32, '#3a2a38', '#1d131b', '#0a0609'), .28);
  if (!g.open) { g2.strokeStyle = '#fff3d0'; g2.lineWidth = .06; g2.setLineDash([.18, .12]); g2.beginPath(); g2.arc(x, y + .03, .54, 0, TAU); g2.stroke(); g2.setLineDash([]); }
  if (g.open) whirl(x, y + .07, .33, t + after); else for (const s of [-.18, 0, .18]) { const h = s ? .2 : .25; line('#4f3018', .085, [x + s + .012, y + .07 - h], [x + s + .012, y + .07 + h]); line('#a87a4e', .06, [x + s, y + .06 - h], [x + s, y + .06 + h]); line('#dcae7c', .018, [x + s - .014, y + .06 - h], [x + s - .014, y + .06 + h]); }
}
function exitMark(g, t) { // an arrow once it is open
  const x = g.exit.x + .5, y = g.exit.y, b = y - .25 + Math.sin(t * 6) * .1; g2.fillStyle = '#d8344a'; g2.strokeStyle = '#fff3d0'; g2.lineWidth = .07; g2.beginPath(); g2.moveTo(x - .3, b - .35); g2.lineTo(x + .3, b - .35); g2.lineTo(x, b + .05); g2.closePath(); g2.stroke(); g2.fill();
}
// Tells the player what still has to be done.
function exitSign(g) {
  const p = g.players[0]; if (g.open) return;
  if (Math.hypot(p.x - g.exit.x, p.y - g.exit.y) > 2.2) return;
  const cx = cam.x + cam.w / 2, ty = cam.y + (cam.on ? .9 : .5); // on the rim, so it never hides the play area; on touch screens at the top of the picture
  g2.fillStyle = '#2a1f2d'; g2.beginPath(); g2.roundRect(cx - 3.6, ty - .35, 7.2, .7, .2); g2.fill();
  g2.fillStyle = '#fbf1dc'; g2.font = '700 .42px Georgia, serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText(g.pests ? 'Clear the pests first' : 'Scare the snake with a diamond', cx, ty + .02);
}
// Scales a figure around its feet. Only the picture changes, the rules keep using whole cells.
const sized = (x, y, k, f) => { g2.save(); g2.translate(x + .5, y + .87); g2.scale(k, k); g2.translate(-x - .5, -y - .87); f(); g2.restore(); };
function draw() {
  const g = game, t = g.clock, w = WORLDS[g.level.world]; follow(g.players[0]); garden(g, w); piles(g); g2.clearRect(0, 0, W, H); g2.save(); if (shake > 0 && !calm.matches) g2.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
  g2.drawImage(layer, 0, 0, W, H); puddles(g, w);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g.grid[id(x, y)] === WATER) { const q = (t * .3 + noise(x, y, 5)) % 1; g2.globalAlpha = 1 - q; g2.strokeStyle = '#e2f8ff'; g2.lineWidth = .035; g2.beginPath(); g2.ellipse(x + .4, y + .42, .06 + q * .24, .04 + q * .18, 0, 0, TAU); g2.stroke(); g2.globalAlpha = 1; }
  for (const b of g.burrows) { disc(b.x + .5, b.y + .55, .46, '#a08558', .38); disc(b.x + .5, b.y + .57, .4, '#7a6038', .31); disc(b.x + .5, b.y + .58, .34, '#1d150b', .26); disc(b.x + .5, b.y + .2, .08, b.k === 'A' ? '#ffc35c' : '#7cc2b4'); }
  if (g.exit) wayHome(g, t);
  g2.drawImage(feed, 0, 0, W, H); g2.drawImage(beds, 0, 0, W, H); g.gifts.forEach(gift); g2.drawImage(heap, 0, 0, W, H);
  younglings(g, t);
  warnings(g); g.balls.forEach((b) => appear(b, t));
  bursts(g, t);
  if (g.exit && g.open) exitMark(g, t);
  if (g.lady) sized(g.lady.px, g.lady.py, .88, () => ladybird(g.lady, t)); g.foes.forEach((f) => sized(f.px, f.py, .88 * (1 + .28 * (f.big || 0)), () => foe(f, t))); g.players.forEach((p) => { if (g.result?.win) sucked(g, p, t); else if (p.alive) { if (p.roll > 0) rollBall(p, t); else sized(p.x, p.y, 1.3, () => hedgehog(p, t)); if (p.breath < 1) { const bx = p.x + .1, by = p.y + 1; g2.fillStyle = '#1d1509'; g2.fillRect(bx - .04, by - .04, .88, .17); g2.fillStyle = p.tired ? '#e8593a' : '#ffd042'; g2.fillRect(bx, by, .8 * p.breath, .09); } } }); if (g.boss) drawBoss(g.boss, t); spores(g, t);
  g.balls.forEach(conjure); warps.forEach((q) => { const k = q.t / WARP; g2.globalAlpha = 1 - k; if (!q.stars) whirl(q.x + .5, q.y + .55, .25 + k * .5, q.t * 1.5); twinkles(q.x + .5, q.y + .5, .2 + k * .8, q.t, 9, 1 - k); });
  if (g.snake) snake(g, t); g.flock.forEach((q) => flying(q, t)); if (g.bee) bee(g.bee, t); if (g.moth) moth(g.moth, t);
  if (g.lady && g.lady.spray) squirt(g.lady); pops.forEach((p) => eyePop(p, t)); butterflies(t); energy(g); notes.forEach(floating); if (g.exit) exitSign(g);
  for (const b of bits) { g2.globalAlpha = Math.max(0, b.t * 2); disc(b.x, b.y, .07, b.c); } g2.globalAlpha = 1; if (party) celebrate(g, t); pointer(g, t); g2.restore();
}

/* ---- Flow ---- */
const store = { get: (k) => { try { return +localStorage.getItem('prasivka-' + k) || 0; } catch { return 0; } }, set: (k, v) => { try { localStorage.setItem('prasivka-' + k, v); } catch { /* storage may be blocked */ } } };
// What grew in finished rooms, kept per difficulty: { room: { seed of its layout, flowers: [[cell, how many], ...] } }.
const plots = { all() { try { return JSON.parse(localStorage.getItem('prasivka-' + slot('plots'))) || {}; } catch { return {}; } }, keep(l, g) { const a = this.all(), left = [...g.seeds, ...g.flowers]; if (left.length) a[l] = { seed: g.born, flowers: left }; else delete a[l]; try { localStorage.setItem('prasivka-' + slot('plots'), JSON.stringify(a)); } catch { /* storage may be blocked */ } },
  near(l) { const a = this.all(); return Object.keys(a).map(Number).filter((i) => i < l && a[i].flowers.length).sort((x, y) => y - x).slice(0, 3).map((i) => [i, a[i].flowers.reduce((n, f) => n + f[1], 0)]); } };
const room = () => run.visit ?? run.level;
function newRoom() { const l = room(), p = run.visit === undefined ? null : plots.all()[l]; const g = new Game(LEVELS[l], { kits: [run.kit], mode: MODES[mode], ...(p ? { seed: p.seed, plot: p.flowers } : {}) }), taken = run.hearts?.includes(l); if (taken) for (const [i, k] of g.hidden) if (k === 'life') g.hidden.set(i, 'ball'); return g; }
const slot = (k) => (mode === 'normal' ? k : k + '-' + mode), topLevel = () => Math.min(store.get(slot('level')), LEVELS.length - 1);
let mode = Object.keys(MODES)[store.get('mode') - 1] || 'normal';
const put = (s, v) => { const e = $(s); if (e.textContent !== v) e.textContent = v; };
function hud() {
  const g = game, p = g.players[0], s = Math.ceil(g.time); document.body.classList.toggle('duel', !!duel); if (!duel) return mini(g, p);
  put('#h-mid', String(s)); $('#h-mid').classList.toggle('late', s <= 20); put('#h-left', `Red: ${duel.wins[0]}`); put('#h-right', `Blue: ${duel.wins[1]}`);
}
// What the bar leaves out; shown while the game is paused.
function status() {
  const g = game, p = g.players[0], more = [p.speed && `speed +${p.speed}`, p.remote && 'trigger', p.roll > 0 && 'rolling', p.bonus?.range && 'reach'].filter(Boolean);
  return `<dl class="stats"><dt>Energy</dt><dd>${p.energy}, a diamond takes ${PRICE}</dd><dt>Diamonds</dt><dd>up to ${p.balls} at a time, reach ${p.range}</dd>${more.length ? `<dt>Bonuses</dt><dd>${more.join(', ')}</dd>` : ''}<dt>Extra life</dt><dd>${FEAST - eatenSoFar() % FEAST} seeds to go</dd></dl><br>`;
}
function show(html) { paused = true; held = []; padReset(); $('#box').innerHTML = html; $('#overlay').hidden = false; $('#box button')?.focus({ preventScroll: true }); $('#overlay').scrollTop = 0; }
const btn = (a, t) => `<button type="button" data-a="${a}">${t}</button>`;
const soundButtons = () => btn('sound', `Sound: ${soundOn ? 'on' : 'off'}`) + btn('music', `Music: ${musicOn ? 'on' : 'off'}`);
const flip = (a) => { if (a === 'sound') soundOn = !soundOn; else musicOn = !musicOn; $(`#box [data-a=${a}]`).textContent = a === 'sound' ? `Sound: ${soundOn ? 'on' : 'off'}` : `Music: ${musicOn ? 'on' : 'off'}`; };
function menu() {
  duel = null; trial = false; clearTimeout(leaving); const l = topLevel();
  show(`<h1>The Prickly Gardener</h1><p class="by">Made by a human and AI</p><p>A hungry hedgehog looks after the garden. Fill its belly with seeds and save the garden from slugs and other pests before they eat it all. Burst diamonds to clear the mushrooms and find the hidden burrow.${store.get(slot('coins')) ? ` Most energy so far (${MODES[mode].name.toLowerCase()}): ${store.get(slot('coins'))}.` : ''}</p><div class="menu">${l ? btn('continue', `Continue: ${l + 1}. ${LEVELS[l].name} (${MODES[mode].name.toLowerCase()})`) : ''}${btn('new', 'New game')}${isTouch() ? '' : btn('duel', 'Two-player duel')}${btn('help', 'How to play')}${btn('share', 'Share the game')}${soundButtons()}${store.get('tester') ? btn('rooms', 'Test a room') : ''}${isTouch() ? btn('exit', 'Exit game') : ''}</div>${isTouch() && !canFill() && !installed() ? '<p class="tip">For full screen, tap Share and then Add to Home Screen.</p>' : ''}`);
}
// Sharing: the phone's own share sheet, elsewhere the link is copied. Only the number of shares is counted, on a free counter under a random name, and only testers see it.
// The request says nothing about the player or the game. Copies of the game elsewhere do not count.
const HOME = 'https://dzilinec.github.io/prickly-gardener/', TALLY = 'https://abacus.jasoncameron.dev', KEY = 'f162ebeb2e26cd49/0afae7006933';
const tally = () => { if (location.href.startsWith(HOME)) fetch(`${TALLY}/hit/${KEY}`, { mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', keepalive: true }).catch(() => {}); };
async function share() {
  const b = $('#box [data-a=share]'), say = (t) => { if (b) b.textContent = t; };
  if (isTouch() && navigator.share) { try { await navigator.share({ title: 'The Prickly Gardener', text: 'Help a hungry hedgehog save its garden!', url: HOME }); } catch (e) { if (e.name === 'AbortError') return; return copy(say); } tally(); return say('Thank you!'); }
  return copy(say);
}
async function copy(say) { try { await navigator.clipboard.writeText(HOME); } catch { return say(HOME.slice(8, -1)); } tally(); say('Link copied. Thank you!'); }
async function shares() {
  let n = 'not available now'; try { const r = await fetch(`${TALLY}/get/${KEY}`, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' }); if (r.status === 404) n = 0; else if (r.ok) n = (await r.json()).value; } catch { /* offline or blocked */ }
  const e = $('#shares'); if (e) e.textContent = `Shared so far: ${n}`;
}
// Leaves the game. A page may not always close itself, so it says good night first, then tries to close and else goes back to where the player came from.
let leaving = 0;
// For testing: open the page with ?test at the end of the address and the menu offers every room. Nothing played this way is saved. ?test=off hides it again.
let trial = false; const TEST = new URLSearchParams(location.search).get('test'); if (TEST !== null) store.set('tester', TEST === 'off' ? 0 : 1);
function rooms() { show(`<h2>Test a room</h2><p>Nothing is saved here. Your real game stays as it is.</p><p id="shares">Shared so far: ...</p><div class="menu">${btn('level', `Difficulty: ${MODES[mode].name}`)}${LEVELS.map((l, i) => btn('room' + i, `${i + 1}. ${l.name}`)).join('')}${btn('menu', 'Back')}</div>`); shares(); }
function leave() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  show(`<h2>Good night!</h2><p>The hedgehog is asleep in its burrow. The rooms you finished are saved.</p><p>If the game does not close by itself, you can close it now.</p><div class="menu">${btn('menu', 'Wake it up')}</div>`);
  clearTimeout(leaving); leaving = setTimeout(() => { window.close(); leaving = setTimeout(() => { if (!installed() && history.length > 1) history.back(); }, 300); }, 1800);
}
function choose() { show(`<h2>Choose difficulty</h2><div class="menu">${Object.entries(MODES).map(([k, m]) => btn(k, `${m.name}<small>${m.about}</small>`)).join('')}${btn('menu', 'Back')}</div>`); $(`[data-a=${mode}]`).focus(); }
function play(m) { mode = m; store.set('mode', Object.keys(MODES).indexOf(m) + 1); begin(0); }
const KEYS = `<dt>Arrows</dt><dd>Move. Tap the same arrow twice and hold it to sprint until the hedgehog runs out of breath.</dd><dt>Space</dt><dd>Plant a diamond</dd><dt>X</dt><dd>Set off a diamond, if you have the trigger</dd><dt>P / Esc</dt><dd>Pause</dd><dt>M</dt><dd>All sound on or off</dd><dt>N</dt><dd>Music on or off</dd><dt>Duel</dt><dd>Red: WASD, Space, E. Blue: arrows, Enter, right Shift.</dd>`, FINGERS = `<dt>Left thumb</dt><dd>Press the upper, lower, left or right part of the ring to walk that way. Push out of the ring to sprint until the hedgehog runs out of breath.</dd><dt>Diamond</dt><dd>Plant a diamond</dd><dt>Flame</dt><dd>Set off a diamond, once you have the trigger</dd>`;
function help() { show(`<h2>How to play</h2><dl>${isTouch() ? FINGERS : KEYS}</dl><dl><dt>Energy</dt><dd>A seed gives 1, a flower 2, a pest you beat ${PREY}, a boss hit ${PURSE}. Pests eaten by the ladybird bring nothing. Finishing a room early brings a few more. If you run out, the wand soon helps you.</dd><dt>Time</dt><dd>Near the end a snake crawls to the burrow and coils up on it. Drive it off with a diamond, or let it follow the big butterfly, which also brings ${GRACE} seconds. At zero you lose a life.</dd><dt>Wasps</dt><dd>They sting, but do not harm the garden, so you need not beat them. They come and go, and sometimes sit down for a while. A bee chases them away, and all of them flee from the big butterfly.</dd><dt>The Queen Wasp</dt><dd>She roams the meadow and now and then sits down to rest. Put a diamond beside her then. Some mushrooms in her meadow hide a roll bonus, and rolling into her hurts her too.</dd><dt>The Great Puffball</dt><dd>It swells up and puffs out spores that grow into little puffballs. Trample them while they sleep. Once their eyes are open, their dust takes ${PUFF.cost} energy, or a life if you have less. Diamonds clear them, and so does rolling. Roll into a big pest to hurt it.</dd><dt>Diamonds</dt><dd>Making one takes ${PRICE} energy.</dd><dt>Bonuses</dt><dd>More diamonds at a time, longer reach, speed, all of them for ${BONUS_TIME} seconds, trigger for ${REMOTE} seconds, rolling, extra life</dd><dt>Seeds</dt><dd>Eat two thirds of them for ${PURSE} energy. Every 300 seeds, counted across all levels, earn an extra life. Slugs, snails and beetles eat them too.</dd><dt>Finds</dt><dd>A burst mushroom may hide seeds or flowers. A puddle is a drink: step in and your breath is full again. A roll bonus makes the hedgehog roll in the arrow direction for a few seconds, and it beats any pest it touches.</dd><dt>Flowers</dt><dd>Seeds left in a finished room grow into flowers. Before the next room you can go back and pick them. A flower counts as two seeds, and the whole bunch earns ${PURSE} energy.</dd><dt>Ladybird</dt><dd>Your red helper. She eats the pests she meets and squirts spiders. She never hurts you, but a blast kills her.</dd></dl><br><div class="menu">${btn('menu', 'Back')}</div>`); }
function begin(l) { duel = null; run = { level: l, lives: MODES[mode].lives, score: 0, fed: 0, feasts: 0, kit: fresh(MODES[mode]) }; intro(); }
function intro() {
  const l = LEVELS[room()]; load(newRoom()); const title = `<h2>${room() + 1}. ${l.name}</h2>`;
  if (game.visit) return show(`${title}<p>The seeds you left here have grown into ${game.bloom} flowers. Each one counts as two seeds towards an extra life, and the whole bunch earns ${PURSE} energy. There are fewer pests now.</p><div class="menu">${btn('go', 'Pick flowers')}${btn('onward', `Back to ${run.level + 1}. ${LEVELS[run.level].name}`)}</div>`);
  const beds2 = trial ? [] : plots.near(run.level); show(`${title}<p>${run.level ? `You have ${game.players[0].energy} energy. ` : ''}${WORLD_NAMES[l.world]}, ${l.gem} diamonds, ${MODES[mode].name.toLowerCase()} difficulty. ${l.boss ? 'Beat the big pest to open the burrow.' : 'Chase off every pest and find the burrow under the mushrooms.'}${beds2.length ? ' Seeds you left behind are in bloom, you can go back for the flowers.' : ''}</p><div class="menu">${btn('go', 'Start')}${beds2.map(([i, n]) => btn('visit' + i, `${n} flowers in ${i + 1}. ${LEVELS[i].name}`)).join('')}</div>`);
}
function load(g) { game = g; paint().icon.forEach((c, i) => document.documentElement.style.setProperty('--gem' + i, c)); bits = []; pops = []; smoke = []; notes = []; warps = []; motes = []; shake = 0; after = 0; held = []; hud(); resize(); warm(); }
function go() { $('#overlay').hidden = true; document.activeElement?.blur(); paused = false; }
function duelRound() { load(new Game(DUEL, { kits: [fresh(), fresh()], duel: true })); go(); }
// A lost life leaves the bar at once, and only once per try.
function pay() { if (duel || !game.result || game.result.win || game.paid) return; game.paid = true; run.lives--; const h = el('m-lives').parentElement; h.classList.remove('less'); void h.offsetWidth; h.classList.add('less'); }
// A heart from a bonus counts at once too, but each room gives it only once per game, so dying and coming back does not make more of them.
function gain() { if (duel || !game.extraLife) return; game.extraLife = false; run.lives++; (run.hearts ??= []).push(room()); game.emit('life', game.players[0].x, game.players[0].y); }
function finish() {
  if (party) return;
  const r = game.result;
  if (duel) { if (r.winner >= 0) duel.wins[r.winner]++; hud(); const n = ['Red', 'Blue'][r.winner], over = r.winner >= 0 && duel.wins[r.winner] === 3; return show(`<h2>${r.winner < 0 ? 'Draw' : `${n} wins the ${over ? 'duel!' : 'round'}`}</h2><p>Score ${duel.wins[0]} : ${duel.wins[1]}. First to three wins.</p><div class="menu">${btn(over ? 'duel' : 'round', over ? 'New duel' : 'Next round')}${btn('menu', 'Main menu')}</div>`); }
  run.fed = eatenSoFar(); game.banked = true; run.score += game.score; const purse = /* kept under its first name, coins */ game.players[0].energy; if (!trial && purse > store.get(slot('coins'))) store.set(slot('coins'), purse);
  if (game.visit) plots.keep(run.visit, game); // picked flowers stay picked, even after a lost try
  if (r.win) {
    const p = game.players[0]; run.kit = { balls: game.base(p, 'balls'), range: game.base(p, 'range'), speed: game.base(p, 'speed'), remote: false, energy: p.energy }; if (game.visit) { delete run.visit; return intro(); } if (!trial) plots.keep(run.level, game); run.level++;
    if (run.level === LEVELS.length) { if (!trial) store.set(slot('level'), 0); return startParty(purse); }
    if (!trial) store.set(slot('level'), Math.max(store.get(slot('level')), run.level)); return intro();
  }
  pay(); run.kit = { ...run.kit, remote: false }; game.score = 0; hud();
  if (run.lives > 0) return show(`<h2>${game.timeup ? 'Time is up!' : 'Ouch!'}</h2><p>Lives left: ${run.lives}.</p><div class="menu">${btn('retry', 'Try again')}${btn('menu', 'Main menu')}</div>`);
  show(`<h2>Game over</h2><p>${game.timeup ? 'Time is up. ' : ''}You had ${purse} energy.</p><div class="menu">${btn('again', 'Replay this level')}${btn('menu', 'Main menu')}</div>`);
}
function pause() { if (paused || game.result) return; show(`<h2>Paused</h2>${duel ? '' : status()}<div class="menu">${btn('go', 'Resume')}${btn('menu', 'Main menu')}${soundButtons()}</div>`); }
const ACT = { menu, help, share, rooms, level: () => { const k = Object.keys(MODES); mode = k[(k.indexOf(mode) + 1) % k.length]; rooms(); }, ...Object.fromEntries(LEVELS.map((_, i) => ['room' + i, () => { trial = true; begin(i); }])), exit: leave, sound: () => flip('sound'), music: () => flip('music'), go, new: choose, easy: () => play('easy'), normal: () => play('normal'), hard: () => play('hard'), continue: () => begin(topLevel()), again: () => begin(run.level), retry: () => { if (run.visit !== undefined && !plots.all()[run.visit]) { delete run.visit; return intro(); } load(newRoom()); go(); }, onward: () => { delete run.visit; intro(); }, ...Object.fromEntries(LEVELS.map((_, i) => ['visit' + i, () => { run.visit = i; intro(); }])), duel: () => { duel = { wins: [0, 0] }; duelRound(); }, round: duelRound };
$('#box').addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') e.target.closest('button')?.focus({ preventScroll: true }); }); // only one button is ever lit
$('#box').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const A = window.AudioContext || window.webkitAudioContext; if (!ac && A) ac = new A({ latencyHint: 'balanced' }); if (ac && ac.state === 'suspended') ac.resume(); if (b.dataset.a !== 'exit' && b.dataset.a !== 'share') wide(); ACT[b.dataset.a](); });

/* ---- Keyboard ---- */
const ARROWS = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }, WASD = { KeyD: [1, 0], KeyA: [-1, 0], KeyS: [0, 1], KeyW: [0, -1] };
addEventListener('keydown', (e) => {
  const k = e.code; if (ac && ac.state !== 'running') ac.resume(); if (e.ctrlKey && k !== 'ControlRight' || e.altKey || e.metaKey) return;
  if (k === 'KeyM' && !e.repeat) { soundOn = !soundOn; return; }
  if (k === 'KeyN' && !e.repeat) { musicOn = !musicOn; return; }
  if (paused) { const l = [...document.querySelectorAll('#box button')], i = l.indexOf(document.activeElement); if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); l[(i + (k === 'ArrowDown' ? 1 : l.length - 1)) % l.length]?.focus(); } else if ((k === 'Escape' || k === 'KeyP') && !e.repeat && l[0]?.dataset.a === 'go') go(); else if ((k === 'Enter' || k === 'Space') && e.repeat) e.preventDefault(); return; }
  if (k === 'Escape' || k === 'KeyP') pause();
  else if (ARROWS[k] || (duel && WASD[k])) { if (!held.includes(k)) { held.push(k); const now = performance.now(); if (tap.k === k && now - tap.t < 300) dash[runner(k)] = true; tap = { k, t: now }; } }
  else if (e.repeat) { if (k !== 'Space' && k !== 'Enter') return; }
  else if (k === 'Space') game.plant(0); else if (k === (duel ? 'KeyE' : 'KeyX')) game.trigger(0); else if (duel && k === 'Enter') game.plant(1); else if (duel && k === 'ShiftRight') game.trigger(1); else return;
  e.preventDefault();
});
addEventListener('keyup', (e) => { held = held.filter((k) => k !== e.code); for (const i of [0, 1]) if (!held.some((k) => runner(k) === i)) dash[i] = false; });
addEventListener('blur', () => { if (game) pause(); });
// Two quick taps on the same arrow, holding the second one, make the hedgehog sprint until it lets go or runs out of breath.
let tap = { k: '', t: -1e4 }, dash = [false, false]; const runner = (k) => (duel && ARROWS[k] ? 1 : 0);
const last = (map) => { for (let i = held.length - 1; i >= 0; i--) if (map[held[i]]) return map[held[i]]; return null; };

/* ---- Loop ---- */
let prev = 0, acc = 0;
function tick(dt) { if (!held.length) dash = [false, false]; game.step(dt, duel ? [last(WASD), last(ARROWS)] : [padWay(game) || last(ARROWS)], [dash[0] || (pad.run && !pad.spent), dash[1]]); gain(); pay(); if (game.players[0].tired && pad.run) pad.spent = true; if (!duel) while (eatenSoFar() >= (run.feasts + 1) * FEAST) { run.feasts++; run.lives++; game.emit('life', game.players[0].x, game.players[0].y); }
  for (const q of warps) q.t += dt; warps = warps.filter((q) => q.t < WARP); for (const m of motes) m.t += dt; motes = motes.filter((m) => m.t < FLY); for (const n of notes) n.t += dt; notes = notes.filter((n) => n.t < 1.8); for (const p of game.players) { if (p.tired) dash[p.i] = false; if (p.dashing && p.moving && bits.length < 240 && Math.random() < dt * 30) bits.push({ x: p.x + .5 - p.dir[0] * .4, y: p.y + .85 - Math.max(0, p.dir[1]) * .4, vx: -p.dir[0] * 1.5 + (Math.random() - .5), vy: -.4 - Math.random() * .6, t: .4, c: '#a58a5e' }); } for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.t -= dt; } bits = bits.filter((b) => b.t > 0); for (const c of game.clouds) if (c.t < CLOUD * .55 && smoke.length < 90 && Math.random() < dt * 5) smoke.push({ x: c.x + .3 + Math.random() * .4, y: c.y + .4, t: 0, life: .6 + Math.random() * .5 }); for (const s of smoke) s.t += dt; smoke = smoke.filter((s) => s.t < s.life); for (const f of game.foes) if (f.kind === 'beetle') { f.grow = (f.grow || 0) + (((f.rush ? 1 : 0) - (f.big || 0)) * 260 - (f.grow || 0) * 17) * dt; f.big = Math.max(0, (f.big || 0) + f.grow * dt); } for (const p of pops) p.t += dt; pops = pops.filter((p) => p.t < POP); shake = Math.max(0, shake - dt * .5); }
function effects() {
  let booms = 0, cries = 0; for (const e of game.events) {
    if (e.type === 'full' || e.type === 'life') notes.push({ x: e.x, y: e.y - notes.length * .7, text: e.type === 'full' ? 'Full!' : '+1 life!', t: 0 });
    if (e.type === 'earn' && !game.result) { for (let i = 0, n = Math.min(9, 2 + Math.ceil(e.kind / 2)); i < n && motes.length < 60; i++) { const a = i * 2.4 + Math.random(), d = .3 + Math.random() * .35; motes.push({ x: e.x + .5 + Math.cos(a) * d, y: e.y + .5 + Math.sin(a) * d, t: -i * .045, c: i % 3 }); } }
    if (e.type === 'snake') notes.push({ x: e.x, y: e.y, text: 'A snake!', t: 0 });
    if (e.type === 'grace') notes.push({ x: e.x, y: e.y, text: `+${GRACE} seconds!`, t: 0 });
    if (e.type === 'sneeze') notes.push({ x: e.x, y: e.y, text: 'Achoo!', t: 0 });
    if (['puff', 'pop', 'sneeze', 'hop'].includes(e.type)) { const big = e.type === 'puff'; for (let i = 0; i < (big ? 14 : 5) && smoke.length < 90; i++) smoke.push({ x: e.x + .5 + (Math.random() - .5) * (big ? 1.6 : .5), y: e.y + (big ? -.5 : .4) + (Math.random() - .5) * .5, t: 0, life: .6 + Math.random() * .6 }); }
    if (e.type === 'drink') notes.push({ x: e.x, y: e.y, text: 'Refreshed!', t: 0 });
    if (e.type === 'find') warps.push({ x: e.x, y: e.y, t: 0, stars: true });
    if (e.type === 'empty' && !notes.some((n) => n.empty)) notes.push({ x: e.x, y: e.y, text: 'Not enough energy!', empty: true, t: 0 });
    if (e.type === 'plant') { const p = game.players.reduce((a, q) => (Math.hypot(q.x - e.x, q.y - e.y) < Math.hypot(a.x - e.x, a.y - e.y) ? q : a)); p.cast = game.clock; }
    if (e.type === 'hole') { warps.push({ x: e.x, y: e.y, t: 0 }); const h = game.burrowAt(e.x, e.y), o = h && game.burrows.find((q) => q.k === h.k && q !== h); if (o) warps.push({ x: o.x, y: o.y, t: 0 }); }
    if (ac && soundOn && ['seed', 'plant', 'win', 'bloom'].includes(e.type)) { // a lick or a swallow, not for every heap when it runs over many
      if (!band) band = makePlayer(ac, ac.destination); const quiet = e.type === 'seed' && ac.currentTime < yumAt; if (e.type === 'seed' && !quiet) yumAt = ac.currentTime + .7;
      if (!quiet) band.cry(e.type === 'win' ? 'portal' : e.type === 'plant' || e.type === 'bloom' ? 'magic' : Math.random() < .5 ? 'lick' : 'gulp', ac.currentTime, e.type === 'win' ? .5 : e.type === 'plant' ? .16 : .15);
    }
    if (e.type === 'seed') game.players[0].ate = game.clock; if (ac && soundOn && (['full', 'life', 'spot', 'drink', 'shoo', 'moth', 'snake', 'hiss', 'scare'].includes(e.type) || (e.type === 'nibble' && ac.currentTime > rustleAt))) { if (e.type === 'nibble') rustleAt = ac.currentTime + 1.5; if (!band) band = makePlayer(ac, ac.destination); band.cry(['snake', 'scare'].includes(e.type) ? 'hiss' : e.type, ac.currentTime + ({ full: .15, life: .5 }[e.type] || 0), { full: .6, life: .65, drink: .4, shoo: .3, moth: .35, snake: .22, hiss: .3, scare: .3, nibble: .07, spot: .6 }[e.type]); }
    if (['foe', 'munch', 'melt', 'lady'].includes(e.type)) pops.push({ x: e.x, y: e.y, kind: e.type === 'foe' || e.type === 'melt' ? e.kind : '', size: 1, t: 0 }); else if (e.type === 'boss' && e.kind === 'beaten') for (let i = 0; i < 20; i++) smoke.push({ x: e.x + .5 + (Math.random() - .5) * 1.7, y: e.y + .5 + (Math.random() - .5) * 1.5, t: 0, life: .7 + Math.random() * .7 }); // a big pest simply vanishes in a soft cloud
    if (e.type === 'burst') {
      shake = .1; if (ac && soundOn && booms < 4) { if (!band) band = makePlayer(ac, ac.destination); band.boom(ac.currentTime + booms * .07, booms ? .6 : 1); booms++; }
      for (let i = 0; i < 14 && bits.length < 260; i++) { const a = i / 14 * TAU, v = 3 + Math.random() * 4; bits.push({ x: e.x + .5, y: e.y + .5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: .5, c: ['#ffffff', ...paint().icon][i % 4] }); }
    }
    if (ac && soundOn) { if (FX[e.type]) tone(...FX[e.type]); const cry = ['dead', 'munch', 'squirt', 'melt', 'lady'].includes(e.type) ? e.type : e.type === 'foe' || e.type === 'boss' ? e.kind : ''; if (cry) { if (!band) band = makePlayer(ac, ac.destination); band.cry(cry, ac.currentTime + (cry === 'dead' ? .05 : .14 + cries++ * .12)); if ((e.type === 'foe' || cry === 'beaten') && ac.currentTime > laughAt) { band.cry('laugh' + Math.floor(Math.random() * 3), ac.currentTime + (cry === 'beaten' ? 1.7 : .62)); laughAt = ac.currentTime + 1.2; } } } // the hedgehog giggles once, however many pests a blast caught
    // just after the blast, so both can be heard
    const c = { bloom: PETALS, leaf: WORLDS[game.level.world].leaf, foe: '#a968c9', munch: '#ffe08a', puff: ['#cdb483', '#8d6f45', '#efe0bd'], pop: ['#cdb483', '#efe0bd'], sneeze: ['#8d6f45', '#cdb483'], melt: '#ffd21f', full: ['#ffcb2e', '#f4ead2', '#fff'], life: ['#ff4d6a', '#ffb3c0', '#fff'], lady: ['#e8261c', '#1b1516'], dead: '#4a2f3a', crack: '#d69a62', boss: '#d8344a' }[e.type]; if (c && bits.length < 260) for (let i = 0; i < 10; i++) bits.push({ x: e.x + .5, y: e.y + .5, vx: (Math.random() - .5) * 4, vy: (Math.random() - .5) * 4, t: .5, c: Array.isArray(c) ? c[i % c.length] : c }); } game.events.length = 0; }
function frame(t) { const dt = Math.min(.1, (t - prev) / 1000 || 0); prev = t; if (!paused) { if (party) { party.t += dt; if (party.t > PARTY_LEN) endParty(); } else if (game.result) { if ((after += dt) > (game.result.win ? 1.9 : 1)) finish(); } else { acc += dt; while (acc >= 1 / 60) { tick(1 / 60); acc -= 1 / 60; } } if (!paused) { effects(); draw(); hud(); } } music(); requestAnimationFrame(frame); }
run = { level: 0, lives: 3, score: 0, fed: 0, feasts: 0, kit: fresh() }; load(new Game(LEVELS[0], { seed: 4 })); menu(); requestAnimationFrame(frame);
