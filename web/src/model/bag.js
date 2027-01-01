// Watches the bag. A bag cannot be fooled: it only gains speed away from him when something hits it.
// That says WHEN a punch landed. WHICH hand it was comes from the tracker: the glove that was reaching for the bag at that moment.
// Works on a small grey picture, so it costs next to nothing. Plain numbers only, no camera or screen in here.
export const SMALL = 480; // the width of the small picture
const CELL = 8, WAIT = 2.5, STEP = 0.024; // the search grid in small pixels, and the seconds of pictures it wants before it looks for a bag, and the least time between two
export const HIT = { gain: 0.34, light: 0.13, soon: 0.65, reach: 0.55, turn: 2, apart: 0.16, judge: 0.5, even: 0.2, agree: 0.3, rock: 0.12, jolt: 0.35, touch: 0.15, hard: 0.5, faint: 0.07, big: 0.75, wide: 0.72 }; // lengths are in torsos, times in seconds
const mid = (list) => { const s = [...list].sort((a, b) => a - b); return s[s.length >> 1]; };

export class Bag {
  constructor(side) { this.side = side; this.was = null; this.cells = null; this.box = null; this.x = []; this.arms = []; this.hits = []; this.lastTry = 0; this.rule = { ...HIT }; }
  get found() { return !!this.box; }
  // Under 5 pictures a second a swing is over before it can be seen starting.
  get quick() { const x = this.x; return x.length > 5 && (x.at(-1).t - x[0].t) / (x.length - 1) < 0.2; }

  // grey: one byte a pixel, w wide, or null. p: his 33 points in small pixels, or null.
  // judged: what the judge made of each hand lately, [{ t, L, R }], 0 to 1.
  // thud: asks the microphone, once it has earned its say, if it heard one at a moment.
  add(t, grey, w, h, p, judged = [], thud = null) {
    this.judged = judged; this.thud = thud;
    if (grey && this.was && this.was.length !== grey.length || this.x.length && Math.abs(t - this.x.at(-1).t) > 1) { this.was = null; this.x = []; this.done = 0; } // another camera, or a break: start from this picture
    if (p) {
      const s = Math.hypot((p[11][0] + p[12][0] - p[23][0] - p[24][0]) / 2, (p[11][1] + p[12][1] - p[23][1] - p[24][1]) / 2); this.torso = this.torso ? this.torso * 0.98 + s * 0.02 : s; this.p = p;
      // When both wrists ride the same extended arm, only the visible arm
      // supplies reach evidence for hand selection. Keep the original contact
      // distance and timing. Never use the display's predicted guard as a hit.
      const L = p[15][0] * this.side, R = p[16][0] * this.side;
      const overlap = Math.hypot(L-R, p[15][1]-p[16][1]) < .32*s &&
        Math.max(L - this.side*p[11][0], R - this.side*p[12][0]) > .55*s;
      const obscured = (i,j) => overlap && p[i][2] < .5 && p[j][2] > p[i][2]+.3 && p[j-2][2] > .5;
      this.arms.push({ t, L, R, hiddenL: obscured(15,16), hiddenR: obscured(16,15), turn: (p[11][0] - p[12][0]) * this.side }); while (this.arms[0].t < t - 8) this.arms.shift();
    }
    if (!grey) return []; // this picture came without its small copy: his arms were all there was to see
    if (this.was && t - this.at1 < STEP) return []; // a faster camera: the bag is still looked at 30 times a second, while his hands get every picture
    const out = [];
    if (this.was && this.torso) this.search(t, grey, w, h); if (this.box && this.was) out.push(...this.follow(t, grey, w));
    this.was = grey; this.at1 = t; this.t0 ??= t; return out;
  }

  // Which patch in front of him keeps on moving when neither glove is near it? Keeps asking all round, so a bag that creeps along is still found.
  search(t, grey, w, h) {
    const cw = Math.floor(w / CELL), ch = Math.floor(h / CELL), T = this.torso, p = this.p, was = this.was, side = this.side; this.cells ??= { move: new Float32Array(cw * ch), can: new Float32Array(cw * ch) };
    const { move, can } = this.cells, glove = Math.max(p[15][0] * side, p[16][0] * side) + T * 0.15, keep = Math.exp(-(t - (this.at0 ?? t)) / 20); this.at0 = t;
    const front = Math.max(...[11, 12, 23, 24].map((k) => p[k][0] * side)), y0 = Math.max(0, Math.floor((Math.min(p[11][1], p[12][1]) - T * 0.6) / CELL)), y1 = Math.min(ch, Math.ceil((p[23][1] + T * 0.1) / CELL));
    for (let cy = y0; cy < y1; cy++) for (let cx = 0; cx < cw; cx++) {
      const near = side > 0 ? cx * CELL : -(cx + 1) * CELL; if (near < glove || near - front > T * 3) continue;
      let top = 0, under = 0, all = 0; const i = cy * cw + cx;
      for (let y = cy * CELL + 1; y < cy * CELL + CELL - 1; y++) for (let x = Math.max(1, cx * CELL); x < Math.min(w - 1, cx * CELL + CELL); x++) { const j = y * w + x, gx = (grey[j + 1] - grey[j - 1]) / 2, gt = grey[j] - was[j]; top -= gx * gt; under += gx * gx; all += gt * gt; }
      can[i] = can[i] * keep + 1; move[i] = move[i] * keep + (under > 240 && Math.abs(top / under) > 0.12 && top * top > under * all * 0.15 ? 1 : 0);
    }
    if (t - this.t0 < WAIT || t - this.lastTry < 0.5) return; this.lastTry = t;
    const wide = Math.max(3, Math.round((T * 1.15) / CELL)), least = 0.22, moves = (i) => can[i] > 25 && move[i] / can[i] > least; let best = null, now = null;
    for (let c = 0; c + wide <= cw; c++) {
      const near = (side > 0 ? c * CELL : -(c + wide) * CELL) - front; if (near < T * 0.4 || near > T * 2.4) continue;
      let n = 0, rows = 0; for (let y = y0; y < y1; y++) { let r = 0; for (let x = c; x < c + wide; x++) if (moves(y * cw + x)) r++; n += r; if (r) rows++; }
      const one = { n, rows, c }; if (!best || n > best.n) best = one; if (this.c === c) now = one;
    }
    if (!best || best.rows < Math.max(3, (y1 - y0) * 0.5) || this.box && now && best.n < now.n * 1.15 && best !== now) return;
    // Trim it to the columns that really moved: on a plain bag only its two edges can be seen moving.
    const busy = []; for (let x = best.c; x < best.c + wide; x++) { let r = 0; for (let y = y0; y < y1; y++) if (moves(y * cw + x)) r++; if (r >= (y1 - y0) * 0.25) busy.push(x); }
    this.c = best.c; const a = busy[0] ?? best.c, z = busy.at(-1) ?? best.c + wide - 1; const w1 = Math.max((z - a + 1) * CELL, T * 0.6), x1 = side > 0 ? (z + 1) * CELL - w1 : a * CELL; // the near edge can hide behind his gloves, and no bag is thinner than this
    this.since ??= t; this.box = { x: Math.round(x1), y: y0 * CELL, w: Math.round(w1), h: (y1 - y0) * CELL };
  }

  // How far did the patch slide since the last picture? Asked strip by strip, and the middle answer wins, so an arm across it does no harm.
  slide(grey, w, box = this.box, room = false) {
    const { x: X, y: Y, w: bw, h: bh } = box, S = Math.max(7, Math.ceil(this.torso * 0.2)), said = [], strip = 6;
    for (let y = Y; y + strip <= Y + bh; y += strip) {
      // Only the pixels that changed get a say, because the wall behind the bag would always answer "nothing moved".
      const spots = []; for (let yy = y; yy < y + strip; yy += 2) for (let x = Math.max(X, S); x < Math.min(X + bw, w - S); x++) { const i = yy * w + x; if (Math.abs(grey[i] - this.was[i]) > this.grain) spots.push(i); }
      if (spots.length < bw * 0.3) { if (!room) said.push(0); continue; }
      let best = Infinity, at = 0, edge = 0; const err = new Float32Array(2 * S + 1);
      for (let d = -S; d <= S; d++) { let e = 0; for (const i of spots) { const q = grey[i + d] - this.was[i]; e += q * q; } e = err[d + S] = e / spots.length; if (e < best) { best = e; at = d; } if (e > edge) edge = e; }
      if (edge < 20 || edge < best * 2) continue; // nothing to hold on to in this strip
      let sub = 0; if (Math.abs(at) < S) { const a = err[at + S - 1], b = err[at + S], c = err[at + S + 1]; sub = (a - c) / (2 * (a - 2 * b + c) || 1); } said.push(at + sub);
    }
    if (room && said.length > 3) { said.sort((a, b) => a - b); if (said[(said.length * 3) >> 2] - said[said.length >> 2] > 0.6) return 0; } // things moving about over there, not the camera
    return said.length >= Math.min(4, bh / strip / 3) ? mid(said) : 0;
  }
  follow(t, grey, w) {
    const some = []; for (let i = 7; i < grey.length; i += 397) some.push(Math.abs(grey[i] - this.was[i])); const flick = mid(some); this.grain = Math.max(4, Math.min(20, 3 * flick)); // how much this webcam flickers by itself
    if (flick > 12) { this.x = []; this.done = 0; return []; } // the whole picture changed: a light went on, or the camera was knocked
    const all = this.slide(grey, w, { ...this.box, x: this.side > 0 ? 0 : w - this.box.w }, true), dx = (this.slide(grey, w) - (Math.abs(all) > 0.3 ? all : 0)) * this.side, // the far edge behind him says whether the camera itself shook
      last = this.x.at(-1), dt = last ? Math.max(0.01, t - last.t) : 0.033; // positive is away from him
    const far = 0.8 * this.torso, at = Math.max(-far, Math.min(far, ((last?.at || 0) + dx) * Math.exp(-dt / 1.2))); this.x.push({ t, dx, at, v: dx / dt }); if (this.x.length > 90) this.x.shift(); return this.judge();
  }
  // Did it just gain energy, going away from him? Looks at the speed over about 70 ms each side of a moment.
  judge() {
    const x = this.x, T = this.torso, n = x.length; if (n < 6 || !T) return []; const now = x[n - 1].t, span = Math.max(0.075, ((x[n - 1].t - x[0].t) / (n - 1)) * 1.3);
    const speed = (i, dir) => { let k = i, s = 0; if (dir > 0) { while (k + 1 < n && x[k + 1].t - x[i].t <= span) s += x[++k].dx; return k > i ? s / (x[k].t - x[i].t) : 0; } while (k - 1 >= 0 && x[i].t - x[k - 1].t <= span) s += x[k--].dx; return k < i ? s / (x[i].t - x[k].t) : 0; };
    for (let i = this.done ? x.findIndex((q) => q.t > this.done) : 2; i >= 0 && i < n; i++) { if (now - x[i].t < span * 0.9) break; const a = speed(i, 1), b = speed(i, -1), pull = 4.5 * x[i].at; x[i].gain = a > 0.15 * T ? (Math.hypot(a, pull) - Math.hypot(b, pull)) / T : 0; x[i].before = b / T; x[i].kick = a > 0.05 * T && b < 0 ? (a - b + 20 * x[i].at * span) / T : 0; this.done = x[i].t; }
    const out = [];
    for (let i = 1; i < n - 1; i++) { const q = x[i]; if (q.told || q.gain === undefined || now - q.t < Math.max(0.17, span * 2)) continue; q.told = true;
      const top = (what) => !x.some((o) => o !== q && Math.abs(o.t - q.t) < span * 1.4 && (o[what] || 0) > q[what]), last = this.hits.at(-1), ago = last ? q.t - last.t : 9;
      // Swinging back at him and stopped dead: no speed gained, but that is a jolt only a glove can give.
      const jolt = q.kick > this.rule.jolt && ago < 1.2 && top('kick'); const heard = ago < this.rule.soon && this.thud?.(q.t); if (!jolt && (q.gain < (heard ? this.rule.faint : this.rule.light) || !top('gain'))) continue;
      if (q.before > this.rule.rock && ago > 0.6 && ago < 0.85) continue; // a bag on a stand rocks back upright by itself, already moving
      const e = this.who(q.t, q.gain, jolt, heard); if (e) out.push(e); }
    return out;
  }
  stirred(from, to) { return this.x.some((q) => q.t > from - 0.1 && q.t < to && Math.abs(q.v) > 0.35 * this.torso); }
  rested(t) { const x = this.x.filter((q) => q.t > t - 0.9 && q.t < t - 0.17); return x.length > 3 && x.every((q) => Math.abs(q.v) < 0.35 * this.torso); }
  // Which hand? The glove nearer the bag, the shoulder that came round with it (what the camera sees best), and what the judge made of each arm.
  // Unless they agree it is too close to say, and either will do. On recorded boxers that leaves about 2 in 100 named wrong.
  hand(t) {
    const near = this.arms.filter((a) => a.t > t - 0.17 && a.t < t + 0.14); if (!near.length) return null;
    const T = this.torso, L = Math.max(...near.map((a) => a.L)), R = Math.max(...near.map((a) => a.R)), close = this.arms.filter((a) => Math.abs(a.t - t) < 0.08), rest = mid(this.arms.map((a) => a.turn));
    const visibleReach = (h, peak) => {
      const clear = near.filter(a => !a['hidden'+h]);
      // Require repeated overlap. One bad frame cannot change a verdict.
      if (near.length - clear.length < 2) return peak;
      return Math.max(peak - .35*T, ...clear.map(a => a[h]));
    };
    const said = this.judged.filter((m) => Math.abs(m.t - t) < 0.13), most = (h) => Math.max(0, ...said.map((m) => m[h])), lean = (visibleReach('L',L) - visibleReach('R',R) + this.rule.turn * (close.length ? close.reduce((s, a) => s + a.turn, 0) / close.length - rest : 0)) / T + this.rule.judge * (most('L') - most('R'));
    return { hand: lean > 0 ? 'L' : 'R', t, p: 1, either: Math.abs(lean) < this.rule.even || (most('L') - most('R')) * Math.sign(lean) < this.rule.agree, front: Math.max(L, R) };
  }
  who(t, gain, jolt, heard) {
    const hand = this.hand(t); if (!hand) return null; const gap = ((this.side > 0 ? this.box.x : -(this.box.x + this.box.w)) - hand.front) / this.torso;
    const e = { ...hand, gain, gap }, before = this.hits.length ? t - this.hits.at(-1).t : 9; this.all ??= []; this.all.push(e);
    // A bag at rest that takes off was hit, even if his glove is hidden behind it. Otherwise the lighter the tap, the nearer the glove has to be. A very light one only counts straight after another punch, and a big one even when the tracker lags well behind his glove.
    const soon = before < this.rule.soon; if (before < this.rule.apart || !(heard && soon && gap < this.rule.reach) && !(jolt && gap < this.rule.touch) && !(gain > this.rule.hard && this.rested(t)) && !(gain > this.rule.big && gap < this.rule.wide) && (gap > Math.min(this.rule.reach, gain - (soon ? 0 : 0.18)) || gain < this.rule.gain && !soon)) return null;
    this.hits.push(e); return e;
  }
}
