import test from 'node:test';
import assert from 'node:assert/strict';
import prompts from '../web/src/model/calibration.json' with { type: 'json' };
import { Calibration,readProfile,forget } from '../web/src/model/profile.js';
import { Steady } from '../web/src/model/steady.js';
import { PUNCH } from '../web/src/model/calls.js';
import { schedule } from '../web/src/hooks/sync.js';

function stance() {
  const p=Array.from({length:33},()=>[200,100,1]);
  for (const i of [0,1]) {
    const x=180+40*i;
    p[11+i]=[x,100,1]; p[23+i]=[x,200,1];
    p[13+i]=[x+50*(2*i-1),100,1]; p[15+i]=[x+100*(2*i-1),100,1];
  }
  return p;
}
test('calibration requires visibility, measures both tempos, saves by angle',()=>{
  const store=new Map();
  globalThis.localStorage={setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k),removeItem:k=>store.delete(k)};
  for (const angle of ['front','side','diagonal']) {
    const said=[];
    let beeps=0;
    const a=new Calibration(angle,'R','camera',line=>{assert.ok(prompts[line]);said.push(line);},()=>beeps++),p=stance();
    p[15][2]=0;
    for(let t=0;t<30;t+=.1) a.add(t,{p});
    assert.equal(a.step,-2); assert.equal(a.save(),false);
    p[15][2]=1;
    for(let t=30;t<31.2;t+=.05) a.add(t,{p});
    assert.equal(a.step,-1);
    p[15]=[180,85,1];p[16]=[220,85,1];
    for(let t=33;t<34.3;t+=.05) a.add(t,{p});
    assert.equal(a.step,0);
    let t=36;
    for(const punch of Object.values(PUNCH)) for(const duration of [.6,.25]){
      const i=punch.hand==='lead'?16:15;
      const sign=i===15?-1:1, x=p[i][0];
      a.add(t,{p});
      if (punch.kind==='straight') p[i][0]+=sign*80;
      if (punch.kind==='hook') { p[i]=[x+sign*45,70,1]; p[i-2]=[x+sign*52,113,1]; }
      if (punch.kind==='uppercut') { p[i]=[x+sign*26,126,1]; p[i-2]=[x+sign*12,140,1]; }
      a.add(t+.1,{p});
      if (punch.kind==='uppercut') p[i]=[x+sign*36,74,1];
      a.add(t+.1+duration/2,{p});p[i]=[x,85,1];
      a.add(t+.1+duration,{p});a.add(t+.2+duration,{p});t+=3;
    }
    assert.equal(said[0],'cal-start');
    assert.ok(said.includes('cal-arms'));
    assert.ok(said.includes('cal-'+angle));
    assert.deepEqual(said.filter(x=>/^cal-(slow|normal)-/.test(x)),Object.keys(PUNCH).flatMap(k=>['cal-slow-'+k,'cal-normal-'+k]));
    assert.equal(beeps,12);
    assert.equal(said.at(-1),'cal-done');
    assert.ok(a.saved);
    assert.ok(a.save());assert.equal(readProfile(angle).lead,'R');
  }
  forget('side');assert.equal(readProfile('side'),null);assert.ok(readProfile('front'));
});
test('a weak single-frame jump is damped, a fast clear strike is preserved',()=>{
  const p=stance(),filter=new Steady();filter.apply(0,p,p);
  const q=stance(); q[15]=[210,100,.1];
  assert.ok(filter.apply(.033,q,q)[15][0]<100);
  q[15]=[235,100,1];assert.equal(filter.apply(.066,q,q)[15][0],235);
});
test('late calls use elapsed recording time independent of the live audio clock',()=>{
  const starts=[];
  const ctx={currentTime:0,createBufferSource:()=>({connect(){},stop(){},start(t){starts.push(t);}})};
  schedule(ctx,{jab:{duration:.3}},[10,130].map(at=>({kind:'say',line:'jab',at})),9);
  assert.deepEqual(starts,[1,121]);
});
test('speech finishes before a beep, repeat or correction',()=>{
  const cues=[], a=new Calibration('side','L','cam',line=>{cues.push(line);return 3},()=>cues.push('beep'));
  a.step=0;
  a.add(0,null);a.add(3,null);
  assert.deepEqual(cues,['cal-slow-jab']);
  a.add(3.3,null);a.add(4.6,null);a.add(7.5,null);
  assert.deepEqual(cues,['cal-slow-jab','beep','cal-body']);
  a.add(8,null);
  assert.equal(cues.at(-1),'cal-slow-jab');
});
test('a failed save is announced and can be retried',()=>{
  const cues=[], a=new Calibration('front','L','cam',line=>cues.push(line));
  a.step=12;
  globalThis.localStorage={setItem(){throw Error('full')}};
  assert.equal(a.save(),false);
  globalThis.localStorage={setItem(){}};
  assert.ok(a.save());
  assert.deepEqual(cues,['cal-error','cal-done']);
});
test('cross calibration ignores a lost lead hand and rejects one-frame spikes',()=>{
  for(const lead of ['L','R']) {
    const a=new Calibration('side',lead,'cam',()=>0),p=stance(),i=lead==='L'?16:15,j=31-i;
    const sign=i===16?1:-1,x=p[i-4][0];
    a.step=2;
    p[i]=[x,85,1]; p[j]=[p[j-4][0],85,1];
    a.add(0,{p});a.add(.3,{p});
    p[i]=[x+sign*85,100,.28];p[j]=[x+sign*85,100,.1];
    a.add(.4,{p});
    p[i]=[x,85,1];a.add(.5,{p});a.add(.6,{p});
    assert.equal(a.step,2);
    p[i]=[x+sign*85,100,.28];p[j]=[x,210,.05];
    a.add(1,{p});a.add(1.1,{p});
    assert.equal(a.step,2);
    p[i]=[x,85,1];a.add(1.3,{p});a.add(1.4,{p});
    assert.equal(a.step,3);
    assert.ok(a.profile.motion.cross.slow.shape>.6);
  }
});

test('a lead-hand jab alone cannot complete a rear cross',()=>{
  const a=new Calibration('side','L','cam',()=>0),p=stance();
  a.step=2; p[16]=[220,85,1];p[15]=[180,85,1];
  a.add(0,{p});a.add(.3,{p});
  p[15]=[95,100,1];a.add(.5,{p});a.add(.6,{p});
  p[15]=[180,85,1];a.add(.8,{p});a.add(1,{p});
  assert.equal(a.step,2);
});

import { Gloves } from '../web/src/model/gloves.js';
import { Bag } from '../web/src/model/bag.js';

test('colour cannot move a hidden hand to the other glove or teach a new guard',()=>{
  const gloves=new Gloves(), p=stance();
  gloves.guard.R=[.1,-.1];
  gloves.kept.R=[0,0];
  p[16]=[78,100,.1]; p[14]=[125,100,.2];
  const hidden=gloves.add(null,480,270,p,-1);
  assert.equal(hidden.R.seen,false);
  assert.deepEqual(hidden.R.at,[230,90]);
  assert.deepEqual(gloves.guard.R,[.1,-.1]);
  assert.equal(gloves.kept.R,null);
  p[16]=[300,100,.9];p[14]=[258,100,.9];
  assert.equal(gloves.add(null,480,270,p,-1).R.seen,true);
});

test('repeated wrist overlap favours the visible arm without moving the contact',()=>{
  for(const side of [1,-1]){
    const bag=new Bag(side), p=stance();
    const active=side===1?15:16, weak=31-active;
    p[active]=[200+100*side,100,.96];p[weak]=[200+105*side,100,.15];
    bag.add(0,null,480,270,p);
    assert.equal(bag.hand(0).hand,weak===15?'L':'R');
    bag.add(.04,null,480,270,p);
    const hit=bag.hand(.02);
    assert.equal(hit.hand,active===15?'L':'R');
    assert.equal(hit.front,side*p[weak][0]);
    assert.equal(bag.hits.length,0);
  }
});
