// The judge: tells from the tracked body points whether a hand just punched. taught.json was learned from recorded boxers, with these same sums.
// Points: 33 per picture from MediaPipe, p = [x, y, seen] in picture sizes, w = [x, y, z] in metres.
export const ARMS = { L: [11, 13, 15], R: [12, 14, 16] };
const other = (h) => (h === 'L' ? 'R' : 'L');
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const torso = (p) => far(mid(p[11], p[12]), mid(p[23], p[24]));
export const median = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };

function run(net, x) {
  let v = x;
  net.forEach((layer, n) => {
    const out = new Float32Array(layer.n);
    for (let j = 0; j < layer.n; j++) { let s = layer.b[j]; const o = j * v.length; for (let i = 0; i < v.length; i++) s += layer.w[o + i] * v[i]; out[j] = n < net.length - 1 ? Math.max(0, s) : 1 / (1 + Math.exp(-s)); }
    v = out;
  });
  return v[0];
}

export class Judge {
  // bag: which side of the picture the bag is on, -1 left or 1 right
  constructor(taught, bag) { this.k = { ...taught, mu: Float32Array.from(taught.mu), sd: Float32Array.from(taught.sd), nets: taught.nets.map((n) => n.map((l) => ({ n: l.n, w: Float32Array.from(l.w), b: l.b }))) }; this.bag = bag; this.reset(); }
  reset() { this.pics = []; this.next = null; this.q = []; this.sizes = []; }

  // Give it each picture as it comes. It answers with the moments it has now settled: [{ t, L, R }], 0 to 1 per hand.
  add(t, p, w) {
    const last = this.pics.at(-1); if (last && t <= last.t) return [];
    if (last && t - last.t > 0.5) { this.pics = []; this.next = null; } // he was out of view, so start again
    this.sizes.push(torso(p)); if (this.sizes.length > 90) this.sizes.shift();
    const c = mid(p[11], p[12]), cw = [0, 1, 2].map((i) => (w[11][i] + w[12][i]) / 2), pic = { t, seen: p.map((q) => q[2]) };
    for (const h of ['L', 'R']) for (const j of ARMS[h]) { pic['p' + j] = [(p[j][0] - c[0]) * this.bag, p[j][1] - c[1]]; pic['w' + j] = [(w[j][0] - cw[0]) * this.bag, w[j][1] - cw[1], w[j][2] - cw[2]]; }
    this.pics.push(pic); while (this.pics.length > 2 && this.pics[1].t < t - 1) this.pics.shift();
    const { step, ahead } = this.k, out = []; if (this.next === null) this.next = this.pics[0].t;
    const scale = 0.5 / Math.max(1e-6, median(this.sizes));
    for (; this.next + ahead * step <= t; this.next += step) out.push({ t: this.next, L: this.one('L', this.next, scale), R: this.one('R', this.next, scale) });
    return out;
  }
  at(t) { // the pictures either side of a moment, and how far between them it falls
    const P = this.pics; if (t <= P[0].t) return [P[0], P[0], 0];
    let i = P.length - 1; while (i > 0 && P[i - 1].t > t) i--; if (i === 0) return [P[0], P[0], 0];
    const a = P[i - 1], b = P[i]; return [a, b, Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)))];
  }
  one(h, t, scale) {
    const { back, ahead, step, mu, sd, nets } = this.k, [a, b, c] = ARMS[h], [a2, b2, c2] = ARMS[other(h)], x = new Float32Array(mu.length); let n = 0;
    const read = (m, f) => m[0] === m[1] ? f(m[0]) : f(m[0]) * (1 - m[2]) + f(m[1]) * m[2];
    for (let k = -back; k <= ahead; k++) {
      const m = this.at(t + k * step);
      for (const j of [c, b, a, c2, b2]) for (const i of [0, 1]) x[n++] = read(m, (q) => q['p' + j][i]) * scale;
      for (const j of [c, b]) for (const i of [0, 1, 2]) x[n++] = read(m, (q) => q['w' + j][i]);
      x[n++] = read(m, (q) => far(q['p' + c], q['p' + a])) * scale; x[n++] = read(m, (q) => far(q['p' + c2], q['p' + a2])) * scale;
    }
    x[n++] = (h === 'L') === (this.bag < 0) ? 1 : 0; const now = this.at(t); x[n++] = read(now, (q) => q.seen[c]); x[n++] = read(now, (q) => q.seen[b]);
    for (let i = 0; i < n; i++) x[i] = (x[i] - mu[i]) / sd[i];
    return nets.reduce((s, net) => s + run(net, x), 0) / nets.length;
  }
}

// Turns the judge's moments into punches: a hand's peak, told a moment after it has passed.
export class Punches {
  constructor(least = 0.2) { this.least = least; this.last = []; this.told = { L: -1, R: -1 }; }
  add(m) {
    this.last.push(m); if (this.last.length > 5) this.last.shift(); if (this.last.length < 5) return [];
    const S = this.last, sm = (h, i) => (S[i - 1][h] + 2 * S[i][h] + S[i + 1][h]) / 4, out = [];
    for (const h of ['L', 'R']) { const v = sm(h, 2); if (v >= this.least && v >= sm(h, 1) && v > sm(h, 3) && S[2].t - this.told[h] > 0.15) { this.told[h] = S[2].t; out.push({ t: S[2].t, hand: h, p: v }); } }
    return out.sort((a, b) => a.t - b.t);
  }
}

// One call: did the hands do what was asked, in order? hands: like ['L', 'R', 'L']. Give it every punch from the call onwards.
// The camera loses about one punch in ten in a fast combo, so from three punches up one may go unseen. It still ticks, and says which.
export const RULES = { sure: 0.2, next: 0.15, wrong: 0.6, skip: 0.3, clear: 0.5 };
export class Verdict {
  // lead: his lead hand. arms: true while only his arms can say what he threw, not the bag.
  constructor(hands, sure = { L: RULES.sure, R: RULES.sure }, lead = null, rules = RULES) { Object.assign(this, { hands, sure, lead, rules }); this.hits = hands.map(() => false); this.n = 0; this.last = -9; this.done = null; this.arms = false; this.near = false; this.all = []; }
  get missed() { return this.hits.slice(0, this.n).filter((x) => !x).length; }
  need(i) { return i ? Math.min(this.sure[this.hands[i]], this.rules.next) : this.sure[this.hands[i]]; } // mid combo, a fainter one will do
  add(punch) {
    if (this.done) return this.done;
    const { hands, n, rules } = this; if (punch.t - this.last <= 0.08) return null;
    this.all.push(punch); if (this.arms) return this.read();
    if (punch.either) this.land(n, punch); // it landed, but which hand is too close to say: he gets the benefit of the doubt
    else if (punch.hand === hands[n]) { if (punch.p >= this.need(n)) this.land(n, punch); }
    else if (hands.length > 2 && !this.missed && punch.hand === hands[n + 1] && punch.p >= rules.skip) this.land(n + 1, punch);
    else if (!n && hands.length < 3 && punch.p >= rules.wrong) this.done = { ok: false, why: 'hand', at: punch.t };
    return this.done;
  }
  land(i, punch) { this.hits[i] = true; this.n = i + 1; this.last = punch.t; if (this.n === this.hands.length) this.done = { ok: true, why: this.missed ? 'near' : 'clean', at: punch.t }; }
  // Going by his arms alone. A lead hand that paws at the bag to find the distance looks like a jab, so one too many of those is no mistake. And nothing is wrong until he has had his time.
  read() {
    const walk = (want) => { // the call, one after the other, with whatever else came in between
      let i = 0, extra = 0, at = null, was = null; const got = []; for (const e of this.all) { const twice = was && was.hand === e.hand && e.t - was.t < 0.35; was = e; if (i < want.length && (e.either || e.hand === this.hands[want[i]]) && e.p >= this.need(want[i])) { got.push(want[i++]); at = e.t; } else if (!e.either && !twice && e.p >= this.rules.clear) extra += e.hand === this.lead ? 1 : 100; } return { got, extra, at };
    };
    const every = this.hands.map((_, i) => i), full = walk(every); this.last = this.all.at(-1).t; this.hits = every.map((i) => full.got.includes(i)); this.n = full.got.length; this.near = false;
    if (full.got.length === every.length && full.extra < 100) return (this.done = { ok: true, why: 'clean', at: full.at });
    if (every.length > 2) for (const skip of every) { const want = every.filter((i) => i !== skip), one = walk(want); if (one.got.length === want.length) { this.near = true; this.crowded = one.extra > 0; this.hits = every.map((i) => i !== skip); this.n = every.length; break; } } // one short: wait a moment in case he is not done, or threw them in another order
    return null;
  }
  over() {
    if (this.done) return this.done;
    const lost = this.hits.filter((x) => !x).length, first = this.all.find((e) => !e.either && e.p >= this.rules.wrong);
    if (this.arms && this.near) return (this.done = this.crowded ? { ok: false, why: 'order', at: this.last } : { ok: true, why: 'near', at: this.last });
    if (this.arms && this.hands.length < 3 && first && first.hand !== this.hands[0]) return (this.done = { ok: false, why: 'hand', at: first.t });
    return (this.done = lost === 1 && this.hands.length > 2 ? { ok: true, why: 'near', at: this.last } : { ok: false, why: lost < this.hands.length ? 'half' : 'none', at: null });
  }
}
