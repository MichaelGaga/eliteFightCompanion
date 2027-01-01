import { torso } from './judge.js';

// Keep the judge's original measurements. Limit jumps between a hidden wrist and a
// single weak detection. A second consistent observation can catch up immediately.
export class Steady {
  apply(t, p, seen) {
    const T = p && torso(p), dt = t - this.t;
    this.t = t;
    if (!T || !seen || !this.prev || !(dt > 0 && dt < .18)) {
      this.prev = seen; this.pending = {}; return seen;
    }
    const out = seen.map(([x,y,q],i) => {
      if (i > 24) return seen[i];
      const [a,b,last] = this.prev[i], d = Math.hypot(x-a,y-b)/T;
      const wrist = i===15 || i===16;
      // A distinct returning glove can move quickly even while pose visibility
      // is recovering. Do not drag it back towards the last hollow marker.
      if (wrist && !last && q && p[i][2] >= .35 && p[i-2][2] >= .35) {
        this.pending[i] = null;
        return seen[i];
      }
      const weak = wrist && (!q || p[i][2]<.5);
      const candidate = this.pending[i];
      const confirmed = candidate && Math.hypot(x-candidate[0],y-candidate[1]) < .28*T;
      this.pending[i] = null;
      let gain = Math.min(1, dt*10 + d*(wrist ? 2.8 : 2));
      if (weak && d>.28 && !confirmed) {
        this.pending[i]=[x,y]; gain = Math.min(gain, dt*4);
      } else if (weak && !q) gain=Math.min(gain,dt*8);
      else if (wrist && (confirmed || q && !last && !weak)) gain=1;
      return [a+(x-a)*gain,b+(y-b)*gain,q];
    });
    this.prev=out;
    return out;
  }
}
