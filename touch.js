'use strict';
/* Touch play for phones and tablets: a floating stick, two buttons and a compact status bar.
   Loaded before view.js; everything from the game is only used once somebody touches the screen. */
// Safari before version 16 has no rounded rectangles.
if (!CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) { this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); };
const pad = { dir: null, alt: null, run: false, id: null, x: 0, y: 0, spent: false };
const RING = 72, RUN = 88, DEAD = 12, NEAR = 150; // pixels: radius of the ring, beyond RUN the hedgehog sprints, inside the dead zone it stands, a touch this close to the ring uses it where it is
const el = (id) => document.getElementById(id), isTouch = () => document.body.classList.contains('touch');
const ICON = {
  heart: '<path fill="#ff5470" d="M12 21C5 15 2 11.500 2 8a5 5 0 0 1 10-1.500A5 5 0 0 1 22 8c0 3.500-3 7-10 13z"/>',
  star: '<path fill="#ffd042" stroke="#fff3b8" stroke-width="1.2" stroke-linejoin="round" d="M12 1.500l2.700 7.800 7.800 2.700-7.800 2.700-2.700 7.800-2.700-7.800-7.800-2.700 7.800-2.700z"/>',
  clock: '<circle cx="12" cy="12" r="9.500" fill="#fbf1dc"/><path d="M12 6v6l4 3" fill="none" stroke="#1d4027" stroke-width="2.400" stroke-linecap="round"/>',
  bug: '<path d="M4 8l4 2M3 14h5M5 20l4-3M20 8l-4 2M21 14h-5M19 20l-4-3" stroke="#fbf1dc" stroke-width="1.800"/><circle cx="12" cy="14" r="6" fill="#4482cc"/><circle cx="12" cy="7" r="3.600" fill="#8fc0f5"/>',
  gem: '<path style="fill:var(--gem0, #1f7fe8)" d="M6 4h12l4 6-10 11L2 10z"/><path style="fill:var(--gem1, #7cc6ff)" d="M6 4h12l-3 6H9z"/><path style="fill:var(--gem2, #4aa6ff)" d="M9 10h6l-3 11z"/>',
  flame: '<path fill="#ff7d14" d="M12 1c1 5 7 7 7 13a7 7 0 0 1-14 0c0-3 2-4 2.500-7C10 8 10 10 10.500 11 12 9 12.500 5 12 1z"/><path fill="#ffe27a" d="M12 12c1 2 3 3 3 5.500a3 3 0 0 1-6 0C9 15.500 11 15 12 12z"/>',
  pause: '<path fill="#fbf1dc" d="M6 4h4v16H6zM14 4h4v16h-4z"/>',
};
const icon = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
el('mini').innerHTML = [['lives', 'heart', 'Lives'], ['room', '', 'Room'], ['energy', 'star', 'Energy'], ['gems', 'gem', 'Diamonds you can make'], ['time', 'clock', 'Time'], ['pests', 'bug', 'Pests'], ['trig', 'flame', 'Trigger']].map(([k, i, t]) => `<span aria-label="${t}" >${i ? icon(i) : '<small>Room</small>'}<b id="m-${k}"></b>${k === 'energy' ? '<i id="m-delta"></i>' : ''}</span>`).join('') + `<button type="button" id="b-pause" aria-label="Pause">${icon('pause')}</button>`;
el('b-plant').innerHTML = icon('gem'); el('b-fire').innerHTML = icon('flame');

function touchOn() { if (isTouch()) return; document.body.classList.add('touch'); if (typeof game !== 'undefined' && game) hud(); }
// The last change of energy, shown next to it for a moment; quick changes in the same direction add up.
const delta = { game: null, was: 0, sum: 0, t: -1e4 };
function change(g, now) {
  const d = now - delta.was, t = performance.now(), e = el('m-delta'); if (delta.game !== g) { Object.assign(delta, { game: g, was: now, sum: 0 }); e.className = ''; e.textContent = ''; return; } if (!d) return;
  delta.sum = t - delta.t < 900 && Math.sign(d) === Math.sign(delta.sum) ? delta.sum + d : d; delta.was = now; delta.t = t; e.textContent = (delta.sum > 0 ? '+' : '\u2212') + Math.abs(delta.sum); e.className = ''; void e.offsetWidth; e.className = delta.sum > 0 ? 'up' : 'down';
}
function mini(g, p) { // status bar with only what matters at a glance, called from hud(); the rest is in the pause menu
  const set = (k, v) => { const e = el('m-' + k); if (e.textContent !== String(v)) e.textContent = v; }, s = Math.ceil(g.time);
  set('lives', run.lives); const room = LEVELS.indexOf(g.level); set('room', room < 0 ? '' : room + 1); el('m-room').parentElement.hidden = room < 0; set('time', s); el('m-time').classList.toggle('late', s <= SIEGE);
  set('pests', g.pests); const box = el('m-gems').parentElement, poor = p.energy < PRICE, gems = Math.floor(p.energy / PRICE); change(g, p.energy); if (+el('m-gems').textContent < gems) { box.classList.remove('more'); void box.offsetWidth; box.classList.add('more'); } set('energy', p.energy); set('gems', gems); box.classList.toggle('none', poor); el('b-plant').classList.toggle('none', poor); el('m-trig').parentElement.hidden = !p.remote || isTouch(); set('trig', 'X'); el('b-fire').hidden = !p.remote;
}
function padReset() { pad.dir = pad.alt = null; pad.run = false; pad.id = null; pad.spent = false; el('stick').classList.remove('on', 'run'); el('stick').removeAttribute('style'); el('knob').style.transform = ''; }
// Which way the stick points. The old axis is kept until the other one clearly wins, so the hedgehog does not twitch on diagonals.
function padMove(x, y) {
  const dx = x - pad.x, dy = y - pad.y, far = Math.hypot(dx, dy), k = Math.min(1, RING / (far || 1)); el('knob').style.transform = `translate(${dx * k}px, ${dy * k}px)`;
  if (far < DEAD) { pad.dir = pad.alt = null; pad.run = false; } else { const keep = pad.dir ? (pad.dir[0] ? 1.35 : 1 / 1.35) : 1; pad.dir = Math.abs(dx) * keep > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]; pad.alt = Math.min(Math.abs(dx), Math.abs(dy)) > .35 * Math.max(Math.abs(dx), Math.abs(dy)) ? (pad.dir[0] ? [0, Math.sign(dy)] : [Math.sign(dx), 0]) : null; pad.run = far > RUN; }
  if (!pad.run) pad.spent = false; el('stick').classList.toggle('run', pad.run);
}
// A slanted push means two directions. Where the main one is blocked, the hedgehog takes the other instead of standing still.
function padWay(g) {
  if (!pad.dir || !pad.alt) return pad.dir; const p = g.players[0], x = Math.round(p.x), y = Math.round(p.y), can = ([a, b]) => (x - p.x) * a + (y - p.y) * b > .05 || g.passable(x + a, y + b, p);
  return can(pad.dir) || !can(pad.alt) ? pad.dir : pad.alt;
}
const grab = (e) => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the pointer may already be gone */ } };
el('pad').addEventListener('pointerdown', (e) => {
  if (pad.id !== null) return; e.preventDefault(); grab(e); pad.id = e.pointerId; const s = el('stick'), q = s.getBoundingClientRect(), mx = q.left + q.width / 2, my = q.top + q.height / 2;
  if (Math.hypot(e.clientX - mx, e.clientY - my) < NEAR) { pad.x = mx; pad.y = my; padMove(e.clientX, e.clientY); if (pad.run) { pad.run = false; pad.spent = true; } return; } // pressing any quarter of the ring walks that way at once; sprinting takes a push outwards
  pad.x = e.clientX; pad.y = e.clientY; s.classList.add('on'); s.style.left = pad.x + 'px'; s.style.top = pad.y + 'px'; s.style.bottom = 'auto';
});
el('pad').addEventListener('pointermove', (e) => { if (e.pointerId === pad.id) padMove(e.clientX, e.clientY); });
for (const t of ['pointerup', 'pointercancel']) el('pad').addEventListener(t, (e) => { if (e.pointerId === pad.id) padReset(); });
const tapped = (id, f) => el(id).addEventListener('pointerdown', (e) => { e.preventDefault(); if (!paused) f(); });
tapped('b-plant', () => game.plant(0)); tapped('b-fire', () => game.trigger(0)); el('b-pause').addEventListener('click', () => pause());
addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') touchOn(); }, true);
// Phones put sound to sleep after a call or a locked screen; the next touch wakes it.
for (const t of ['pointerup', 'touchend']) addEventListener(t, () => { if (ac && ac.state !== 'running') ac.resume(); }, true);
addEventListener('contextmenu', (e) => { if (isTouch()) e.preventDefault(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && game) pause(); });
if (matchMedia('(pointer: coarse)').matches) touchOn();
// Full screen in landscape where the browser allows it; harmless where it does not.
const canFill = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled), installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches && !document.fullscreenElement;
async function wide() { if (!isTouch() || !canFill() || installed() || document.fullscreenElement || document.webkitFullscreenElement) return; try { const r = document.documentElement; await (r.requestFullscreen ? r.requestFullscreen({ navigationUI: 'hide' }) : r.webkitRequestFullscreen()); await screen.orientation.lock('landscape'); } catch { /* not supported here */ } }
