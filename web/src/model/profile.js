import { Straight, separateGloves } from './straight.js';
import prompts from './calibration.json' with { type: 'json' };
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
  constructor(angle, lead, camera, say, beep=()=>{}) {
    this.profile = { angle, lead, camera, motion: {} };
    this.say = say;
    this.beep = beep;
    this.pending = true;
    this.saved = false;
    this.arms = new Arms();
    this.form = new Form();
    this.step = -2;
    this.retry();
  }
  retry() {
    this.low=0; this.straight=null; this.anchor=null; this.outAt=null; this.samples = []; this.arms.start(); this.peak = null; this.home = null;
    this.away=0; this.started = null; this.warn = ''; this.last = null;
  }
  advance(t) {
    this.step++;
    this.retry();
    if (this.complete) { this.save(); return; }
    this.prompt(t);
  }
  get complete() { return this.step === moves.length; }
  repeat() { this.retry(); this.pending = true; }
  prompt(t) {
    const move=moves[this.step];
    const line=this.step===-2 ? 'cal-start' : this.step===-1 ? 'cal-'+this.profile.angle : 'cal-'+move.speed+'-'+move.k;
    this.after=t+(this.say(line)||0)+.2;
    this.straight=null; this.home=null; this.pending=false;
    this.issue=null;
    this.beepDue=!!move;
    this.remind=this.after+8;
  }
  correction(t,line) {
    this.retry();
    this.after=t+(this.say(line)||0)+.25;
    this.pending=true;
    this.issue=null;
  }
  get target() {
    const move=moves[this.step];
    if (!move) return null;
    return (PUNCH[move.k].hand==='lead')===(this.profile.lead==='L') ? 15 : 16;
  }
  overlay(t,body,detected) {
    if (!this.target || !body || !detected) return detected;
    return separateGloves(this,t,body.p,detected,this.target);
  }
  get instruction() {
    if (this.step === -2) return ['Face the camera', 'Stretch both arms out to the sides at shoulder height. Hold for a second.'];
    if (this.step === -1) return [angles[this.profile.angle]+' view', 'Take your stance. Hold both gloves by your chin, slightly apart.'];
    if (!moves[this.step]) return this.saved ? ['Profile saved', 'Calibration complete.'] : ['Save failed', 'Select Retry save to keep your measurements.'];
    const {k,speed} = moves[this.step];
    return [PUNCH[k].number + ' · ' + PUNCH[k].name, (speed === 'slow' ? 'One slow punch' : 'One at normal speed') + ' from guard, then return to guard.'];
  }
  add(t, body) {
    if (this.complete) return;
    if (t < this.after) { this.warn='Get ready…'; return; }
    if (this.pending) return this.prompt(t);
    if (this.beepDue) { this.beepDue=false; this.beep(); }
    const before=this.step;
    this.measure(t,body);
    if (this.step!==before) return;
    const line=this.problem;
    if (line!==this.issue) { this.issue=line; this.since=t; }
    if (line && (line==='cal-retry' || t-this.since>=1.2)) return this.correction(t,line);
    if (t>=this.remind && this.started===null && this.straight?.phase!=='return') this.prompt(t);
  }
  warnAbout(code) {
    this.problem=code;
    this.warn=prompts[code];
  }
  measure(t,body) {
    this.problem=null;
    const p=body?.p, T=p && torso(p), profile=this.profile;
    if (this.last != null && t-this.last > .45) this.retry();
    if (!T || ![11,12,23,24].every(i=>p[i][2]>.5)) { this.warnAbout('cal-body'); return; }
    this.last=t;
    this.warn='';
    if (this.step === -2) {
      if (![13,14,15,16].every(i=>p[i][2]>.45) || [15,16].some(i=>Math.abs(p[i][1]-p[i-4][1])>.38*T)) {
        this.arms.start(); this.warnAbout('cal-arms'); return;
      }
      if (!this.arms.hold('stretch',t,p)) return;
      profile.arm=this.arms.size; profile.shoulders=distance(p[11],p[12])/T;
      return this.advance(t);
    }
    const turn=(p[11][0]-p[12][0])/T;
    if (this.step === -1) {
      if ([15,16].some(i=>p[i][2]<.4 || p[i][1]>p[i-4][1]+.22*T)) {
        this.samples=[]; this.warnAbout('cal-guard'); return;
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
    const {k,speed}=moves[this.step], i=this.target;
    const wrist=offset(p,i,T);
    if (PUNCH[k].kind==='straight') {
      this.straight ??= new Straight(i,profile.angle);
      const sample=this.straight.add(t,body);
      if (sample) {
        profile.motion[k] ??= {};
        profile.motion[k][speed]=sample;
        return this.advance(t);
      }
      if (this.straight.phase==='guard') this.warnAbout('cal-home');
      else if (this.straight.phase==='return') this.warn='Back to guard';
      else if (p[i][2]<.18) this.warnAbout('cal-wrist');
      return;
    }
    if (p[i][2]<.35) { this.warnAbout('cal-wrist'); return; }
    // Curved punches start at today's guard. A hook sweeps across at
    // shoulder level. An uppercut rises from a lower chamber. Reject a
    // dropped hand, a straight reach or a depth spike on its own.
    const z=depth(body,i), near=distance(p[i],p[0])<.55*T && wrist[1]<.26;
    if (!this.home) {
      if (near) this.home={wrist,z,turn};
      else this.warnAbout('cal-home');
      return;
    }
    const {home}=this, dx=Math.abs(wrist[0]-home.wrist[0]);
    const dz=Math.min(.7,Math.abs(z-home.z)), dy=wrist[1]-home.wrist[1];
    const d=Math.hypot(dx,dy,.55*dz);
    if (this.started===null && d>.2) this.started=t;
    if (this.started===null) return;
    if (t-this.started>4) { this.retry(); this.warnAbout('cal-retry'); return; }
    const reach=distance(p[i],p[i-4])/T, rotation=turn-home.turn;
    const elbow=[(p[i-2][0]-p[i-4][0])/T,(p[i-2][1]-p[i-4][1])/T];
    const bend=reach/Math.max(.01,Math.hypot(...elbow)+distance(elbow,wrist));
    this.low=Math.max(this.low??0,dy);
    const hook=PUNCH[k].kind==='hook';
    const sweep=Math.max(dx,.75*dz);
    const rise=this.low-dy;
    const match=bend<.96 && p[i-2][2]>.3 && (hook
      ? sweep>.24 && elbow[1]<.42 && wrist[1]<.28 && (dx>.14 || Math.abs(rotation)>.12)
      : this.low>.16 && rise>.23 && elbow[1]>wrist[1] && (sweep>.12 || dy<-.12));
    if (d>.25) this.away++;
    if (match && (!this.peak || d>this.peak.d)) this.peak={d,t,reach,rotation,bend};
    if (!near || d>.27 || t-this.started<.12) return;
    if (!this.peak || this.away<2) { this.retry(); this.warnAbout('cal-retry'); return; }
    profile.motion[k] ??= {};
    profile.motion[k][speed]={extension:this.peak.d,reach:this.peak.reach,rotation:this.peak.rotation,
      bend:this.peak.bend,outward:this.peak.t-this.started,recovery:t-this.peak.t};
    this.advance(t);
  }
  save() {
    if (!this.complete || this.saved) return this.saved;
    try {
      localStorage.setItem(key(this.profile.angle),JSON.stringify({...this.profile,date:Date.now()}));
      this.saved=true;
    } catch { this.say('cal-error'); return false; }
    this.say('cal-done');
    return true;
  }
}
