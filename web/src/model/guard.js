import { torso } from './judge.js';

// A camera can measure proximity, not physical contact. Ignore predicted
// positions when a glove disappears behind the other arm.
export function guardState(p, gloves, indices = [15,16]) {
  if (!p || p[0][2] < .5 || !(torso(p) > 0)) return 'hidden';
  const size = torso(p);
  const x = (p[0][0] + p[7][0] + p[8][0]) / 3;
  const y = (p[9][1] + p[10][1]) / 2;
  const near = (point,limit) => Math.hypot(point[0]-x, point[1]-y) <= limit*size;
  let hidden = false;
  for (const i of indices) {
    const g = gloves?.[i] ?? p[i];
    if (!(g[2] > .4)) {
      // If colour tracking drops out, require independent wrist AND finger evidence.
      const finger=p[i+4];
      if (p[i][2]>.45 && finger?.[2]>.45 && near(p[i],.5) && near(finger,.39)) continue;
      hidden = true; continue;
    }
    if (!near(g,.46)) return 'down';
  }
  return hidden ? 'hidden' : 'ready';
}

export class Guard {
  observe(t, p, gloves) {
    this.hands = [15,16].map(i=>guardState(p,gloves,[i]));
    this.state = this.hands.includes('down') ? 'down' : this.hands.includes('hidden') ? 'hidden' : 'ready';
    if (this.state !== 'ready' || t - this.last > .2) this.since = null;
    if (this.state === 'ready') this.since ??= t;
    this.last = t;
  }
  ready(t) {
    return this.since != null && t - this.last < .15 && t - this.since >= .12;
  }
}
