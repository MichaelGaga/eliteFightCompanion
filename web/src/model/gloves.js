// Where are his gloves? The body tracker knows wrists, not gloves, and with his hands up at his face it lets them slide down his chest.
// So this learns what his gloves look like whenever an arm is out straight or up in the air, and then looks for that near each hand.
// A hand it cannot see keeps the place it had against his shoulder, and is marked as unseen.
import { SMALL } from './bag.js';
const ARM = { L: [11, 13, 15], R: [12, 14, 16] }, HANDS = ['L', 'R'], BINS = 1536;
// arm: how long his arms are, once he has stretched and bent them: no glove is ever looked for, or kept, further away than that.
export const GLOVE = { past: 0.28, size: 0.13, straight: 0.9, seen: 0.6, enough: 400, clear: 0.9, there: 0.1, wide: 0.5, fore: 0.12, up: 0.1, from: 0.45, tight: 0.15, hold: 1, slack: 0.12, near: 0.35 }; // lengths are in torsos
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), chop = (x, top) => (x < 0 ? 0 : x > top ? top : x | 0);
const look = (r, g, b) => { const s = r + g + b + 30, v = Math.max(r, g, b); return (chop(((r / s - 0.15) / 0.45) * 16, 15) * 16 + chop(((b / s - 0.15) / 0.45) * 16, 15)) * 6 + chop((Math.sqrt(v) / 16) * 6, 5); };

export class Gloves {
  constructor() { this.on = new Float32Array(BINS); this.off = new Float32Array(BINS); this.odds = new Float32Array(BINS); this.nOn = 0; this.nOff = 0; this.clear = 0; this.now = { L: null, R: null }; this.n = 0; this.face = 0; this.arm = null; this.guard = { L: null, R: null }; this.rest = null; this.kept = { L: null, R: null }; }
  get ready() { return this.nOn > GLOVE.enough && this.clear > GLOVE.clear; }

  // rgba: the small picture, w wide. p: his 33 points in small pixels, with how well each was seen. front: which way he faces, 1 right or -1 left, if known.
  // Answers where each glove is, in small pixels, and whether it could be seen.
  add(rgba, w, h, p, front) {
    if (!p) return this.now; this.face = this.face * 0.95 + Math.sign(p[0][0] - (p[11][0] + p[12][0]) / 2 + (p[31][0] + p[32][0] - p[29][0] - p[30][0]) / 2) * 0.05; front ||= this.face < 0 ? -1 : 1; const T = Math.hypot((p[11][0] + p[12][0] - p[23][0] - p[24][0]) / 2, (p[11][1] + p[12][1] - p[23][1] - p[24][1]) / 2); if (T < 8) return this.now;
    const arm = {}; for (const k of HANDS) { const [s, e, q] = ARM[k].map((i) => p[i]), a = [e[0] - s[0], e[1] - s[1]], b = [q[0] - e[0], q[1] - e[1]], la = Math.hypot(...a) || 1, lb = Math.hypot(...b) || 1; arm[k] = { s, e, q, straight: (a[0] * b[0] + a[1] * b[1]) / (la * lb), glove: [q[0] + (b[0] / lb) * T * GLOVE.past, q[1] + (b[1] / lb) * T * GLOVE.past], up: q[1] < p[0][1] - T * 0.15, sure: Math.min(e[2], q[2]) > GLOVE.seen && lb > T * 0.25 }; }
    if (rgba && ++this.n % 2) this.learn(rgba, w, h, T, arm, p);
    const found = rgba && this.ready ? this.find(rgba, w, h, T, arm, p, front) : {}; // no picture to look in: the gloves are still where they were on his wrists
    for (const k of HANDS) { const f = found[k], q = arm[k].q; if (rgba) this.kept[k] = f ? [(f[0] - q[0]) / T, (f[1] - q[1]) / T] : null; else if (this.kept[k]) found[k] = [q[0] + this.kept[k][0] * T, q[1] + this.kept[k][1] * T]; }
    // A cross hides the other hand behind it, and the tracker sends both to the bag. The shoulder that came round says whose punch it was.
    const reach = (k) => (arm[k].q[0] - arm[k].s[0]) * front / T, turn = ((p[11][0] - p[12][0]) * front) / T; if (this.rest === null || reach('L') < 0.5 && reach('R') < 0.5) this.rest = this.rest === null ? turn : this.rest * 0.97 + turn * 0.03;
    const lean = turn - this.rest, hidden = Math.min(reach('L'), reach('R')) > 0.5 && far(arm.L.q, arm.R.q) < T * 0.3 && Math.abs(lean) > 0.12 ? (lean < 0 ? 'L' : 'R') : null;
    for (const k of HANDS) {
      const A = arm[k], out = A.straight > 0.4 && far(A.s, A.q) > T * 0.55, was = this.now[k]; let at = found[k], seen = true;
      // Colour alone cannot identify which glove we see. Never teach the resting
      // position from a lost arm, or follow the other glove through a cross.
      const other = arm[k === 'L' ? 'R' : 'L'];
      const lost = A.q[2] < .3 && A.e[2] < .35;
      const merged = A.q[2] < .55 && other.q[2] > A.q[2] + .3 &&
        (far(A.q,other.q) < .32*T || (at && far(at,other.glove) < .22*T));
      if (k === hidden || lost || merged) { at = null; this.kept[k] = null; } else if (!at) { at = out ? [A.q[0] * 0.5 + A.glove[0] * 0.5, A.q[1] * 0.5 + A.glove[1] * 0.5] : A.q[2] > GLOVE.seen ? A.q : null; }
      if (!at) { seen = false; const from = this.guard[k] || was?.from; at = from ? [A.s[0] + from[0] * T, A.s[1] + from[1] * T] : A.q; }
      const quick = was ? Math.min(1, Math.max(0.35, far(at, was.at) / (T * 0.5))) : 1, x = was ? was.at[0] + (at[0] - was.at[0]) * quick : at[0], y = was ? was.at[1] + (at[1] - was.at[1]) * quick : at[1]; // steady when still, instant when he punches
      if (seen && Math.abs(x - A.s[0]) < T * 0.55) { const g = [(x - A.s[0]) / T, (y - A.s[1]) / T], o = this.guard[k]; this.guard[k] = o ? [o[0] * 0.8 + g[0] * 0.2, o[1] * 0.8 + g[1] * 0.2] : g; } // where this hand rests
      this.now[k] = { at: [x, y], seen, from: seen ? [(x - A.s[0]) / T, (y - A.s[1]) / T] : was?.from || [(x - A.s[0]) / T, (y - A.s[1]) / T] };
    }
    return this.now;
  }

  learn(rgba, w, h, T, arm, p) {
    // Never from a punch: out there the glove is on the bag, and it would learn the bag.
    const good = HANDS.filter((k) => arm[k].sure && Math.abs(arm[k].q[1] - arm[k].e[1]) > Math.abs(arm[k].q[0] - arm[k].e[0]) * 1.2 && (arm[k].straight > GLOVE.straight || arm[k].up && arm[k].straight > 0.5)); if (!good.length) return;
    const r = T * GLOVE.size, cx = (p[11][0] + p[12][0]) / 2, y0 = Math.max(0, Math.round((p[11][1] + p[12][1]) / 2 - T)), y1 = Math.min(h, Math.round((p[23][1] + p[24][1]) / 2 + T * 0.4)), x0 = Math.max(0, Math.round(cx - T * 1.8)), x1 = Math.min(w, Math.round(cx + T * 1.8)); let sum = 0, n = 0;
    for (const k of good) { const [gx, gy] = arm[k].glove; for (let y = Math.max(0, Math.round(gy - r)); y < Math.min(h, gy + r); y++) for (let x = Math.max(0, Math.round(gx - r)); x < Math.min(w, gx + r); x++) { const i = (y * w + x) * 4; if (!rgba[i + 3] || Math.hypot(x - gx, y - gy) > r) continue; const b = look(rgba[i], rgba[i + 1], rgba[i + 2]); sum += this.odds[b]; n++; this.on[b]++; this.nOn++; } }
    for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) { const i = (y * w + x) * 4; if (!rgba[i + 3] || HANDS.some((k) => far([x, y], arm[k].glove) < T * 0.4 || far([x, y], arm[k].q) < T * 0.3)) continue; this.off[look(rgba[i], rgba[i + 1], rgba[i + 2])]++; this.nOff++; }
    if (this.nOn > 20000) for (const l of [this.on, this.off]) for (let i = 0; i < BINS; i++) l[i] *= 0.5; // the light changes through a round
    if (this.nOn > 20000) { this.nOn *= 0.5; this.nOff *= 0.5; }
    if (n) this.clear = this.clear * 0.9 + (sum / n) * 0.1; // how well do gloves stand out from everything around him?
    if (this.n % 6 < 2) for (let i = 0; i < BINS; i++) this.odds[i] = Math.max(-2, Math.min(3, Math.log((this.on[i] + 0.3) / (this.nOn + 1)) - Math.log((this.off[i] + 0.3) / (this.nOff + 1))));
  }

  find(rgba, w, h, T, arm, p, front) {
    const x0 = Math.max(0, Math.round(Math.min(p[11][0], p[12][0]) - T * 1.2)), x1 = Math.min(w, Math.round(Math.max(p[11][0], p[12][0]) + T * 1.2)), y0 = Math.max(0, Math.round(Math.min(p[11][1], p[12][1]) - T * 1.3)), y1 = Math.min(h, Math.round(Math.max(p[23][1], p[24][1]) + T * 0.5)), W = x1 - x0, H = y1 - y0; if (W < 8 || H < 8) return {};
    const add = new Float32Array((W + 1) * (H + 1)); // running totals, so any box can be summed at once
    for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { const i = ((y + y0) * w + x + x0) * 4; row += rgba[i + 3] ? this.odds[look(rgba[i], rgba[i + 1], rgba[i + 2])] : 0; add[(y + 1) * (W + 1) + x + 1] = add[y * (W + 1) + x + 1] + row; } }
    const r = Math.max(2, Math.round(T * 0.13)), box = (x, y) => { const a = Math.max(0, x - r), b = Math.min(W, x + r + 1), c = Math.max(0, y - r), d = Math.min(H, y + r + 1); return (add[d * (W + 1) + b] - add[c * (W + 1) + b] - add[d * (W + 1) + a] + add[c * (W + 1) + a]) / ((2 * r + 1) ** 2); };
    const out = {}, mid = [(p[11][0] + p[12][0]) / 2, (p[11][1] + p[12][1]) / 2];
    for (const k of HANDS) {
      // Hands up: the tracker is too low, so look higher and wider. Arm going out or hanging down: the tracker knows better, so stay close to it.
      const A = arm[k], open = Math.max(0, Math.min(1, (far(A.s, A.q) / T - GLOVE.from) / 0.25)), mix = (a, b) => a + (b - a) * open, want = [mix(A.q[0] + front * T * GLOVE.fore, A.glove[0]), mix(A.q[1] - T * GLOVE.up, A.glove[1])], wide = T * mix(GLOVE.wide, GLOVE.tight), floor = open > 0.5 ? 1e9 : Math.max(A.e[1], A.q[1]) + T * 0.05; const reach = this.arm && this.arm.upper + this.arm.fore + GLOVE.past, hand = this.arm && this.arm.fore + GLOVE.past * 0.8, sure = Math.max(0, Math.min(1, (A.e[2] - 0.3) / 0.4)); let best = GLOVE.there;
      for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { const X = x + x0, Y = y + y0; if (Y > floor || open < 0.5 && (X - mid[0]) * front < -T * 0.1) continue; const d = Math.hypot(X - want[0], Y - want[1]) / wide; if (d > 1.6) continue; let v = box(x, y) - d * d; if (this.arm) { // no arm is longer than his, and a glove hangs off the end of a forearm
        const s = Math.hypot(X - A.s[0], Y - A.s[1]) / T - reach, f = Math.hypot(X - A.e[0], Y - A.e[1]) / T, off = f > hand ? f - hand : f < hand * GLOVE.near ? hand * GLOVE.near - f : 0; if (s > 0) v -= (s / GLOVE.slack) ** 2; v -= GLOVE.hold * sure * (off / GLOVE.slack) ** 2; } if (v > best) { best = v; out[k] = [X, Y]; } }
    }
    // Gloves together in front of his face look like one: keep them side by side, the one nearer the bag in front.
    if (out.L && out.R && far(out.L, out.R) < T * 0.22) { const m = [(out.L[0] + out.R[0]) / 2, (out.L[1] + out.R[1]) / 2], first = (arm.L.q[0] - arm.R.q[0]) * front > 0 ? 'L' : 'R'; for (const k of HANDS) out[k] = [m[0] + front * T * (k === first ? 0.11 : -0.11), m[1]]; }
    return out;
  }
}

// The points to draw: his body as tracked, with each hand moved to where its glove is. An unseen hand gets 0 for how well it was seen.
export function dressed(gloves, small, p, W, H, front) {
  if (!p) return null; const { width: w, height: h, rgba } = small || { width: SMALL, height: (SMALL * H) / W }, now = gloves.add(rgba, w, h, p.map((q) => [(q[0] * w) / W, (q[1] * h) / H, q[2]]), front), out = p.slice();
  for (const [i, k] of [[15, 'L'], [16, 'R']]) if (now[k]) out[i] = [(now[k].at[0] * W) / w, (now[k].at[1] * H) / h, now[k].seen ? 1 : 0];
  return out;
}
