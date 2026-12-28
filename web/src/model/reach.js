// A punch has to get to the bag. A feint, a hand going up to guard or an arm measuring the distance all stop short of it.
// Where his fist ends up when he lands is learned from the three jabs and three crosses, and kept up to date through the round.
import { torso } from './judge.js';
export const REACH = { short: 0.13, bent: 0.5, rise: 0.08, same: 0.24, wait: 0.27, faint: 0.42, agree: 3, share: 0.4, lately: 20 }; // lengths are in torsos, times in seconds

export class Reach {
  constructor(side) { this.side = side; this.seen = []; this.land = []; this.short = []; this.wait = []; this.sure = []; this.last = { t: -9 }; }
  // Every picture: how far towards the bag is each hand?
  see(t, p) { this.size = this.size ? this.size * 0.97 + torso(p) * 0.03 : torso(p); const L = p[15][0] * this.side, R = p[16][0] * this.side; this.seen.push({ t, L, R, x: Math.max(L, R) }); while (this.seen[0].t < t - 1.5) this.seen.shift(); }
  out(from, to, what = 'x') { return this.seen.filter((o) => o.t >= from && o.t <= to).map((o) => o[what]); }
  // hits: what the judge made of each arm. A cross pulls both hands along, so what comes together is one punch.
  add(hits) { for (const e of hits) { const w = this.wait.at(-1); if (w && e.t - w.t < REACH.same) { if (e.p > w.p) Object.assign(w, e); } else if (e.t - this.last.t > REACH.same || e.p > this.last.p) this.wait.push({ ...e }); } }
  // The punches that got there, a moment later. straight: only jabs and crosses are expected now; a hook or an uppercut lands with a bent arm.
  // hand: asks which hand it was.
  got(t, straight, hand) {
    const out = [];
    while (this.wait.length && this.wait[0].t < t - (this.wait[0].p >= 0.5 ? REACH.wait : REACH.faint)) { // a faint one may be the other hand being pulled along: see what comes with it
      const e = this.wait.shift(), x = Math.max(...this.out(e.t - 0.14, e.t + 0.14)), T = this.size, near = [...this.land].sort((a, b) => a - b), line = near.length > 2 ? near[near.length >> 3] - (straight ? REACH.short : REACH.bent) * T : -Infinity; // measured from his shortest few, so a tracker that loses his gloves gets more room
      const own = this.out(Math.max(e.t - 0.5, this.last.t + (e.hand === this.last.hand ? 0.05 : -0.1)), e.t, e.hand), top = Math.max(...this.out(e.t - 0.14, e.t + 0.14, e.hand)); if (top - Math.min(...own) < REACH.rise * T) continue; // on its way back, not out
      if (x < line) { if (e.p >= 0.6 && this.short.push(x) > 4) { this.land = this.short; this.short = []; } continue; } // always short of it? Then he or the bag has moved
      this.last = e; if (e.p >= 0.5) { this.short = []; this.land.push(x); if (this.land.length > 12) this.land.shift(); this.sure.push(e.t); }
      out.push({ ...(hand(e.t) || e), t: e.t, p: e.p });
    }
    return out;
  }
  // Does the bag feel what his arms are doing? A heavy one on a stand hardly moves when he goes easy, and then it has no say.
  // felt: when it felt a hit. since: when it was found.
  agree(t, felt, since) {
    const from = Math.max(since, t - REACH.lately); this.sure = this.sure.filter((x) => x > t - REACH.lately); const n = felt.filter((x) => x > from - 0.3).length;
    return n >= REACH.agree && n >= REACH.share * this.sure.filter((x) => x > from).length;
  }
}
