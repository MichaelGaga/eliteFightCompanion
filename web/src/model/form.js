// Is his chin down and his guard up? Not part of the tick: that is about the punches. This is what a coach would shout after them.
// Every length is in torsos, down from a point on his own body, so it holds when he steps nearer or further away.
import { median, torso } from './judge.js';

// chin, hand: how far the nose sits above the shoulders and a glove below the mouth when it is right, until he has shown his own. up, low: how much more than that is wrong.
// home, after: between these seconds after a punch that hand must have been home. fresh: seconds kept.
export const FORM = { chin: 0.27, hand: 0.28, up: 0.055, low: 0.25, sure: 0.7, chinFrom: 0.265, chinTo: 0.28, handFrom: 0.26, handTo: 0.32, after: 0.9, home: 0.35, fresh: 9 };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mid = (p, a, b, k) => (p[a][k] + p[b][k]) / 2, other = (h) => (h === 'L' ? 'R' : 'L');
// The nose above the shoulders. Lifting the chin, or standing up tall, makes it longer.
export const neck = (p, T = torso(p)) => (mid(p, 11, 12, 1) - p[0][1]) / (T || 1);

export class Form {
  constructor() { this.chin = FORM.chin; this.hand = FORM.hand; this.seen = []; this.sizes = []; }
  get line() { return +(this.chin + FORM.up).toFixed(3); }

  // One picture. p: his points as tracked. gloves: the same with each hand where its glove is, and 0 for a hand that cannot be seen.
  see(t, p, gloves) {
    this.sizes.push(torso(p) || 1); if (this.sizes.length > 45) this.sizes.shift(); const T = median(this.sizes), mouth = mid(p, 9, 10, 1), low = (i) => { const g = gloves?.[i] || p[i]; return p[i][2] > FORM.sure && g[2] > 0.4 ? (Math.min(p[i][1], g[1]) - mouth) / T : null; }; // a hand behind his arm is a guess, and a dark glove on a dark chest nearly one: only a hand that both put low is low
    this.seen.push({ t, neck: neck(p, T), L: low(15), R: low(16) }); while (this.seen[0].t < t - FORM.fresh) this.seen.shift();
  }
  over(from, to, key, pick = median) { const l = this.seen.filter((s) => s.t >= from && s.t <= to && s[key] !== null).map((s) => s[key]); return l.length ? pick(l) : null; }

  // He has just held his guard up with his chin down: that is what right looks like on him, within reason.
  learn(t, long) {
    const chin = this.over(t - long, t, 'neck'), hands = ['L', 'R'].map((h) => this.over(t - long, t, h)).filter((x) => x !== null);
    if (chin !== null) this.chin = clamp(chin, FORM.chinFrom, FORM.chinTo); if (hands.length) this.hand = clamp(Math.min(...hands), FORM.handFrom, FORM.handTo);
  }

  // hits: the punches of one combo, as { hand, t }. Answers chin: down or not, guard: up or not, and which hand dropped. null is "could not see".
  judge(hits) {
    if (!hits.length) return { chin: null, guard: null, hand: null };
    const first = hits[0].t, last = hits.at(-1).t, chin = this.over(first - 0.25, last + 0.35, 'neck'), looks = [];
    hits.forEach((e, i) => { const o = other(e.hand), next = hits.slice(i + 1).find((x) => x.hand === e.hand); looks.push([o, this.over(e.t - 0.1, e.t + 0.1, o)]); if (!next || next.t - e.t > FORM.after + 0.2) looks.push([e.hand, this.over(e.t + FORM.home, e.t + FORM.after, e.hand, (l) => Math.min(...l))]); }); // coming home at all is enough: he may rest after that
    const known = looks.filter(([, low]) => low !== null), down = known.filter(([, low]) => low > this.hand + FORM.low);
    return { chin: chin === null ? null : chin <= this.chin + FORM.up, guard: known.length ? !down.length : null, hand: down[0]?.[0] || null, by: { neck: chin === null ? null : +chin.toFixed(3), looks: looks.map(([h, l]) => h + (l === null ? '?' : l.toFixed(2))) } };
  }
}
