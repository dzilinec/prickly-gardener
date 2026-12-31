'use strict';
/* Own simple tunes and burst sounds, synthesised without samples.
   Each tune is rendered once into a buffer and then only looped, so playing it costs next to nothing. */
const _ = null;
// Eight bars of eighth notes, in semitones above the root; one chord per bar.
const TUNES = [
  { bpm: 126, root: 130.81, chords: [0, 7, 9, 5, 0, 7, 9, 5], minor: [0, 0, 1, 0, 0, 0, 1, 0], lead: [12, _, 7, _, 9, 7, 4, _, 2, _, 4, 7, _, 4, 2, _, 0, _, 4, _, 9, _, 7, 4, 5, _, 9, 7, 5, 4, 2, _, 12, _, 7, _, 9, 7, 4, _, 2, 4, 7, _, 11, _, 7, _, 9, _, 12, 11, 9, _, 4, _, 5, 4, 2, _, 0, _, _, _] },
  { bpm: 116, root: 110, chords: [0, 8, 3, 10, 0, 8, 3, 10], minor: [1, 0, 0, 0, 1, 0, 0, 0], lead: [7, _, _, 3, 5, _, 7, _, 8, _, 7, _, 3, _, _, _, 7, _, 10, _, 7, 5, 3, _, 5, _, 2, _, 5, _, _, _, 7, _, _, 3, 5, _, 7, _, 8, _, 12, _, 10, 8, 7, _, 10, _, 7, _, 3, _, 5, _, 2, _, 5, _, 2, _, _, _] },
  { bpm: 120, root: 146.83, chords: [0, 5, 0, 10, 0, 5, 3, 10], minor: [1, 0, 1, 0, 1, 0, 0, 0], lead: [0, _, 3, _, 7, _, _, _, 9, _, 7, 5, _, _, _, _, 0, _, 3, _, 7, _, 10, _, 9, _, 5, _, 2, _, _, _, 12, _, 10, _, 7, _, 3, _, 5, _, 9, _, 12, _, _, _, 10, _, 7, _, 3, _, 7, _, 5, _, 2, _, -2, _, _, _] },
];
const hertz = (root, n) => root * 2 ** (n / 12);

// Renders one tune and folds its fading tail back onto the start, so the loop has no seam.
async function renderTune(tune, rate) {
  const beat = 60 / tune.bpm, len = Math.round(beat * 32 * rate), tail = Math.round(1.5 * rate), ctx = new OfflineAudioContext(2, len + tail, rate), out = ctx.createGain(); out.gain.value = .72; out.connect(ctx.destination);
  const pan = (p, to) => { const n = ctx.createStereoPanner(); n.pan.value = p; n.connect(to); return n; }, echo = ctx.createDelay(1), fade = ctx.createGain(), swap = ctx.createDelay(1), quiet = ctx.createGain();
  echo.delayTime.value = beat * .75; swap.delayTime.value = beat * .75; fade.gain.value = .3; quiet.gain.value = .5; echo.connect(fade); fade.connect(pan(-.7, out)); fade.connect(swap); swap.connect(quiet); quiet.connect(pan(.7, out)); // open-air echo from both sides
  const note = (type, f, t, dur, v, to) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(g); for (const q of to) g.connect(q); o.start(t); o.stop(t + dur + .01); return o; };
  const air = ctx.createBuffer(1, rate * .2, rate), a = air.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
  const high = ctx.createBiquadFilter(); high.type = 'highpass'; high.frequency.value = 6500; high.connect(out); const tick = (t, dur, v) => { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = air; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(g); g.connect(high); s.start(t, 0, dur); };
  const left = pan(-.45, out), right = pan(.45, out);
  for (let i = 0; i < 64; i++) {
    const t = i * beat / 2, bar = i >> 3, c = tune.chords[bar], m = tune.lead[i];
    if (m !== null) { const f = hertz(tune.root * 4, m); note('triangle', f, t, beat * .9, .34, [out, echo]); note('square', f, t, beat * .5, .07, [out, echo]); }
    note('triangle', hertz(tune.root / 2, c > 7 ? c - 12 : c) * (i % 2 ? 2 : 1), t, beat * .45, .4, [out]);
    if (i % 4 === 2) [c, c + (tune.minor[bar] ? 3 : 4), c + 7].forEach((n, k) => note('sawtooth', hertz(tune.root * 2, n > 12 ? n - 12 : n), t, beat * .5, .05, [k % 2 ? left : right, echo]));
    if (i % 2 === 0) note('sine', 140, t, .16, .55, [out]).frequency.exponentialRampToValueAtTime(48, t + .09); else tick(t, .06, .16);
    if (i % 4 === 2) tick(t, .13, .3);
  }
  const wet = await ctx.startRendering(), loop = new AudioBuffer({ numberOfChannels: 2, length: len, sampleRate: rate });
  for (let k = 0; k < 2; k++) { const s = wet.getChannelData(k), d = loop.getChannelData(k); d.set(s.subarray(0, len)); for (let i = 0; i < tail; i++) d[i] += s[len + i]; }
  return loop;
}

// A blast: a deep, slightly driven bass drop under stepped arcade noise. The drive adds overtones, so small speakers carry the bass too.
function blast(rate, pitch) {
  const long = 1.15, n = Math.round(rate * long), b = new AudioBuffer({ length: n, sampleRate: rate }), d = b.getChannelData(0); let hold = 0, left = 0, phase = 0, sub = 0, top = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate, fade = 1 - t / long; if (--left <= 0) { hold = Math.random() * 2 - 1; left = rate / (pitch * (700 + 11000 * Math.exp(-t * 7))); }
    phase += (46 + 150 * Math.exp(-t * 15)) * pitch / rate; sub += (36 + 34 * Math.exp(-t * 5)) * pitch / rate; const on = Math.min(1, t / .002);
    const crackle = Math.round(hold * .55 * on * Math.exp(-t * 4.6) * fade * 24) / 24, bass = Math.tanh(1.8 * (Math.sin(phase * Math.PI * 2) * Math.exp(-t * 7) + .55 * Math.sin(sub * Math.PI * 2) * Math.exp(-t * 3.4))) * .68 * on * fade;
    d[i] = crackle + bass; top = Math.max(top, Math.abs(d[i]));
  }
  for (let i = 0; i < n; i++) d[i] *= .92 / top; return b;
}

// Short cries. Voices are [start, length, pitch from, pitch to, wave, level, wobble depth, wobble speed]; wave 'n' is noise, 'r' soft noise,
// 'v' is a throat: harmonics shaped by the two vowel formants given last.
const giggle = (p, steps) => steps.flatMap((f, i) => { const at = i * .125; return [[at, .035, 5200, 4200, 'n', .22], [at + .02, .1, f * p * 1.12, f * p * .86, 'v', 1 - i * .07, .03, 30, i % 2 ? [420, 2300] : [330, 2700]]]; }); // hi-hi-hi
const DING = [[.2, .09, 988, 988, 'q', .32], [.28, .24, 1319, 1319, 'q', .32]]; // reward: every beaten pest ends with it
const CRIES = {
  slug: [[0, .24, 620, 110, 's', .9, .25, 26], [.02, .1, 900, 300, 'n', .3], ...DING], // wet bloop
  beetle: [[0, .05, 6000, 5000, 'n', .8], [.06, .05, 4500, 3500, 'n', .7], [.03, .2, 420, 150, 'q', .5], ...DING], // shell crunch
  wasp: [[0, .3, 760, 170, 'w', .65, .12, 45], ...DING], // buzz that stalls
  snail: [[0, .06, 3500, 2500, 'n', .8], [.05, .2, 300, 900, 's', .8, .1, 20], ...DING], // shell pop
  spider: [[0, .05, 1500, 1900, 'q', .5], [.06, .05, 1300, 1700, 'q', .5], [.12, .14, 1500, 350, 'q', .5], ...DING], // chitter
  munch: [[0, .07, 420, 700, 'v', .8, 0, 0, [700, 1300]], [.07, .5, 720, 1180, 'v', 1, .09, 17, [850, 1500]], [.07, .5, 727, 1195, 'v', .5, .09, 17, [950, 2600]], [.5, .06, 3200, 1800, 'n', .9], [.61, .06, 2900, 1500, 'n', .8], [.72, .07, 2600, 1300, 'n', .7]], // a horrified shriek, cut short by the ladybird: crunch, crunch
  spot: [[0, .13, 380, 1050, 'q', .6], [.15, .1, 110, 190, 'w', .7, .2, 30], [.24, .42, 150, 520, 'w', .9, .16, 38]], // the beetle: "huh?!" and it revs up
  shoo: [[0, .32, 330, 620, 'w', .35, .08, 34], [.12, .4, 700, 1500, 'w', .25, .1, 50]], // a cross little buzz and a wasp in a hurry
  moth: [784, 988, 1175, 1568, 1976].map((f, i) => [i * .13, .5, f, f, 's', .45]), // the big butterfly
  hiss: [[0, .75, 9500, 7500, 'r', .8]], // the snake
  drink: [[0, .08, 330, 130, 's', .8], [.08, .1, 140, 420, 's', .7], [.26, .08, 350, 140, 's', .8], [.34, .1, 150, 450, 's', .7], [.52, .08, 370, 150, 's', .8], [.6, .1, 160, 480, 's', .7], [.78, .4, 520, 380, 'v', .5, .02, 6, [800, 1300]]], // glug, glug, glug, aah
  gulp: [[0, .08, 330, 130, 's', .8], [.09, .1, 140, 400, 's', .7]], // a small swallow
  lick: [[0, .16, 1500, 4200, 'n', .35], [.03, .15, 330, 900, 's', .7, .06, 30], [.19, .03, 1100, 500, 's', .9]], // a slurp round the lips
  nibble: [[0, .13, 1100, 800, 'r', .8], [.17, .12, 950, 700, 'r', .6], [.33, .15, 1050, 700, 'r', .45]], // soft rustling, with no sharp edges that could pass for a crackling speaker
  magic: [1568, 2093, 2637, 2349, 3136, 4186].map((f, i) => [i * .055, .22, f, f, 's', .5 - i * .05]), // twinkling before a diamond appears
  portal: [[0, 1.3, 160, 1300, 's', .5, .07, 9], [0, 1.2, 900, 7000, 'n', .22], ...[1047, 1319, 1568, 2093, 2637].map((f, i) => [.75 + i * .1, .4, f, f, 's', .45])], // sucked into the whirl
  full: [[0, .26, 150, 95, 'v', .9, .25, 26, [420, 900]], ...[659, 784, 988, 1319].map((f, i) => [.3 + i * .09, i === 3 ? .35 : .1, f, f, 'q', .4])], // a content little burp and a fanfare
  life: [523, 659, 784, 1047, 1319].map((f, i) => [i * .1, i === 4 ? .5 : .13, f, f, 'q', .5]), // extra life
  squirt: [[0, .09, 9000, 5000, 'n', .8], [.1, .09, 8000, 4500, 'n', .7], [.2, .14, 7000, 2500, 'n', .7], [0, .3, 900, 380, 's', .35, .1, 28]], // wet jet
  melt: [[0, .4, 1250, 480, 'v', 1, .12, 24, [900, 2100]], [.32, .22, 500, 130, 's', .6, .3, 22]], // the spider shrieks and fizzles out
  lady: [[0, .16, 760, 900, 'v', .9, 0, 0, [500, 1000]], [.18, .5, 820, 330, 'v', 1, .05, 7, [450, 850]]], // a small, sad oh-ooh
  laugh0: giggle(1, [560, 640, 600, 560, 500]), laugh1: giggle(1.08, [520, 600, 680, 620, 560, 500]), laugh2: giggle(.94, [640, 560, 640, 540]),
  hurt: [[0, .4, 260, 90, 'w', .8, .2, 18], [0, .15, 2500, 900, 'n', .5]],
  beaten: [[0, .7, 320, 45, 'w', .9, .25, 13], [0, .5, 3000, 400, 'n', .5], ...[523, 659, 784, 1047].map((f, i) => [.65 + i * .11, i === 3 ? .5 : .12, f, f, 'q', .4])],
  dead: [[0, .16, 700, 1500, 's', .9], ...[659, 587, 494].map((f, i) => [.24 + i * .17, .16, f, f * .97, 'q', .5]), [.75, .5, 392, 150, 'q', .55, .07, 9], [1.2, .14, 130, 45, 's', 1]], // squeak, sad steps down, thump
};
function cry(rate, voices) {
  const b = new AudioBuffer({ length: Math.ceil(rate * (Math.max(...voices.map((v) => v[0] + v[1])) + .02)), sampleRate: rate }), d = b.getChannelData(0); let top = 0;
  for (const [at, len, from, to, wave, level, depth = 0, speed = 0, vowel] of voices) {
    const parts = wave === 'v' ? Array.from({ length: 14 }, (_, h) => { const f = (h + 1) * (from + to) / 2, near = (c, w) => Math.exp(-(((f - c) / w) ** 2)); return f > 9000 ? 0 : (near(vowel[0], 260) + .7 * near(vowel[1], 480) + .12) / (1 + h * .12); }) : null;
    const s = Math.floor(at * rate), n = Math.floor(len * rate); let p = 0, hold = 0, old = 0, turn = -1;
    for (let i = 0; i < n; i++) {
      const k = i / n; p += from * (to / from) ** k * (1 + depth * Math.sin(i / rate * speed * Math.PI * 2)) / rate; const q = p % 1; if (Math.floor(p) !== turn) { turn = Math.floor(p); old = hold; hold = Math.random() * 2 - 1; }
      if (wave === 'r') { d[s + i] += level * Math.sin(k * Math.PI) ** 2 * (old + (hold - old) * (.5 - Math.cos(q * Math.PI) / 2)); continue; } // smooth noise that swells and fades
      d[s + i] += level * Math.min(1, i / rate / .003) * (1 - k) ** (parts ? .5 : 1.3) * (parts ? parts.reduce((a, v, h) => a + v * Math.sin(p * (h + 1) * Math.PI * 2), 0) * .6 : wave === 's' ? Math.sin(q * Math.PI * 2) : wave === 'q' ? (q < .5 ? .6 : -.6) : wave === 'w' ? (q * 2 - 1) * .8 : hold);
    }
  }
  for (const v of d) top = Math.max(top, Math.abs(v)); for (let i = 0; i < d.length; i++) d[i] *= .85 / top; return b;
}

// All sounds are made in small steps while the menu is on the screen, so the first level does not have to wait for them.
const RATE = 44100, PITCHES = [1, .84, 1.16, .93], ready = {}, made = (key, make) => (ready[key] ??= make());
const cryOf = (k) => made(k, () => cry(RATE, CRIES[k])), blastOf = (i) => made('blast' + i, () => blast(RATE, PITCHES[i]));
const tuneOf = (n) => made('tune' + n, () => renderTune(TUNES[n], RATE).catch(() => { delete ready['tune' + n]; return null; }));
(function prepare(jobs) { if (jobs.length) setTimeout(async () => { try { await jobs.shift()(); } catch { /* made later, when needed */ } prepare(jobs); }, 25); })([...PITCHES.map((_, i) => () => blastOf(i)), ...Object.keys(CRIES).map((k) => () => cryOf(k)), ...TUNES.map((_, n) => () => tuneOf(n))]);

function makePlayer(ctx, out) {
  const guard = ctx.createDynamicsCompressor(), music = ctx.createGain(), tunes = [], blasts = PITCHES.map((_, i) => blastOf(i)); let want = -1, speed = 1, source = null, playing = -1, turn = 0, loud = false;
  guard.threshold.value = -6; guard.ratio.value = 12; guard.attack.value = .002; 
  // The last stage bends anything too loud instead of cutting it off, so even many sounds at once never crackle.
  const half = ctx.createGain(), bend = ctx.createWaveShaper(); half.gain.value = .5; bend.curve = Float32Array.from({ length: 4097 }, (_, i) => { const x = (i / 2048 - 1) * 2, a = Math.abs(x); return Math.sign(x) * (a < .6 ? a : .6 + .36 * Math.tanh((a - .6) / .36)); }); guard.connect(half); half.connect(bend); bend.connect(out);  music.gain.value = 0; music.connect(guard);
  const start = () => { if (playing === want || !tunes[want] || !tunes[want].getChannelData) return; if (source) source.stop(); source = ctx.createBufferSource(); source.buffer = tunes[want]; source.loop = true; source.playbackRate.value = speed; source.connect(music); source.start(); playing = want; };
  return {
    // Called every frame; touches the audio graph only when something really changes.
    play(n, on, fast) {
      const s = fast ? 1.08 : 1; if (s !== speed) { speed = s; if (source) source.playbackRate.value = s; }
      if (n !== want) { want = n; if (!tunes[n]) tunes[n] = tuneOf(n).then((b) => { tunes[n] = b; start(); }); start(); }
      if (on !== loud) { loud = on; music.gain.cancelScheduledValues(ctx.currentTime); music.gain.setTargetAtTime(on ? .6 : 0, ctx.currentTime, .05); }
    },
    cry(kind, t, v = .75) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = cryOf(CRIES[kind] ? kind : 'spider'); g.gain.value = v; s.connect(g); g.connect(guard); s.start(t); },
    boom(t, v = 1) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = blasts[turn++ % blasts.length]; g.gain.value = v * .72; s.connect(g); g.connect(guard); s.start(t); },
  };
}
