// The coach: checks the camera can see him, learns his jab and cross, then runs the round. He never has to touch anything.
// It knows nothing about screens or cameras. It is given body points and the time, and it speaks through `say` and `sound`.
import { Judge, Punches, Verdict, median, torso } from './judge.js';
import { Guard } from './guard.js';
import { Order, handsOf } from './calls.js';
import { Bag, SMALL } from './bag.js';
import { Arms, HOLD } from './arms.js';
import { Reach } from './reach.js';
import { FORM, Form } from './form.js';

export const ROUND = 120;
export const TIME = { hear: 0.4, first: 3, each: 1.3, breath: 1.1, most: 9 }; // seconds: to hear the call, to start, between punches, to stand still before the next call, and at most for one call
const MUST = [0, 11, 12, 23, 24, 27, 28], other = (h) => (h === 'L' ? 'R' : 'L');

// What the camera makes of where he stands. p: 33 points as [x, y, seen], in picture sizes.
export function stand(p, W, H) {
  const size = torso(p) || 1, shoulders = (p[11][0] + p[12][0]) / 2, ankles = (p[27][1] + p[28][1]) / 2;
  const all = MUST.every((i) => p[i][2] > 0.5 && p[i][0] > W * 0.01 && p[i][0] < W * 0.99 && p[i][1] > 0 && p[i][1] < H * 0.995);
  return { all, tall: (ankles - p[0][1]) / H, facing: ((p[0][0] - shoulders) + (p[31][0] + p[32][0] - p[29][0] - p[30][0]) / 2) / size, up: p[15][1] < p[0][1] - size * 0.1 && p[16][1] < p[0][1] - size * 0.1 };
}

export class Coach {
  constructor({ taught, say, sound, handsUp = false, set = 'mix', seconds = ROUND, random = Math.random }) {
    Object.assign(this, { taught, say, sound, handsUp, set, seconds, random });
    this.guard = new Guard();
    this.step = 'find'; this.tip = 'back'; this.checks = { seen: false, side: false, stretch: false, bend: false, jab: 0, cross: 0 }; this.limbs = new Arms(); this.form = new Form();
    this.calls = []; this.now = null; this.left = seconds; this.lost = false; this.lead = null; this.bag = 0; this.sure = { L: 0.2, R: 0.2 };
    this.facing = []; this.good = null; this.spoke = -99; this.quiet = 0; this.t = null; this.seenAt = null; this.upAt = null; this.next = null; this.warned = false;
  }
  speak(line, t) { if (line === 'hands' || line === 'both') this.reminded = t; const long = this.say(line) || 1; this.spoke = t; this.quiet = t + long; return long; }
  go(step, t) { this.step = step; this.since = t; this.tip = null; }
  nag(line, t, every = 7) { this.tip = line; if (t > this.quiet + 1 && t - this.spoke > every) this.speak(line, t); }
  watch() { this.judge = new Judge(this.taught, this.bag); this.punches = new Punches(0.2); if (!this.again_ || this.watcher?.side !== this.bag) { this.watcher = new Bag(this.bag); this.reach = new Reach(this.bag); } }
  // The bag's own word counts once it has backed up his arms a few times. A bag that hardly moves, light punches, or no bag at all: the arms decide.
  get onBag() { return !!this.watcher?.found && this.watcher.quick && this.reach.agree(this.t, this.watcher.hits.map((e) => e.t), this.watcher.since); }

  // Learned already in this sitting: go straight to "gloves up".
  again() { this.waiting = this.reminded = null; this.guard = new Guard(); this.cued = null; this.calls = []; this.now = null; this.left = this.seconds; this.warned = false; this.next = null; this.upAt = null; this.again_ = true; this.step = 'find'; this.good = null; this.facing = []; }

  // One picture. body is null when nobody was found in it. grey: the same picture, small and grey, as { data, width, height }. gloves: his points with each hand where its glove is.
  picture(t, body, W, H, grey, gloves) {
    if (this.handsUp && this.step === 'round') this.guard.observe(t, body?.p, gloves);
    const gap = this.t === null ? 0 : Math.min(0.5, t - this.t); this.t = t; let hits = [];
    if (body) {
      if (this.seenAt === null || t - this.seenAt > 0.5) this.backAt = t;
      this.seenAt = t; this.form.see(t, body.p, gloves);
      if (this.judge) { const now = this.judge.add(t, body.p, body.w); this.judged = [...(this.judged || []), ...now].slice(-40); this.reach.see(t, body.p); this.reach.add(now.flatMap((m) => this.punches.add(m))); }
    }
    const was = this.onBag, small = { data: grey?.data, width: SMALL, height: (SMALL * H) / W, ...grey }, felt = this.watcher ? this.watcher.add(t, small.data, small.width, small.height, body && body.p.map((q) => [(q[0] * small.width) / W, (q[1] * small.height) / H, q[2]]), this.judged, this.thud) : [];
    if (this.reach) { this.arms = this.reach.got(t, this.straight, (at) => this.watcher.hand(at)); if (was) hits = felt; else { hits = this.arms; this.arms = null; } }
    if (this.ear && this.judge) hits = this.listen(t, hits);
    const s = body ? stand(body.p, W, H) : null;
    this[this.step]?.(t, s, hits, gap, body);
  }

  // Are only jabs and crosses expected right now?
  get straight() { return this.step === 'jabs' || this.step === 'crosses' || !!this.now && !this.now.done && this.now.call.split(' ').every((k) => k === 'jab' || k === 'cross'); }

  // Sound says when, never which hand. It first has to prove itself on punches the camera is sure of.
  get thud() { return this.ear?.trusted ? (t) => !!this.ear.at(t) : null; }
  listen(t, hits) {
    this.asked = [...(this.asked || []), ...hits.filter((e) => e.p >= 0.5).map((e) => e.t)]; while (this.asked[0] < t - 0.45) this.ear.learn(this.asked.shift());
    const ear = this.ear, out = (at) => Math.max(0, ...this.judged.filter((m) => Math.abs(m.t - at) <= 0.15).map((m) => Math.max(m.L, m.R)));
    if (t > (this.sampled || 0) + 0.25) { this.sampled = t; ear.any(out(t - 0.4) > 0.5); }
    // Each thud once, when the arms around it are known.
    const thuds = ear.spikes.filter((s) => !s.done && s.t - ear.delay < t - 0.24).filter((s) => { s.done = true; return ear.punchy(s); }).map((s) => { const at = s.t - ear.delay, arm = out(at); if (t - at < 1) ear.thud(arm > 0.5, s.loud); return { at, arm }; });
    // No bag to go by: a thud with an arm going out is a hit, and an arm that only twitched makes no sound.
    if (!this.arms && ear.leads) return thuds.filter((x) => x.arm > 0.25).map((x) => this.watcher.hand(x.at)).filter(Boolean);
    if (!ear.trusted || !this.arms) return hits;
    // Mid combo the bag missed one, but there was a thud and an arm went with it.
    const last = this.watcher.hits.at(-1)?.t ?? -9;
    const free = (e) => !this.watcher.hits.some((h) => Math.abs(h.t - e.t) < 0.2);
    this.late = [...(this.late || []), ...this.arms.filter((e) => e.p >= 0.4)]; const now = this.late.filter((e) => e.t < t - 0.3 && e.t - last > 0 && e.t - last < 0.9 && ear.at(e.t, 0.07) && free(e)); this.late = this.late.filter((e) => e.t >= t - 0.3);
    return [...hits, ...now].sort((a, b) => a.t - b.t);
  }

  find(t, s) {
    if (!s) { this.good = null; this.checks.seen = this.checks.side = false; return this.nag('back', t); }
    this.facing.push(s.facing); if (this.facing.length > 20) this.facing.shift(); const f = median(this.facing);
    this.checks.seen = s.all && s.tall > 0.3; this.checks.side = Math.abs(f) > 0.3;
    if (!this.checks.seen || !this.checks.side) { if (this.good !== null && t - this.good > 0.4) this.good = null; this.slip ??= t; if (t - this.slip > 0.4) { this.good = null; this.nag(!s.all ? 'back' : s.tall <= 0.3 ? 'closer' : 'side', t); } return; }
    this.slip = null; this.good ??= t; this.tip = 'hold';
    if (t - this.good < 1.2 || this.facing.length < 12 || t < this.quiet) return;
    this.bag = f > 0 ? 1 : -1; this.watch();
    if (this.again_ && this.lead) { this.go('gloves', t); this.speak('gloves', t); return; }
    if (this.profile) {
      const p=this.profile;
      this.limbs.size=p.arm;
      this.gloveFinder.arm=p.arm;
      this.form.chin=p.chin; this.form.hand=p.hand;
      if (p.angle!=='front') this.gloveFinder.guard=structuredClone(p.guard);
      this.checks.stretch=true;
      this.go('bend',t); this.speak('bend',t); return;
    }
    this.limbs = new Arms(); this.form = new Form(); this.checks.stretch = this.checks.bend = false; this.go('stretch', t); this.speak('stretch', t);
  }
  // Arms out, then arms bent: that is how long they are. If the camera cannot make it out, it carries on without.
  stretch(t, s, hits, gap, body) { this.pose('stretch', t, body, () => { this.go('bend', t); this.speak('bend', t); }); }
  bend(t, s, hits, gap, body) { this.pose('bend', t, body, () => { this.form.learn(t, HOLD.bend); if (this.gloveFinder) this.gloveFinder.arm = this.limbs.size; this.learn(t, 'jabs'); }); }
  pose(name, t, body, next) {
    if (t < this.quiet - 0.3) return this.limbs.start();
    if (this.limbs.hold(name, t, body?.p)) { this.checks[name] = true; this.sound('tick'); return next(); }
    if (t - this.since > HOLD.most && !this.profile) return next();
    this.nag(name, t, 9);
  }
  learn(t, line) { this.heard = { L: [], R: [] }; this.checks.jab = this.checks.cross = 0; this.go('jabs', t); this.speak(line, t); }
  // He throws three. Whichever hand it is, that is his lead hand, so there is no stance to set.
  jabs(t, s, hits) {
    this.hear(hits, this.heard.R.length > this.heard.L.length ? 'R' : 'L'); const { L, R } = this.heard, h = L.length >= R.length ? 'L' : 'R', n = this.heard[h].length;
    this.checks.jab = Math.min(3, n);
    if (n >= 3 && n - this.heard[other(h)].length >= 2) { this.lead = h; this.jabbed = this.heard[h]; this.heard = { L: [], R: [] }; this.go('crosses', t); this.speak('crosses', t); } else if (n > 6) this.learn(t, 'redo'); else this.nag('jabs', t, 9);
  }
  crosses(t, s, hits) {
    this.hear(hits, other(this.lead)); const h = other(this.lead), n = this.heard[h].length; this.checks.cross = Math.min(3, n);
    if (this.heard[this.lead].length >= 3 && this.heard[this.lead].length > n) return this.learn(t, 'redo');
    if (n < 3) return this.nag('crosses', t, 9);
    const sure = (list) => Math.max(0.15, Math.min(0.2, median(list.map((e) => e.p)) / 2)); // softer hitters get a softer line
    this.sure = { [this.lead]: sure(this.jabbed), [h]: sure(this.heard[h]) }; this.go('gloves', t); this.speak('gloves', t);
  }
  // Too close to say which hand: then it was the one he was asked for.
  hear(hits, asked) { for (const e of hits) { const list = this.heard[e.either ? asked : e.hand]; if (e.p >= 0.25 && e.t > this.quiet - 0.2 && (!list.length || e.t - list.at(-1).t > 0.4)) list.push(e); } }
  gloves(t, s) {
    if (!s?.up) { this.upAt = null; return this.nag('gloves', t, 10); }
    this.upAt ??= t; if (t - this.upAt < 0.5 || t < this.quiet) return;
    this.go('count', t); this.speak('ready', t); this.beeps = 0; this.line = new Order(this.set, this.random);
  }
  count(t) {
    const left = this.since + 6 - t; this.tip = null; this.countdown = Math.max(0, Math.ceil(left));
    if (left <= 3 - this.beeps && this.beeps < 3) { this.beeps++; this.sound('beep'); }
    if (left <= 0) { this.go('round', t); this.sound('bell'); this.next = t + 1.8; }
  }
  extraTime(call) {
    if (!this.profile || this.profile.lead!==this.lead) return 0;
    // Give slower recoveries a little room without changing what counts as a hit.
    return Math.min(1,call.split(' ').reduce((sum,k)=>{
      const m=this.profile.motion[k].normal;
      return sum+Math.max(0,m.outward+m.recovery-.45);
    },0));
  }
  round(t, s, hits, gap) {
    // Out of the picture: stop the clock, drop the call it could not watch, and carry on when he is back.
    if (!this.lost && t - this.seenAt > 1.2) { this.lost = true; this.now = null; this.speak('lost', t); return; }
    if (this.lost) { if (s && t - this.backAt > 0.8 && t > this.quiet) { this.lost = false; this.next = t + 1; } return; }
    this.left = Math.max(0, this.left - gap);
    if (!this.warned && this.left <= 10) { this.warned = true; this.sound('clap'); }
    const c = this.now;
    if (this.onBag && hits.length && t < (this.settled ?? 0) + 6) this.next = Math.max(this.next, hits.at(-1).t + TIME.breath); // let him finish before the next one
    if (c && !c.done) {
      for (const e of this.arms || []) if (e.t > c.at + TIME.hear) c.arms.push(e);
      for (const e of hits) if (e.t > c.at + TIME.hear && e.t <= c.until && !c.done) { c.seen.push({ hand: e.hand, ...(e.either && { either: true }), t: +(e.t - c.at).toFixed(2), p: +e.p.toFixed(2) }); const n = c.verdict.n; c.verdict.arms = !this.onBag; const over = c.verdict.add(e); if (c.verdict.near && !c.verdict.crowded) c.until = e.t + 0.6; else if (c.verdict.n > n || c.verdict.arms) c.until = Math.max(c.until, Math.min(e.t + TIME.each, c.at + TIME.most)); c.hits = [...c.verdict.hits]; if (over) this.settle(c, t); }
      if (!c.done && this.armsSay(c, t)) this.settle(c, t);
      if (!c.done && t > c.until + 0.3) { c.verdict.over(); this.settle(c, t); }
    }
    if (c?.done && c.formAt && t >= c.formAt) this.shape(c, t);
    if (this.now && !this.now.done || t < this.next) return;
    if (this.left <= 0) { this.now = null; this.go('done', t); this.sound('bell'); this.speak('time', t); return; }
    if (this.handsUp) {
      if (!this.guard.ready(t)) {
        this.now = null;
        this.waiting = this.guard.state || 'hidden';
        if (this.waiting !== 'ready' && t >= this.quiet && t - (this.reminded ?? -Infinity) >= 4) this.speak('hands', t);
        return;
      }
      this.waiting = null;
      if (t < this.quiet + .15) return;
    }
    const call = this.line.next(1 - this.left / this.seconds), hands = handsOf(call, this.lead), long = this.speak(call, t);
    this.now = { n: this.calls.length + 1, call, hands, at: t, until: t + long + TIME.first + this.extraTime(call), seen: [], arms: [], hits: [], verdict: new Verdict(hands, this.sure, this.lead) };
  }
  // The bag took a hit but not every one showed on it, and he has stopped: his arms may say the rest. Only arms that moved as the bag was hit count.
  armsSay(c, t) {
    if (c.verdict.done || !c.arms.length || t < Math.max(c.at + (c.seen.at(-1)?.t || 0), c.arms.at(-1).t) + 0.65) return false;
    const clear = c.arms.filter((e) => e.p >= 0.5); if (!c.verdict.n && (c.seen.length || clear.length < 2 || !this.watcher.stirred(clear[0].t, t))) return false; // not one hit felt: only a whole combo, clear to see, on a bag that did move
    const from = c.seen.length ? c.at + c.seen[0].t - 0.5 : 0, felt = c.seen.map((e) => ({ ...e, t: c.at + e.t })), arms = c.arms.filter((e) => e.t > from), more = arms.filter((e) => e.p >= 0.5 && !felt.some((h) => Math.abs(h.t - e.t) < 0.25 || (h.either || h.hand === e.hand) && e.t > h.t && e.t - h.t < 0.42)); // an arm can still be on its way back when the bag has long felt it
    for (const list of [arms, [...felt, ...more].sort((a, b) => a.t - b.t)]) { const v = new Verdict(c.hands, this.sure, this.lead); v.arms = true; for (const e of list) v.add(e); if (v.done?.ok) { c.verdict = v; c.hits = [...v.hits]; return true; } }
    return false;
  }
  settle(c, t) {
    const v = c.verdict.done; c.done = true; c.ok = v.ok; c.why = v.why; c.hit = v.at === null ? null : +(v.at - c.at).toFixed(2); c.told = +(t - c.at).toFixed(2);
    c.saved = { n: c.n, call: c.call, at: c.at, ok: c.ok, why: c.why, hits: c.hits, hit: c.hit, told: c.told, by: this.onBag ? 'bag' : 'arms', seen: c.seen }; this.calls.push(c.saved);
    const punches = c.seen.length ? c.seen.map((e) => ({ hand: e.hand, t: c.at + e.t })) : c.arms.filter((e) => e.p >= 0.5); if (punches.length) { c.punches = punches; c.formAt = Math.max(t, punches.at(-1).t + FORM.after + 0.05); }
    this.settled = t; this.sound(c.ok ? 'tick' : 'cross'); this.next = t + (c.ok ? 1 : 1.4) + this.random() * 0.6 + (c.hands.length > 3 ? 0.5 : 0); if (c.formAt) this.next = Math.max(this.next, c.formAt + 0.3);
  }
  // The punches are in and his hands have had time to come home: was his chin down and his guard up? Said out loud only when it was not, and never twice running.
  shape(c, t) {
    const f = this.form.judge(c.punches); c.formAt = null; c.form = c.saved.form = f; const line = f.chin === false ? (f.guard === false ? 'both' : 'chin') : f.guard === false ? 'hands' : null;
    if (!line || this.cued === c.n - 1) return; this.cued = c.n; this.next = Math.max(this.next, t + this.speak(line, t) + 0.4);
  }
}
