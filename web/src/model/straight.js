import { torso } from './judge.js';

const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const clamp=x=>Math.max(0,Math.min(1,x));
function arm(body,i,T) {
  const {p,w}=body, s=p[i-4], e=p[i-2], q=p[i];
  const length=dist(s,e)+dist(e,q);
  const scale=w?.[i] ? Math.hypot(...w[11].slice(0,3).map((x,j)=>x-w[23][j])) : 0;
  const z=scale>.1 ? (w[i][2]-w[i-4][2])/scale : 0;
  const x=(q[0]-s[0])/T, y=(q[1]-s[1])/T;
  return {x,y,z,confidence:q[2], elbow:e[2], bend:dist(s,q)/(length||1),
    face:dist(q,p[0])/T, reach:dist(s,q)/T, turn:(p[11][0]-p[12][0])/T,
    fore:(e[0]-s[0])/T, vertical:(e[1]-s[1])/T};
}

// Match a guard, an opening elbow and a return, in that order. The reference
// comes from this repetition, so stepping closer or changing stance is fine.
export class Straight {
  constructor(index, angle) { this.i=index; this.angle=angle; this.phase='guard'; }
  add(t,body) {
    const T=torso(body.p);
    if (!T) return;
    const a=arm(body,this.i,T);
    const high=a.y<.27 && a.y>-.95;
    const tucked=high && a.face<.52 && a.reach<.77 && a.confidence>.25;
    if (!this.base) {
      if (tucked) { this.base=a; this.phase='extend'; }
      return;
    }
    const b=this.base, dx=a.x-b.x, dz=b.z-a.z;
    const forward=Math.max(Math.abs(dx), this.angle==='front'?dz:0);
    const rotation=Math.abs(a.turn-b.turn);
    const elbow=Math.hypot(a.fore-b.fore,a.vertical-b.vertical);
    const sideLine=clamp((a.bend-.64)/.28)*clamp((a.reach-.38)/.32);
    const depthLine=this.angle!=='side' ? clamp((dz-.22)/.42) : 0;
    const shape=.45*Math.max(sideLine,depthLine)+.35*clamp(Math.max(forward,dz*.65)/.48)
      +.20*clamp(Math.max(rotation,elbow)/.24);
    const extended=high && a.confidence>.18 && a.elbow>.2 && shape>=.62 &&
      (sideLine>.36 && Math.abs(dx)>.23 || depthLine>.65 && elbow>.1);
    if (extended) {
      if (!this.peak || t-this.lastOut>.36) { this.start=t; this.count=0; this.peak=null; }
      this.count++; this.lastOut=t; this.returnAt=null;
      if (!this.peak || shape>this.peak.shape) this.peak={shape,t,extension:Math.hypot(dx,a.y-b.y,dz*.5),reach:a.reach,rotation:a.turn-b.turn};
      if (this.count>=2 && t-this.start>=.015) this.phase='return';
      return;
    }
    if (!this.peak) {
      if (tucked && a.bend<.75) this.base=a;
      return;
    }
    if (t-this.lastOut>2) { this.phase='guard'; this.base=this.peak=null; return; }
    if (this.phase!=='return' || !tucked || Math.abs(dx)>.32) { this.returnAt=null; return; }
    this.returnAt ??= t;
    if (t-this.returnAt<.07) return;
    const {shape:score,extension,reach,rotation:turn,t:top}=this.peak;
    return {shape:score,extension,reach,rotation:turn,outward:top-this.start,recovery:this.returnAt-top};
  }
}

// Only during a prompted repetition. A duplicate glove or an abrupt jump to
// the hip is unknown, so show a hollow marker briefly at the last real guard.
// Never feed this display estimate back into measurement or scoring.
export function separateGloves(state,t,p,seen,i) {
  const j=31-i,T=torso(p);
  if (!T) return seen;
  const high=dist(p[j],p[0])<.48*T && p[j][2]>.4;
  const out=dist(p[i],p[i-4])>.55*T && p[i][1]<p[i-4][1]+.28*T;
  if (out) state.outAt=t;
  const overlap=dist(p[i],p[j])<.32*T || dist(seen[i],seen[j])<.26*T;
  if (high && !out && seen[j][2] && dist(seen[j],p[0])<.55*T) {
    state.anchor={t,x:(seen[j][0]-p[0][0])/T,y:(seen[j][1]-p[0][1])/T};
  }
  const a=state.anchor;
  if (!a || t-a.t>1.1 || !(t-state.outAt<.28)) return seen;
  const drop=p[j][1]-p[j-4][1]>.55*T;
  if (!overlap && !drop && seen[j][2]) return seen;
  const result=seen.slice();
  result[j]=[p[0][0]+a.x*T,p[0][1]+a.y*T,0];
  if (!seen[i][2] && p[i][2]>.35) result[i]=p[i];
  return result;
}
