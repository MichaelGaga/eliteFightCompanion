// How long are his arms? He stretches them out once and bends them once, and from then on no hand can be further away than that.
// Every length is in torsos (shoulders to hips), so it still holds when he steps nearer to the camera or further back.
import { median, torso } from './judge.js';

const SIDES = { L: [11, 13, 15], R: [12, 14, 16] }, clamp = (x, low, high) => Math.max(low, Math.min(high, x)), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const HOLD = { stretch: 0.9, bend: 0.8, slip: 0.35, most: 22 }; // seconds: to hold each pose, the tracker may blink this long, and then it carries on without

// Each arm in one picture: its two lengths, how straight it is (1 is dead straight), and whether it is held out rather than hanging.
function measure(p) {
  const T = torso(p) || 1;
  return Object.values(SIDES).map((i) => { const [s, e, q] = i.map((n) => p[n]), upper = far(s, e) / T, fore = far(e, q) / T, line = ((e[0] - s[0]) * (q[0] - e[0]) + (e[1] - s[1]) * (q[1] - e[1])) / ((upper * fore * T * T) || 1);
    return { upper, fore, line, reach: far(s, q) / T, out: q[1] < s[1] + T * 0.4, lifted: q[1] < e[1] + T * 0.1, seen: Math.min(e[2], q[2]) > 0.4 }; });
}
export const stretched = (a) => a.seen && a.out && a.line > 0.8 && a.reach > 0.65, bent = (a) => a.seen && a.lifted && a.line < 0.5 && a.reach < 0.65;

export class Arms {
  constructor() { this.size = null; this.start(); }
  start() { this.from = null; this.last = null; this.kept = []; }
  // One picture of him in the pose he was asked for. True once he has held it. Something hidden or turned away only ever looks shorter, so the longer arm is believed.
  hold(pose, t, p) {
    const good = p ? measure(p).map((a) => ((pose === 'stretch' ? stretched : bent)(a) ? a : null)) : [null, null];
    if (!good.some(Boolean)) { if (this.last !== null && t - this.last > HOLD.slip) this.start(); return false; }
    this.from ??= t; this.last = t; this.kept.push(good); if (t - this.from < HOLD[pose] || this.kept.length < 6) return false;
    if (pose === 'bend' && !this.size) return true; // bent arms alone say too little
    const each = [0, 1].map((i) => this.kept.map((g) => g[i]).filter(Boolean)).filter((l) => l.length > this.kept.length * 0.4), long = (k) => Math.max(0, ...each.map((l) => median(l.map((a) => a[k])))), was = this.size;
    this.size = { upper: +clamp(Math.max(was?.upper || 0, long('upper')), 0.4, 0.72).toFixed(3), fore: +clamp(Math.max(was?.fore || 0, long('fore')), 0.34, 0.62).toFixed(3) }; this.start(); return true;
  }
}
