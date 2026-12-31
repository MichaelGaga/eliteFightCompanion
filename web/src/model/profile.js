import { median, torso } from './judge.js';
import { Arms } from './arms.js';
import { PUNCH } from './calls.js';
import { Form } from './form.js';

export const angles = { side: 'Side', diagonal: '45°', front: 'Front' };
const key = angle => 'fighter.v1.' + angle;
export function readProfile(angle) {
  try {
    const p = JSON.parse(localStorage.getItem(key(angle)));
    return p?.angle===angle && p.arm?.upper && p.arm.fore && p.guard?.L && p.guard.R &&
      Object.keys(PUNCH).every(k=>['slow','normal'].every(speed=>Number.isFinite(p.motion?.[k]?.[speed]?.recovery))) ? p : null;
  } catch { return null; }
}
export function forget(angle) { localStorage.removeItem(key(angle)); }

const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const offset = (p,i,T) => [(p[i][0]-p[i-4][0])/T,(p[i][1]-p[i-4][1])/T];
// Depth is essential when a straight punch travels towards the lens.
function depth(body,i) {
  const w=body.w;
  if (!w?.[i]) return 0;
  const scale=Math.hypot(...w[11].slice(0,3).map((x,j)=>x-w[23][j]));
  return scale>.1 ? (w[i][2]-w[i-4][2])/scale : 0;
}
const moves = Object.keys(PUNCH).flatMap(k => ['slow','normal'].map(speed => ({ k, speed })));
export function light(small) {
  if (!small?.data?.length) return null;
  let sum = 0, n = 0;
  for (let i=0; i<small.data.length; i+=19) { sum+=small.data[i]; n++; }
  return sum/n;
}

// All measurements are relative to torso length. Only the summaries stay on disk.
export class Calibration {
  constructor(angle, lead, camera, say) {
    this.profile = { angle, lead, camera, motion: {} };
    this.say = say;
    this.arms = new Arms();
    this.form = new Form();
    this.step = -2;
    this.retry();
  }
  retry() {
    this.samples = []; this.arms.start(); this.peak = null; this.home = null;
    this.away=0; this.started = null; this.warn = ''; this.last = null;
  }
  advance(t) {
    this.step++; this.retry(); this.after = t + .55;
    if (this.step < moves.length) this.say(this.step < 0 ? 'bend' : moves[this.step].k);
  }
  get instruction() {
    if (this.step === -2) return ['Face the camera', 'Stretch both arms out to the sides at shoulder height. Hold for a second.'];
    if (this.step === -1) return [angles[this.profile.angle]+' view', 'Take your stance. Hold both gloves by your chin, slightly apart.'];
    if (!moves[this.step]) return ['Profile ready', 'Save these measurements, then start a round with the bag to your side.'];
    const {k,speed} = moves[this.step];
    return [PUNCH[k].number + ' · ' + PUNCH[k].name, (speed === 'slow' ? 'One slow punch' : 'One at normal speed') + ' from guard, then return to guard.'];
  }
  add(t, body) {
    if (this.step >= moves.length) return;
    if (t < this.after) { this.warn='Get ready…'; return; }
    const p=body?.p, T=p && torso(p), profile=this.profile;
    if (this.last != null && t-this.last > .45) this.retry();
    if (!T || ![11,12,23,24].every(i=>p[i][2]>.5)) { this.warn='Step back until both shoulders and hips are visible.'; return; }
    this.last=t;
    this.warn='';
    if (this.step === -2) {
      if (![13,14,15,16].every(i=>p[i][2]>.45) || [15,16].some(i=>Math.abs(p[i][1]-p[i-4][1])>.38*T)) {
        this.arms.start(); this.warn='Keep both elbows and wrists visible at shoulder height.'; return;
      }
      if (!this.arms.hold('stretch',t,p)) return;
      profile.arm=this.arms.size; profile.shoulders=distance(p[11],p[12])/T;
      return this.advance(t);
    }
    const turn=(p[11][0]-p[12][0])/T;
    if (this.step === -1) {
      if ([15,16].some(i=>p[i][2]<.4 || p[i][1]>p[i-4][1]+.22*T)) {
        this.samples=[]; this.warn='Separate your gloves so the camera can see both wrists.'; return;
      }
      this.form.see(t,p);
      this.samples.push({t,turn,zL:depth(body,15),zR:depth(body,16),L:offset(p,15,T),R:offset(p,16,T)});
      if (t-this.samples[0].t<1 || this.samples.length<8) return;
      this.form.learn(t,1);
      profile.guard=Object.fromEntries(['L','R'].map(h=>[h,[0,1].map(i=>median(this.samples.map(x=>x[h][i])))]));
      profile.depth={L:median(this.samples.map(x=>x.zL)),R:median(this.samples.map(x=>x.zR))};
      profile.turn=median(this.samples.map(x=>x.turn));
      profile.chin=this.form.chin; profile.hand=this.form.hand;
      return this.advance(t);
    }
    const {k,speed}=moves[this.step], left=(PUNCH[k].hand==='lead')===(profile.lead==='L');
    const i=left?15:16, hand=left?'L':'R', wrist=offset(p,i,T);
    if (p[i][2]<.35) { this.warn='Show the punching wrist. Adjust the camera if it stays hidden.'; return; }
    const d=Math.hypot(distance(wrist,profile.guard[hand]),depth(body,i)-profile.depth[hand]);
    if (this.home===null) {
      if (d<.32) this.home=t;
      else this.warn='Return both gloves to your starting guard.';
      return;
    }
    if (this.started===null && d>.22) this.started=t;
    if (this.started===null) return;
    if (t-this.started>4) { this.retry(); this.warn='Try again from guard.'; return; }
    if (d>.3) this.away++;
    if (!this.peak || d>this.peak.d) this.peak={d,t,reach:distance(p[i],p[i-4])/T,rotation:turn-profile.turn};
    if (d>.26 || t-this.started<.12) return;
    if (this.peak.d<.38 || this.away<2) { this.retry(); this.warn='Repeat the punch from guard.'; return; }
    profile.motion[k] ??= {};
    profile.motion[k][speed]={extension:this.peak.d,reach:this.peak.reach,rotation:this.peak.rotation,
      outward:this.peak.t-this.started,recovery:t-this.peak.t};
    this.advance(t);
  }
  save() {
    if (this.step!==moves.length) return false;
    localStorage.setItem(key(this.profile.angle),JSON.stringify({...this.profile,date:Date.now()}));
    return true;
  }
}
