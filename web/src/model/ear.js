// Listens for the thud of a punch. It is given loudness only, 200 times a second: the room low and high, and the app's own voice and bell low and high.
// It earns its say: until the thuds line up with punches the camera is sure of, at one steady delay, it is ignored.
// So a noisy gym, a quiet bag or no microphone at all leaves everything as it was.
export const EAR = { loud: 5, jump: 3, apart: 0.09, own: 2, fit: 0.065, least: 5, share: 0.65, more: 0.45, few: 6 };
const FLOOR = 1e-9, mean = (l) => l.reduce((a, b) => a + b, 0) / (l.length || 1), part = (list, q) => { const s = [...list].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * q))]; };

export class Ear {
  constructor() { this.spikes = []; this.known = []; this.quiet = null; this.env = [0, 0]; this.echo = [[], []]; this.link = [0, 0]; this.near = [[], []]; this.delay = 0.08; this.led = false; this.share = 0; this.n = 0; this.with = []; this.all = []; }
  get trusted() { return this.share >= EAR.share; }
  // Good enough to go by without the bag: thuds come with an arm going out far more often than chance would have it.
  get leads() { return this.led; }
  // Was an arm going out? Asked at every thud, and all the time. Footsteps are fainter than punches: what a punch sounds like is learned from the ones with an arm.
  punchy(s) { return s.loud > 0.35 * (this.level || 0); }
  thud(arm, loud) { if (arm) this.level = this.level ? this.level * 0.85 + loud * 0.15 : loud;  this.with.push(arm ? 1 : 0); if (this.with.length > 24) this.with.shift(); const n = this.with.length, more = mean(this.with) - mean(this.all); this.led = n >= EAR.few && more >= (this.led ? 0.15 : 0.2 + 0.6 / Math.sqrt(n)); }
  any(arm) { this.all.push(arm ? 1 : 0); if (this.all.length > 200) this.all.shift(); }

  // One 5 ms slice. room and own: [low, high], as energy.
  add(t, room, own) {
    this.t = t; this.quiet ??= room.map((e) => e + FLOOR); let best = 0; this.n++;
    for (const k of [0, 1]) {
      const e = room[k] + FLOOR, q = this.quiet; q[k] *= e < q[k] ? 0.97 : 1; if (e > q[k]) q[k] += (Math.min(e, q[k] * 4) - q[k]) * 0.004; q[k] = Math.max(q[k], FLOOR);
      this.env[k] = Math.max(own[k], this.env[k] * 0.982); // its own voice hangs in the room for a moment, and gets to the microphone a little late
      if (this.env[k] > 1e-7) { const l = this.echo[k]; l.push(Math.max(0, e - q[k]) / this.env[k]); if (l.length > 1500) l.shift(); if (this.n % 40 === 0 && l.length > 60) this.link[k] = part(l, 0.93); }
      const past = this.near[k], mean = past.length ? past.reduce((a, b) => a + b, 0) / past.length : e; past.push(e); if (past.length > 7) past.shift();
      const over = e / (q[k] * EAR.loud + this.link[k] * this.env[k] * EAR.own + FLOOR * 10); if (e > mean * EAR.jump && over > best) best = over;
    }
    const last = this.spikes.at(-1); if (best <= 1) return;
    if (last && t - last.t < EAR.apart) { if (best > last.loud) last.loud = best; return; } // still the same thud
    this.spikes.push({ t, loud: best }); while (this.spikes[0].t < t - 30) this.spikes.shift();
  }

  // The thud that goes with a moment the camera saw, or null.
  at(t, wide = EAR.fit * 1.6) { let best = null; for (const s of this.spikes) { const d = Math.abs(s.t - t - this.delay); if (d <= wide && (!best || d < Math.abs(best.t - t - this.delay))) best = s; } return best; }

  // The camera is sure of this punch. Does a thud go with it, and always equally late?
  learn(t) {
    this.known.push(t); if (this.known.length > 14) this.known.shift(); const K = this.known; if (K.length < EAR.least) return;
    const gaps = K.map((k) => this.spikes.filter((s) => Math.abs(s.t - k) < 0.35).map((s) => s.t - k)), from = this.spikes[0]?.t ?? 0, rate = this.spikes.length / Math.max(3, this.t - from); let best = { n: 0 };
    for (const d of gaps.flat()) { const near = gaps.map((g) => g.filter((x) => Math.abs(x - d) <= EAR.fit)).filter((g) => g.length); if (near.length > best.n) best = { n: near.length, d: part(near.map((g) => g.reduce((a, b) => (Math.abs(b - d) < Math.abs(a - d) ? b : a))), 0.5) }; }
    const share = best.n / K.length; this.share = share - rate * EAR.fit * 2 >= EAR.more ? share : Math.min(share, EAR.share - 0.01); // a room full of noises lines up with anything
    if (this.trusted) this.delay = best.d;
  }
}
