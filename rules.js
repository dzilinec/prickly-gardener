'use strict';
/* Game rules, no DOM access. Positions are in cells; the outer ring of the grid is solid. */
const W = 21, H = 13, MX = (W - 1) / 2, MY = (H - 1) / 2, N = W * H, EMPTY = 0, STUMP = 1, LEAF = 2, WATER = 3;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const FOES = { slug: { v: .75, hp: 1, pts: 100 }, beetle: { v: 1.9, hp: 1, pts: 200 }, wasp: { v: 1.7, hp: 1, pts: 300, fly: true }, snail: { v: .6, hp: 2, pts: 400 }, spider: { v: 2, hp: 1, pts: 500 } };
const BOSSES = { mayor: { hp: 6, r: 1, pts: 3000 }, matron: { hp: 5, r: .9, pts: 4000 }, puffball: { hp: 6, r: .8, pts: 6000 } };
const FUSE = 2.5, CLOUD = .5, LIMIT = { ball: 8, range: 7, speed: 4 };
const DASH = 1.5, BREATH = 1.3, REST = 4; // sprint: speed factor, seconds it lasts, seconds to recover
const FINDS = { puddle: .12, seeds: .14, flowers: .08 }, PUDDLES = 5; // chance of what turns up under a burst mushroom; most puddles in a room
const ROLL = 4, ROLL_SPEED = 2.2, REMOTE = 20, BONUS_TIME = 20, RED_RUN = 3; // seconds of rolling and how much faster it is; seconds the trigger lasts, seconds the diamond, reach and speed bonuses last; energy per second for running while out of breath
const PRICE = 5, PREY = 10, PURSE = 15, SPARE = 4; // energy: a diamond costs, a pest the player beat brings, a boss hit or a diamond bonus brings; seconds until the wand helps out somebody who has too little
// A seed is one, a flower two.
const SIEGE = 20, DUSK = 38, COIL = 14, GRACE = 15, SNAKE = 2.6; // seconds left when the clock turns red, when the snake sets out and when it should lie on the way out; seconds that the big butterfly brings; length of the snake
const PUFF = { swell: 6, flight: 1.5, grow: 4, most: 7, cost: 10, roll: 9 }; // the great puffball: seconds it swells before it puffs, seconds a spore flies, seconds until a little one is ripe, most of them at once, energy their dust costs, seconds between roll bonuses
const SOFT = 1.2; // seconds during which a fresh diamond lets the one who made it pass, so nobody locks themselves in
const SEEDS = 30, SPRAY = .55; // seconds a squirt takes
const id = (x, y) => y * W + x, xy = (i) => [i % W, (i / W) | 0];
const fresh = (m = MODES.normal) => ({ energy: m.energy, balls: m.balls, range: m.range, speed: 0, remote: false });

class Game {
  constructor(level, { kits = [fresh()], seed = Math.random() * 2 ** 32, duel = false, mode = MODES.normal, plot = null } = {}) {
    this.level = level; this.mode = mode; this.seed = this.born = seed >>> 0; this.duel = duel; this.visit = !!plot; this.flowers = new Map(plot || []); this.picked = 0; this.puddles = 0; this.findSeed = this.born ^ 0x3c6ef372; this.flock = []; this.bee = null; this.beeIn = 12; this.moth = null; this.mothIn = 40; this.bloom = this.blooming; this.time = Math.round(level.time * (duel ? 1 : mode.time)); this.clock = 0; this.score = 0; this.events = [];
    this.wits = duel ? 0 : Math.max(0, LEVELS.indexOf(level)) / (LEVELS.length - 1) * mode.wits; // none in the first room, most in the last
    this.grid = new Uint8Array(N).fill(STUMP); this.hidden = new Map(); this.gifts = []; this.balls = []; this.clouds = []; this.foes = []; this.puffs = []; this.spores = []; this.boss = null; this.burrows = []; this.exit = null; this.result = null; this.snake = null; this.saved = false; this.timeup = false;
    level.map.forEach((row, r) => { for (let c = 0; c < W - 2; c++) { const ch = row[c <= MX - 1 ? c : W - 3 - c], i = id(c + 1, r + 1); this.grid[i] = ch === '#' ? STUMP : ch === '~' ? WATER : EMPTY; if (ch === 'A' || ch === 'B') this.burrows.push({ x: c + 1, y: r + 1, k: ch }); } });
    const starts = duel ? [[1, 1], [W - 2, H - 2]] : [[MX, H - 2]];
    this.players = kits.map((k, i) => ({ ...k, energy: duel ? Infinity : Math.max(k.energy || 0, mode.energy), spare: 0, fresh: 0, i, x: starts[i][0], y: starts[i][1], dir: [0, i || !duel ? -1 : 1], alive: true, safe: 1.5, moving: false, inHole: false, breath: 1, tired: false, dashing: false }));
    const near = (x, y, d) => starts.some(([a, b]) => Math.abs(a - x) + Math.abs(b - y) <= d);
    const open = []; for (let i = 0; i < N; i++) { const [x, y] = xy(i); if (this.grid[i] === EMPTY && !near(x, y, 2) && !this.burrowAt(x, y)) open.push(i); }
    this.shuffle(open); const leaves = open.slice(0, Math.min(level.leaves, open.length - 8)), rest = open.slice(leaves.length);
    for (const i of leaves) this.grid[i] = LEAF;
    if (!duel && !level.boss) this.hidden.set(leaves.find((i) => !near(...xy(i), 6) && !this.splits(i)) ?? leaves.find((i) => !this.splits(i)) ?? leaves[0], 'exit');
    for (const g of level.gifts) this.hidden.set(leaves.find((i) => !this.hidden.has(i)), g);
    if (!duel) for (const kind of Object.keys(level.foes)) for (let k = 0; k < Math.max(1, Math.round(level.foes[kind] * mode.foes * (plot ? .5 : 1))); k++) { const j = rest.findIndex((i) => !near(...xy(i), 5)); this.spawn(kind, ...xy(rest.splice(Math.max(0, j), 1)[0])); }
    this.lady = null; this.eaten = 0; this.ladySeed = this.seed ^ 0x5bd1e995; // the ladybird has her own dice, so she does not change how a level is laid out
    if (!duel) { const spot = rest.find((i) => { const [x, y] = xy(i); return !near(x, y, 3) && DIRS.some((d) => this.passable(x + d[0], y + d[1])); }) ?? rest[0]; if (spot !== undefined) { const [x, y] = xy(spot); this.lady = { kind: 'lady', v: 1.3, x, y, tx: x, ty: y, p: 1, px: x, py: y, dir: DIRS[0], hurt: 0, full: 8, chew: 0, spray: null }; } }
    this.seeds = new Map(); this.fed = 0; // cell -> number of seeds; little heaps of seeds on open soil, laid out with the ladybird's dice so the rest of the level stays the same
    if (!duel) { const dice = this.seed; this.seed = this.ladySeed ^ 0x2f6e2b1; const spots = open.filter((i) => this.grid[i] === EMPTY && i !== id(MX, MY)); this.shuffle(spots); for (const i of spots.slice(0, SEEDS)) this.seeds.set(i, 4 + Math.floor(this.rnd() * 3)); this.seed = dice; } this.goal = Math.ceil(this.left * 2 / 3); // seeds that fill the hedgehog's belly
    if (level.boss) this.boss = { kind: level.boss, ...BOSSES[level.boss], hp: BOSSES[level.boss].hp + mode.boss, max: BOSSES[level.boss].hp + mode.boss, x: MX, y: 2, tx: MX, ty: 2, hurt: 0, t: 2 };
    // A return to a finished room: the same layout with fewer pests, no boss, no bonuses and no seeds, only the flowers that grew from the seeds left behind.
    if (plot) { this.seeds.clear(); this.goal = 0; for (const [i, k] of this.hidden) if (k !== 'exit') this.hidden.delete(i); if (level.boss) { this.boss = null; this.exit = { x: MX, y: MY }; this.grid[id(MX, MY)] = EMPTY; } }
  }
  get blooming() { let n = 0; for (const v of this.flowers.values()) n += v; return n; }
  rnd() { let a = this.seed = (this.seed + 0x6D2B79F5) | 0; a = Math.imul(a ^ (a >>> 15), 1 | a); a = (a + Math.imul(a ^ (a >>> 7), 61 | a)) ^ a; return ((a ^ (a >>> 14)) >>> 0) / 4294967296; }
  pick(a) { return a[Math.floor(this.rnd() * a.length)]; }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } }
  emit(type, x, y, kind) { if (this.events.length < 200) this.events.push({ type, x, y, kind }); }
  burrowAt(x, y) { return this.burrows.find((b) => b.x === x && b.y === y); }
  ballAt(x, y) { return this.balls.find((b) => b.x === x && b.y === y); }
  passable(x, y, o = {}) { const t = this.grid[id(x, y)]; return (t === EMPTY || (t === WATER && (o.fly || !o.kind)) || (t === LEAF && o.fly)) && !this.blocks(x, y, o) && !this.gate(x, y, o); }
  blocks(x, y, o) { const b = this.ballAt(x, y); return !!b && !(b.soft > 0 && !o.kind && o.i === b.k); }
  // The way out is an obstacle for everybody; only a player may step in, and only once it is open. Creatures have a kind, players do not.
  gate(x, y, o = {}) { return !!this.exit && this.exit.x === x && this.exit.y === y && (!this.open || !!o.kind); }
  // Would a solid cell here cut the map in two?
  splits(i) { const free = (n) => n !== i && this.grid[n] !== STUMP && this.grid[n] !== WATER, all = []; for (let n = 0; n < N; n++) if (free(n)) all.push(n); const seen = new Set([all[0]]); for (const n of seen) for (const s of [1, -1, W, -W]) if (free(n + s)) seen.add(n + s); return seen.size < all.length; }
  // Extra wasps are sent by the queen; they bring less energy.
  spawn(kind, x, y, extra = false) { this.foes.push({ kind, extra, ...FOES[kind], v: FOES[kind].v * this.mode.speed, x, y, tx: x, ty: y, p: 1, px: x, py: y, dir: this.pick(DIRS), hurt: 0, rush: false }); }

  move(p, dir, dt) {
    p.moving = false; if (!dir) return;
    p.dir = dir; let step = (3.6 + p.speed * .45) * (p.dashing ? DASH : 1) * (p.roll > 0 ? ROLL_SPEED : 1) * dt; const h = !!dir[0], a = h ? 'x' : 'y', b = h ? 'y' : 'x', s = dir[0] || dir[1], ca = Math.round(p[a]), cb = Math.round(p[b]);
    const free = (m, n) => (h ? this.passable(m, n, p) : this.passable(n, m, p)), ahead = free(ca + s, cb), off = p[b] - cb, was = p.x * 100 + p.y;
    if (ahead || (ca - p[a]) * s > 1e-6) { const m = Math.min(step, Math.abs(off)); p[b] -= Math.sign(off) * m; step -= m; p[a] += s * step; if (!ahead && (p[a] - ca) * s > 0) p[a] = ca; }
    else if (Math.abs(off) > .12) { const o = Math.sign(off); if (free(ca + s, cb + o) && free(ca, cb + o)) p[b] += o * Math.min(step, 1 - Math.abs(off)); }
    p.moving = was !== p.x * 100 + p.y;
  }
  // Energy is both the score and what diamonds are made of.
  earn(p, n, x = p.x, y = p.y) { if (this.duel) return; p.energy = Math.min(9999, p.energy + n); this.emit('earn', x, y, n); }
  eat(p, n) { this.fed += n; this.earn(p, n); }
  plant(k = 0) {
    const p = this.players[k], x = Math.round(p.x), y = Math.round(p.y);
    if (!p.alive || this.ballAt(x, y) || this.grid[id(x, y)] !== EMPTY || this.burrowAt(x, y) || this.balls.filter((b) => b.k === k).length >= p.balls) return false;
    if (p.energy < PRICE) { this.emit('empty', x, y); return false; } p.energy -= PRICE;
    this.balls.push({ x, y, k, range: p.range, t: p.remote ? 9 : FUSE, remote: p.remote, soft: SOFT }); this.emit('plant', x, y); return true;
  }
  trigger(k = 0) { const b = this.balls.find((o) => o.k === k && o.remote); if (b && this.players[k].alive) b.t = 0; }
  burst(b) {
    const puff = (x, y, d = null, end = false) => { this.clouds.push({ x, y, t: CLOUD, d, end }); const o = this.ballAt(x, y); if (o) o.t = Math.min(o.t, .05); };
    puff(b.x, b.y); this.emit('burst', b.x, b.y);
    for (const [dx, dy] of DIRS) for (let r = 1; r <= b.range; r++) {
      const x = b.x + dx * r, y = b.y + dy * r, i = id(x, y); if (this.grid[i] === STUMP) break;
      if (this.grid[i] === LEAF) { this.grid[i] = EMPTY; this.emit('leaf', x, y); if (!this.duel) this.score += 10; const g = this.hidden.get(i); this.hidden.delete(i); if (g === 'exit') this.exit = { x, y }; else if (g) this.gifts.push({ x, y, kind: g, safe: CLOUD + .1 }); else this.find(x, y); this.clouds.push({ x, y, t: CLOUD, d: [dx, dy], end: true }); break; }
      const g = this.gifts.findIndex((o) => o.x === x && o.y === y && o.safe <= 0); puff(x, y, [dx, dy], r === b.range || g >= 0 || this.grid[id(x + dx, y + dy)] === STUMP); if (g >= 0) { this.gifts.splice(g, 1); break; }
    }
  }
  // A burst mushroom sometimes leaves a puddle (at most PUDDLES per room), otherwise it may hide a few seeds or flowers. Not on a return visit, or the finds could be collected for ever.
  find(x, y) {
    if (this.duel || this.visit) return; const dice = this.seed; this.seed = this.findSeed; const q = this.rnd(), n = 3 + Math.floor(this.rnd() * 3); this.findSeed = this.seed; this.seed = dice; const i = id(x, y);
    if (q < FINDS.puddle) { if (this.puddles >= PUDDLES) return; this.puddles++; this.grid[i] = WATER; } else if (q < FINDS.puddle + FINDS.seeds) this.seeds.set(i, n); else if (q < FINDS.puddle + FINDS.seeds + FINDS.flowers) this.flowers.set(i, n - 1); else return;
    this.emit('find', x, y);
  }
  // Diamonds, reach and speed bonuses are temporary: the base value stays, the bonus wears off after BONUS_TIME seconds.
  bonus(p, key, cap) { if (p[key] < cap) { p[key]++; p.bonus ??= {}; p.bonus[key] = (p.bonus[key] || 0) + 1; } p.bonusLeft ??= {}; p.bonusLeft[key] = BONUS_TIME; }
  base(p, key) { return p[key] - ((p.bonus && p.bonus[key]) || 0); }
  take(p, kind) {
    if (kind === 'ball') { this.bonus(p, 'balls', LIMIT.ball); this.earn(p, PURSE); } else if (kind === 'range') this.bonus(p, 'range', LIMIT.range); else if (kind === 'speed') this.bonus(p, 'speed', LIMIT.speed);
    else if (kind === 'life') this.extraLife = true; else if (kind === 'roll') p.roll = ROLL; else if (kind === 'remote') { p.remote = true; p.remoteLeft = REMOTE; } else p[kind] = true;
    if (!this.duel) this.score += 200; this.emit('gift', p.x, p.y);
  }
  distances(x, y) { const d = new Int16Array(N).fill(-1), q = [id(x, y)]; d[q[0]] = 0; for (let h = 0; h < q.length; h++) for (const s of [1, -1, W, -W]) { const n = q[h] + s; if (d[n] < 0 && this.passable(...xy(n))) { d[n] = d[q[h]] + 1; q.push(n); } } return d; }
  // Would a blast reach this cell? It runs along the row and column of a diamond until something solid stops it.
  danger(x, y) {
    return this.clouds.some((c) => c.x === x && c.y === y) || this.balls.some((b) => {
      const dx = Math.sign(x - b.x), dy = Math.sign(y - b.y), far = Math.abs(x - b.x) + Math.abs(y - b.y); if ((dx && dy) || far > b.range) return false;
      for (let r = 1; r < far; r++) { const t = this.grid[id(b.x + dx * r, b.y + dy * r)]; if (t === STUMP || t === LEAF) return false; } return true;
    });
  }
  steer(f) {
    const p = this.players[0], ok = (d) => this.passable(f.x + d[0], f.y + d[1], f) && !(f.kind === 'lady' && Math.hypot(p.x - f.x - d[0], p.y - f.y - d[1]) < .9), c = [Math.round(p.x), Math.round(p.y)]; let all = DIRS.filter(ok); if (!all.length) return null;
    const wits = f.kind === 'lady' ? 0 : this.wits;
    // A clever pest sees where a blast will reach: it hurries out of the way, or waits until it is over.
    if (wits && (this.balls.length || this.clouds.length) && this.rnd() < wits * .6) { const safe = all.filter((d) => !this.danger(f.x + d[0], f.y + d[1])); if (this.danger(f.x, f.y)) { if (safe.length) return this.pick(safe); } else if (safe.length) all = safe; else return null; }
    if (f.kind === 'lady' && f.full <= 0) for (const d of all) for (let r = 1; r <= 3 && this.passable(f.x + d[0] * r, f.y + d[1] * r); r++) if (this.foes.some((o) => Math.round(o.px) === f.x + d[0] * r && Math.round(o.py) === f.y + d[1] * r) && this.rnd() < .7) return d;
    if (f.kind === 'beetle') { f.rush = false; for (const d of DIRS) for (let r = 1, x = f.x + d[0], y = f.y + d[1]; this.passable(x, y); r++, x += d[0], y += d[1]) if (x === c[0] && y === c[1]) { f.rush = true; return d; } }
    if (f.kind === 'spider') { let goal = c; if (wits && p.moving && this.rnd() < wits * .6) { const ahead = [c[0] + p.dir[0] * 2, c[1] + p.dir[1] * 2]; if (ahead[0] > 0 && ahead[0] < W - 1 && ahead[1] > 0 && ahead[1] < H - 1 && this.passable(...ahead)) goal = ahead; } /* it cuts the player off */ const m = this.distances(...goal), best = all.filter((d) => m[id(f.x + d[0], f.y + d[1])] >= 0).sort((a, b) => m[id(f.x + a[0], f.y + a[1])] - m[id(f.x + b[0], f.y + b[1])])[0]; if (best && m[id(f.x + best[0], f.y + best[1])] < 9 + wits * 4 && this.rnd() < .85) return best; }
    // Slugs and snails learn to make for the seeds.
    if (wits && (f.kind === 'slug' || f.kind === 'snail') && this.rnd() < wits * .5) for (const d of all) for (let r = 1; r <= 4 && this.passable(f.x + d[0] * r, f.y + d[1] * r, f); r++) if (this.seeds.has(id(f.x + d[0] * r, f.y + d[1] * r))) return d;
    if (f.kind !== 'lady' && this.rnd() < .1) return this.pick(all); // a sudden change of mind
    if (ok(f.dir) && this.rnd() < (f.kind === 'lady' ? .75 : .65)) return f.dir;
    const fwd = all.filter((d) => d[0] !== -f.dir[0] || d[1] !== -f.dir[1]); return this.pick(fwd.length ? fwd : all);
  }
  // Every few seconds a pest may turn round in mid-step, for no reason at all. It never does so towards a player who is right behind it, and never while it is hunting.
  whim(f, dt) {
    if (f.kind === 'lady' || (f.whim = (f.whim ?? 1 + this.rnd() * 3) - dt) > 0) return; f.whim = 1.5 + this.rnd() * 3.5;
    const p = this.players[0], dx = p.x - f.px, dy = p.y - f.py, far = Math.hypot(dx, dy); if (f.rush || f.p >= 1 || this.rnd() < .4 || (f.kind === 'spider' && far < 9) || (far < 3 && f.dir[0] * dx + f.dir[1] * dy < 0) || this.ballAt(f.x, f.y) || this.gate(f.x, f.y, f)) return;
    [f.x, f.tx, f.y, f.ty] = [f.tx, f.x, f.ty, f.y]; f.p = 1 - f.p; f.dir = [-f.dir[0], -f.dir[1]];
  }
  // Wasps come and go: now and then one sits down on the soil for a while or flies off and returns elsewhere. While in the flock they are in the air and touch nobody.
  leave(f, back) { const i = this.foes.indexOf(f); if (i < 0) return; this.foes.splice(i, 1); f.rest = 0; this.flock.push({ f, mode: 'leave', t: 0, side: f.px < MX ? -1 : 1, back }); }
  insects(dt) {
    if (this.duel) return; const dice = this.seed; this.seed = this.findSeed; const p = this.players[0], wasps = this.foes.filter((f) => f.kind === 'wasp' && !f.caught);
    for (const f of wasps) if ((f.mood = (f.mood ?? 4 + this.rnd() * 6) - dt) <= 0 && f.p >= 1) { if (this.rnd() < .4) this.leave(f, 5 + this.rnd() * 6); else if (this.grid[id(f.tx, f.ty)] === EMPTY) { f.rest = 2.5 + this.rnd() * 1.5; f.mood = f.rest + 4 + this.rnd() * 5; } else f.mood = .3; }
    for (const q of this.flock) {
      q.t += dt; if (q.mode === 'leave' && q.t >= 1) { q.mode = 'away'; q.t = -q.back; }
      else if (q.mode === 'away' && q.t >= 0) { const free = []; for (let i = 0; i < N; i++) { const [x, y] = xy(i); if (this.grid[i] === EMPTY && this.passable(x, y, q.f) && Math.hypot(x - p.x, y - p.y) > 5) free.push(i); } if (!free.length) q.t = -1; else { const [x, y] = xy(this.pick(free)); Object.assign(q.f, { x, y, tx: x, ty: y, px: x, py: y, p: 1 }); q.mode = 'arrive'; q.t = 0; } }
      else if (q.mode === 'arrive' && q.t >= 1) { q.done = true; q.f.mood = 5 + this.rnd() * 6; this.foes.push(q.f); }
    }
    this.flock = this.flock.filter((q) => !q.done && q.t > -99);
    // A bee drops in when there are wasps about and chases them away for good.
    if (this.bee) {
      const b = this.bee, f = b.t > 0 ? wasps.filter((o) => this.foes.includes(o)).sort((a, c) => Math.hypot(a.px - b.x, a.py - b.y) - Math.hypot(c.px - b.x, c.py - b.y))[0] : null; b.t -= dt;
      const tx = f ? f.px : b.side < 0 ? -3 : W + 2, ty = f ? f.py : b.y - 1, l = Math.hypot(tx - b.x, ty - b.y) || 1, v = Math.min(l, 3.4 * dt); b.dir = [Math.sign(tx - b.x) || 1, 0]; b.x += (tx - b.x) / l * v; b.y += (ty - b.y) / l * v;
      if (f && l < .7) { this.leave(f, Infinity); this.emit('shoo', f.px, f.py); } if (!f && (b.x < -2 || b.x > W + 1)) { this.bee = null; this.beeIn = 16 + this.rnd() * 14; }
    } else if (wasps.length && (this.beeIn -= dt) <= 0) { const side = this.rnd() < .5 ? -1 : 1; this.bee = { x: side < 0 ? -1.5 : W + .5, y: 2 + this.rnd() * (H - 4), t: 14, side, dir: [-side, 0] }; }
    // The big butterfly crosses the garden and every wasp flees; for a while no new ones dare to come.
    if (this.moth) { const m = this.moth; m.x += m.v * dt; if (m.x > 0 && m.x < W - 1) { for (const f of this.foes.filter((o) => o.kind === 'wasp' && !o.caught)) this.leave(f, Infinity); for (const q of this.flock) q.back = Infinity; this.flock = this.flock.filter((q) => q.mode !== 'away' && q.mode !== 'arrive'); if (!m.paid) { m.paid = true; this.time += GRACE; this.emit('grace', this.players[0].x, this.players[0].y); if (this.snake) this.scare(); } } if (m.x < -3 || m.x > W + 2) { this.moth = null; this.mothIn = 50 + this.rnd() * 30; } }
    else if ((wasps.length || this.snake) && (this.mothIn -= dt * (wasps.length > 2 && !this.snake ? 2 : 1)) <= 0) { const v = this.rnd() < .5 ? 2.2 : -2.2; this.moth = { x: v > 0 ? -2.5 : W + 1.5, y: 3 + this.rnd() * (H - 7), v }; this.emit('moth', p.x, p.y); }
    this.findSeed = this.seed; this.seed = dice;
  }
  // The snake's way: from the edge of the garden along the soil, through water and under mushrooms, but round the plants.
  lure() {
    const e = this.exit, solid = (i) => this.grid[i] === STUMP, d = new Int16Array(N).fill(-1), q = [id(e.x, e.y)]; d[q[0]] = 0; for (const c of q) for (const o of [1, -1, W, -W]) if (d[c + o] < 0 && !solid(c + o)) { d[c + o] = d[c] + 1; q.push(c + o); }
    const edge = q.filter((c) => { const [x, y] = xy(c); return x === 1 || x === W - 2 || y === 1 || y === H - 2; }).sort((a, b) => Math.abs(d[a] - 14) - Math.abs(d[b] - 14)); let c = this.pick(edge.slice(0, 5)); const [sx, sy] = xy(c), path = [sx === 1 ? [-1, sy] : sx === W - 2 ? [W, sy] : sy === 1 ? [sx, -1] : [sx, H], sx === 1 ? [0, sy] : sx === W - 2 ? [W - 1, sy] : sy === 1 ? [sx, 0] : [sx, H - 1], [sx, sy]];
    while (d[c] > 0) { c = this.pick([1, -1, W, -W].map((o) => c + o).filter((n) => d[n] === d[c] - 1)); path.push(xy(c)); }
    this.snake = { path, d: 0, v: Math.min(1.7, Math.max(.7, (path.length - 1) / Math.max(4, this.time - COIL))), mode: 'come', hp: this.mode.bold, hurt: 0, t: 0 }; this.emit('snake', this.players[0].x, this.players[0].y);
  }
  // Where the snake's body is, so many cells behind its head.
  along(back) { const { path, d } = this.snake, q = Math.min(path.length - 1, Math.max(0, d - back)), i = Math.min(path.length - 2, Math.floor(q)), k = q - i, [a, b] = [path[i], path[i + 1]]; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; }
  scare() { const n = this.snake; if (n.mode === 'flee') return; this.saved = true; n.d = n.path.length - 1 - n.d + SNAKE; n.path = [...n.path].reverse(); n.v = 3.2; n.mode = 'flee'; n.t = 0; this.emit('scare', this.exit.x, this.exit.y); }
  slither(dt) {
    const n = this.snake; n.t += dt; n.hurt = Math.max(0, n.hurt - dt);
    if (n.mode !== 'coil') { n.d += n.v * dt; if (n.mode === 'come' && n.d >= n.path.length - 1) { n.mode = 'coil'; n.t = 0; } else if (n.mode === 'flee' && n.d > n.path.length + SNAKE) { this.snake = null; return; } }
    if (n.mode === 'flee' || n.hurt) return; const body = n.mode === 'coil' ? [[this.exit.x, this.exit.y]] : [0, .6, 1.2, 1.8, 2.4].map((b) => this.along(b));
    if (n.mode !== 'coil' && body.some(([x, y]) => this.clouds.some((c) => c.x === Math.round(x) && c.y === Math.round(y)))) { n.hurt = 1; if (--n.hp <= 0) { this.earn(this.players[0], PURSE, ...body[0]); this.scare(); } else this.emit('hiss', ...body[0]); }
  }
  walk(f, dt) {
    if (f.caught) return; if (f.rest > 0) { f.rest -= dt; f.hurt = Math.max(0, f.hurt - dt); return; }
    f.hurt = Math.max(0, f.hurt - dt);
    if (f.p >= 1) { f.x = f.tx; f.y = f.ty; const calm = !f.rush, d = this.steer(f); if (f.rush && calm && this.clock - (f.spotted ?? -9) > 1.5) { f.spotted = this.clock; this.emit('spot', f.px, f.py); } if (!d) return; f.dir = d; f.tx = f.x + d[0]; f.ty = f.y + d[1]; f.p = 0; }
    this.whim(f, dt);
    const shut = (x, y) => this.ballAt(x, y) || this.gate(x, y, f);
    if (f.p < 1 && shut(f.tx, f.ty)) {
      if (shut(f.x, f.y)) return;
      [f.x, f.tx, f.y, f.ty] = [f.tx, f.x, f.ty, f.y]; f.p = 1 - f.p; f.dir = [-f.dir[0], -f.dir[1]]; f.rush = false;
    }
    f.p = Math.min(1, f.p + f.v * (f.rush ? 2 : 1) * dt); f.px = f.x + (f.tx - f.x) * f.p; f.py = f.y + (f.ty - f.y) * f.p;
  }
  think(b, dt) {
    const p = this.players[0]; b.hurt = Math.max(0, b.hurt - dt); b.t -= dt; const rage = 1 + (1 - b.hp / b.max) * .6; const v0 = this.mode.speed;
    const go = (v) => { const dx = b.tx - b.x, dy = b.ty - b.y, l = Math.hypot(dx, dy), s = Math.min(l, v * rage * v0 * dt); if (l > .01) { b.x += dx / l * s; b.y += dy / l * s; } return l < .05; }; // the boss walks over diamonds; a blast hurts it like anybody else
    if (b.kind === 'mayor') { if (b.t <= 0) { b.t = 1.2; b.tx = p.x; b.ty = p.y; } go(1.1); }        // crawls after the player, over everything
    else if (b.kind === 'matron') this.buzz(b, dt, rage, v0);
    else {                                                                                               // swells up, then puffs out spores that grow into little puffballs
      b.span ??= b.t; if (b.t <= 0) {
        b.n = (b.n || 0) + 1; b.span = b.t = PUFF.swell / rage / v0; this.emit('puff', b.x, b.y);
        const room = PUFF.most - this.puffs.length - this.spores.length, land = []; for (let i = 0; i < N; i++) { const [x, y] = xy(i), d = Math.hypot(x - p.x, y - p.y); if (this.grid[i] === EMPTY && d > 1.5 && d < 9 && Math.hypot(x - b.x, y - b.y) > 1.6 && !this.burrowAt(x, y) && !this.ballAt(x, y) && ![...this.puffs, ...this.spores, ...this.gifts].some((o) => o.x === x && o.y === y)) land.push([x, y]); }
        this.shuffle(land); for (const [x, y] of land.slice(0, Math.max(0, Math.min(room, rage > 1.3 ? 4 : 3)))) this.spores.push({ fx: b.x, fy: b.y, x, y, t: 0 });
        if (b.n % 2 === 0) { const spots = [[4, 6], [16, 6], [10, 4], [10, 8], [5, 4], [15, 8]].filter(([x, y]) => Math.hypot(x - p.x, y - p.y) > 3.5 && Math.hypot(x - b.x, y - b.y) > 1 && !this.balls.some((o) => Math.hypot(o.x - x, o.y - y) < 1.3)); if (spots.length) { [b.x, b.y] = this.pick(spots); b.tx = b.x; b.ty = b.y; b.up = this.clock; this.emit('hop', b.x, b.y); } } // grows again somewhere else
      }
      b.r = .8 + .35 * Math.max(0, 1 - b.t / b.span);
      if ((b.gift = (b.gift ?? 4) - dt) <= 0) { b.gift = 1; if (!p.roll && !this.gifts.some((o) => o.kind === 'roll')) { const d = this.distances(Math.round(p.x), Math.round(p.y)), near = []; for (let i = 0; i < N; i++) if (d[i] >= 2 && d[i] <= 7 && this.grid[i] === EMPTY && !this.burrowAt(...xy(i)) && !this.gifts.some((o) => id(o.x, o.y) === i) && Math.hypot(xy(i)[0] - b.x, xy(i)[1] - b.y) > 1.8) near.push(i); if (near.length) { const [x, y] = xy(this.pick(near)); this.gifts.push({ x, y, kind: 'roll', safe: CLOUD + .1 }); b.gift = PUFF.roll; } } } // rolling is the natural defence here, so the bonus keeps coming
    }
  }
  // Whether the player touches the boss. The queen counts just as she is drawn in view.js: a wide body with a head on top, both lower while she sits. Her wings and the tips of the spines do not count.
  touches(p) {
    const b = this.boss, dx = p.x - b.x, dy = p.y - b.y; if (b.kind !== 'matron') return Math.hypot(dx, dy) < b.r + (b.kind === 'mayor' ? .12 : .2);
    const low = (1 - (b.lift ?? 1)) * .3, R = .3; return (dx / (.8 + R)) ** 2 + ((dy - .15 - low) / (.62 + R)) ** 2 < 1 || Math.hypot(dx, dy + .4 - low) < .42 + R;
  }
  // The queen wasp roams the meadow in loose curves, as a real wasp does. Now and then she sits down for a while, which makes her an easy target; a young wasp may fly up with her when she leaves.
  buzz(b, dt, rage, v0) {
    b.turn ??= this.rnd() * 6; b.fly ??= 5 + this.rnd() * 3; b.leg ??= 0; b.rest ??= 0; b.lift ??= 1;
    if (b.rest > 0) {
      b.lift = Math.max(0, b.lift - dt * 3); b.sat += dt; if (b.hurt > 0) b.rest = 0; else if (b.sat > 10 || !this.balls.some((o) => Math.hypot(o.x - b.x, o.y - b.y) < 2.3)) b.rest -= dt; if (b.rest > 0) return; // a diamond beside her makes her curious, so she stays until it bursts, though never for ever
      b.rest = 0; b.land = false; b.leg = 0; b.fly = 6 + this.rnd() * 4; const x = Math.round(b.x), y = Math.round(b.y); if (this.foes.length < 4 && this.grid[id(x, y)] === EMPTY && !this.ballAt(x, y) && this.rnd() < .6) this.spawn('wasp', x, y, true);
    }
    const p = this.players[0], haste = 1 + (rage - 1) / 2; b.fly -= dt; b.leg -= dt;
    if (!b.land && b.fly <= 0) { // looks for a free place neither too close to the player nor too far, if possible one the player can walk to
      const walk = this.distances(Math.round(p.x), Math.round(p.y)), free = []; for (let i = 0; i < N; i++) { const [x, y] = xy(i), d = Math.hypot(x - p.x, y - p.y); if (this.grid[i] === EMPTY && d > 2.5 && d < 7 && !this.ballAt(x, y) && !this.burrowAt(x, y)) free.push([x, y]); }
      const open = free.filter(([x, y]) => walk[id(x, y)] >= 0 && walk[id(x, y)] < 10); if (free.length) { [b.tx, b.ty] = this.pick(open.length ? open : free); b.land = true; } else b.fly = 1;
    }
    let dx = b.tx - b.x, dy = b.ty - b.y, far = Math.hypot(dx, dy);
    if (!b.land && (b.leg <= 0 || far < 1.3)) { do { b.tx = 1.5 + this.rnd() * (W - 4); b.ty = 1.5 + this.rnd() * (H - 4); } while (Math.hypot(b.tx - b.x, b.ty - b.y) < 4); b.leg = 3 + this.rnd() * 3; dx = b.tx - b.x; dy = b.ty - b.y; far = Math.hypot(dx, dy); }
    if (b.land && far < .1) { b.rest = 6 / haste; b.sat = 0; b.x = b.tx; b.y = b.ty; return; }
    b.lift = b.land && far < 1.5 ? Math.max(.25, far / 1.5) : Math.min(1, b.lift + dt * 2);
    const near = b.land && far < 2.5, sway = near ? 0 : Math.sin(this.clock * 1.6) * .7 + Math.sin(this.clock * 3.6) * .35, want = Math.atan2(dy, dx) + sway, off = Math.atan2(Math.sin(want - b.turn), Math.cos(want - b.turn)), most = (near ? 9 : 2.4) * haste * dt;
    b.turn += Math.max(-most, Math.min(most, off)); const v = Math.min(1.9 * haste * v0 * (1 + .25 * Math.sin(this.clock * 1.7)), near ? .5 + far * 1.6 : 99), step = b.land ? Math.min(far, v * dt) : v * dt;
    b.x = Math.max(1, Math.min(W - 2, b.x + Math.cos(b.turn) * step)); b.y = Math.max(1, Math.min(H - 2, b.y + Math.sin(b.turn) * step));
  }
  // Spores land and grow. A small puffball is simply trampled; a ripe one bursts into dust that costs energy, or a life if there is none left. A blast or rolling clears it.
  sprout(dt) {
    for (const s of this.spores) if ((s.t += dt / PUFF.flight) >= 1 && this.grid[id(s.x, s.y)] === EMPTY && !this.ballAt(s.x, s.y)) this.puffs.push({ x: s.x, y: s.y, age: 0 }); this.spores = this.spores.filter((s) => s.t < 1);
    this.puffs = this.puffs.filter((f) => {
      f.age += dt; const p = this.players[0];
      if (this.rolling(f.x, f.y) || this.clouds.some((c) => c.x === f.x && c.y === f.y)) { this.emit('pop', f.x, f.y); this.earn(p, PRICE, f.x, f.y); return false; }
      if (!p.alive || p.safe || Math.hypot(p.x - f.x, p.y - f.y) > .55) return true; if (f.age < PUFF.grow) { this.emit('pop', f.x, f.y); return false; }
      this.emit('sneeze', f.x, f.y); if (p.energy >= PUFF.cost) { p.energy -= PUFF.cost; p.safe = 1.2; } else this.hurt(p); return false;
    });
  }
  // Slugs, snails and beetles eat one seed from every heap they cross, down to the very last.
  nibble(f) {
    if (!['slug', 'snail', 'beetle'].includes(f.kind)) return; const c = id(Math.round(f.px), Math.round(f.py)); if (c === f.cell) return; f.cell = c;
    const n = this.seeds.get(c); if (n) { if (n > 1) this.seeds.set(c, n - 1); else this.seeds.delete(c); this.emit('nibble', f.px, f.py); }
  }
  get left() { let n = 0; for (const v of this.seeds.values()) n += v; return n; }
  // The friendly ladybird strolls about, eats every pest she meets and squirts spiders. When hungry she also walks towards a pest nearby. She turns back at the player, and a blast kills her.
  stroll(l, dt) {
    l.full = Math.max(0, l.full - dt);
    if (l.spray) { const s = l.spray; if ((s.t -= dt) > 0) return; l.spray = null; const i = this.foes.indexOf(s.foe); if (i >= 0) { this.foes.splice(i, 1); this.score += s.foe.pts / 2; this.eaten++; this.emit('melt', s.foe.px, s.foe.py, s.foe.kind); } return; }
    const spider = this.foes.find((f) => f.kind === 'spider' && f.hurt <= 0 && this.inSight(l, f));
    if (spider) { const dx = spider.px - l.px, dy = spider.py - l.py; l.dir = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy) || 1]; spider.caught = true; l.spray = { foe: spider, t: SPRAY }; this.emit('squirt', l.px, l.py); return; }
    const i = this.foes.findIndex((f) => f.kind !== 'spider' && Math.hypot(f.px - l.px, f.py - l.py) < .7);
    if (i >= 0) { const [f] = this.foes.splice(i, 1); l.full = 20; l.chew = 1.4; this.eaten++; this.score += f.pts / 2; this.emit('munch', f.px, f.py); }
    if (l.chew > 0) { l.chew -= dt; return; }
    const dice = this.seed, p = this.players[0], dx = p.x - l.px, dy = p.y - l.py; this.seed = this.ladySeed;
    if (l.p < 1 && Math.hypot(dx, dy) < .95 && l.dir[0] * dx + l.dir[1] * dy > 0) { if (!this.ballAt(l.x, l.y) && !this.gate(l.x, l.y, l)) { [l.x, l.tx, l.y, l.ty] = [l.tx, l.x, l.ty, l.y]; l.p = 1 - l.p; l.dir = [-l.dir[0], -l.dir[1]]; this.walk(l, dt); } } else this.walk(l, dt);
    this.ladySeed = this.seed; this.seed = dice;
  }
  // Close enough to squirt: up to two cells away in a row or column with nothing solid in between.
  inSight(l, f) {
    const dx = f.px - l.px, dy = f.py - l.py, far = Math.hypot(dx, dy); if (far < .8) return true; if (far > 2.1 || Math.min(Math.abs(dx), Math.abs(dy)) > .35) return false;
    for (let k = .5; k < far; k += .5) { const v = this.grid[id(Math.round(l.px + dx * k / far), Math.round(l.py + dy * k / far))]; if (v === STUMP || v === LEAF) return false; } return true;
  }
  hurt(p) {
    if (!p.alive || p.safe > 0) return;
    p.alive = false; this.emit('dead', p.x, p.y);
  }
  // While rolling (from a roll bonus) the hedgehog beats any pest it touches.
  rolling(x, y) { return this.players.some((p) => p.alive && p.roll > 0 && Math.hypot(p.x - x, p.y - y) < .62); }
  sprint(p, want, dt) {
    if (p.roll > 0 && !(p.roll = Math.max(0, p.roll - dt))) p.safe = Math.max(p.safe, 1); // a moment to get away
    if (p.remoteLeft > 0 && (p.remoteLeft -= dt) <= 0) { p.remote = false; p.remoteLeft = 0; }
    for (const key in p.bonusLeft || {}) if (p.bonusLeft[key] > 0 && (p.bonusLeft[key] -= dt) <= 0) { p[key] -= p.bonus[key] || 0; p.bonus[key] = 0; p.bonusLeft[key] = 0; }
    const was = p.dashing; if (p.breath >= .3) p.tired = false;
    const fuel = p.tired && p.energy > 0; // out of breath, running now costs energy instead
    p.dashing = !!want && (!p.tired || fuel) && (p.breath > 0 || fuel);
    if (p.dashing) { if (!was) this.emit('dash', p.x, p.y); if (p.breath > 0) { p.breath = Math.max(0, p.breath - dt / BREATH); if (!p.breath) p.tired = true; } else p.energy = Math.max(0, p.energy - RED_RUN * dt); } else p.breath = Math.min(1, p.breath + dt / REST);
  }
  step(dt, dirs = [], runs = []) {
    if (this.result) return; this.clock += dt; this.time = Math.max(0, this.time - dt);
    for (const p of this.players) if (p.alive) {
      p.safe = Math.max(0, p.safe - dt); let want = dirs[p.i]; this.sprint(p, runs[p.i] && want, dt); if (p.roll > 0) { if (want) p.rollDir = want; want = p.rollDir || p.dir; } this.move(p, want, dt); const x = Math.round(p.x), y = Math.round(p.y), h = this.burrowAt(x, y);
      if (!h) p.inHole = false; else if (!p.inHole && Math.hypot(p.x - x, p.y - y) < .15) { const o = this.burrows.find((q) => q.k === h.k && q !== h); if (o) { p.x = o.x; p.y = o.y; p.inHole = true; this.emit('hole', o.x, o.y); } }
      if (this.seeds.has(id(x, y)) && Math.hypot(p.x - x, p.y - y) < .45) { const n = this.seeds.get(id(x, y)); this.seeds.delete(id(x, y)); this.eat(p, n); this.score += n * 3; this.emit('seed', x, y); if (this.fed >= this.goal && this.fed - n < this.goal) { this.score += 500; this.earn(p, PURSE); this.emit('full', x, y); } } // a full belly earns energy
      if (p.energy >= PRICE || this.balls.some((b) => b.k === p.i)) p.spare = 0; else if ((p.spare += dt) >= SPARE) { p.spare = 0; this.earn(p, PRICE - p.energy); } // never stuck without a diamond
      if (this.grid[id(x, y)] === WATER) { this.grid[id(x, y)] = EMPTY; p.breath = 1; p.tired = false; this.emit('drink', x, y); } // a puddle is drunk up and gone
      if (this.flowers.has(id(x, y)) && Math.hypot(p.x - x, p.y - y) < .45) { const n = this.flowers.get(id(x, y)); this.flowers.delete(id(x, y)); this.picked += n; this.eat(p, n * 2); this.score += n * 10; this.emit('bloom', x, y); if (this.visit && !this.flowers.size) { this.score += 500; this.earn(p, PURSE); this.emit('full', x, y); } } // a flower counts as two seeds, the whole bunch earns energy
      const g = this.gifts.findIndex((o) => o.x === x && o.y === y); if (g >= 0) this.take(p, this.gifts.splice(g, 1)[0].kind);
    }
    for (const g of this.gifts) g.safe -= dt;
    this.foes.forEach((f) => this.walk(f, dt)); this.foes.forEach((f) => this.nibble(f)); this.insects(dt); if (this.lady) this.stroll(this.lady, dt); if (this.boss) this.think(this.boss, dt);
    for (const c of this.clouds) c.t -= dt; this.clouds = this.clouds.filter((c) => c.t > 0);
    for (const b of this.balls) { b.t -= dt; b.soft -= dt; } const due = this.balls.filter((b) => b.t <= 0); this.balls = this.balls.filter((b) => b.t > 0); due.forEach((b) => this.burst(b));
    const cloud = (x, y) => this.clouds.some((c) => c.x === Math.round(x) && c.y === Math.round(y));
    this.foes = this.foes.filter((f) => { if (f.hurt > 0) return true; const roll = this.rolling(f.px, f.py); if (!roll && !cloud(f.px, f.py)) return true; f.hp = roll ? 0 : f.hp - 1; f.hurt = 1; if (f.hp > 0) { f.v *= 1.6; this.emit('crack', f.px, f.py); return true; } this.score += f.pts; this.emit('foe', f.px, f.py, f.kind); this.earn(this.players[0], f.extra ? PRICE : PREY, f.px, f.py); return false; });
    if (this.lady && cloud(this.lady.px, this.lady.py)) { const l = this.lady; if (l.spray) l.spray.foe.caught = false; this.lady = null; this.emit('lady', l.px, l.py); }
    this.sprout(dt);
    const b = this.boss, rolled = b && this.players.some((p) => p.alive && p.roll > 0 && Math.hypot(p.x - b.x, p.y - b.y) < b.r + .3);
    if (b && b.hurt <= 0 && (rolled || this.clouds.some((c) => Math.hypot(c.x - b.x, c.y - b.y) < (b.kind === 'matron' ? (b.rest > 0 ? 1.45 : 1.2) : Math.max(.9, b.r))))) { // the queen is as easy to hit as she looks
      b.hp--; b.hurt = rolled ? 2.6 : 1.6; this.earn(this.players[0], PURSE, b.x, b.y); this.emit('boss', b.x, b.y, b.hp > 0 ? 'hurt' : 'beaten'); if (b.kind === 'mayor' && b.hp > 0 && this.foes.length < 4) { const s = [Math.round(b.x), Math.round(b.y)]; if (this.grid[id(...s)] === EMPTY) { this.spawn('slug', ...s); this.foes[this.foes.length - 1].hurt = CLOUD + .1; } } // the slug he calls is not caught in the same blast
      if (b.hp <= 0) { this.score += b.pts; this.boss = null; this.spores = []; for (const f of this.puffs) this.emit('pop', f.x, f.y); this.puffs = []; this.exit = { x: MX, y: MY }; this.grid[id(MX, MY)] = EMPTY; }
    }
    if (!this.duel) {
      // Near the end a snake slithers in and coils up on the way home. A blast drives it off, and it also follows the big butterfly away. At zero the try is over.
      if (this.time <= DUSK && this.exit && !this.snake && !this.saved) { const dice = this.seed; this.seed = this.findSeed; this.lure(); if (!this.moth) this.mothIn = this.rnd() < this.mode.luck ? 14 + this.rnd() * 10 : 1e9; this.findSeed = this.seed; this.seed = dice; }
      if (this.snake) this.slither(dt);
      if (this.time <= 0) { const p = this.players[0]; if (p.alive) { p.alive = false; this.timeup = true; this.emit('dead', p.x, p.y); } }
    }
    for (const p of this.players) if (p.alive && (cloud(p.x, p.y) || this.foes.some((f) => f.hurt <= 0 && !f.caught && !p.roll && Math.hypot(f.px - p.x, f.py - p.y) < .62) || (this.boss && this.boss.hurt <= 0 && !p.roll && this.touches(p)))) this.hurt(p);
    const alive = this.players.filter((p) => p.alive);
    if (this.duel) { if (alive.length < 2 || this.time <= 0) this.result = { winner: alive.length === 1 ? alive[0].i : -1 }; }
    else if (!alive.length) this.result = { win: false };
    else if (this.open && Math.hypot(alive[0].x - this.exit.x, alive[0].y - this.exit.y) < .3) { this.score += Math.ceil(this.time) * 10; this.result = { win: true }; if (!this.visit) this.earn(alive[0], Math.ceil(this.time / 5)); this.emit('win', this.exit.x, this.exit.y); }
    if (this.visit) this.score = this.picked * 10; // only flowers count here, so going back is no way to pile up points
  }
  // Wasps do no harm to the garden, so they never keep the way out shut.
  get pests() { return this.foes.filter((f) => f.kind !== 'wasp').length + (this.boss ? 1 : 0); }
  get blocked() { return this.snake?.mode === 'coil'; }
  get open() { return !!this.exit && !this.pests && !this.blocked; }
}
