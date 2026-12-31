import test from 'node:test';
import assert from 'node:assert/strict';
import { Coach } from '../web/src/model/coach.js';
import { guardState } from '../web/src/model/guard.js';
function pose() {
  const p = Array.from({length:33},()=>[100,100,1]);
  p[23]=p[24]=[100,200,1];
  p[15]=[78,115,1]; p[16]=[122,115,1]; return p;
}
function fixture(handsUp) {
  const said=[];
  const coach=new Coach({handsUp,say:line=>{said.push(line);return .6},sound:()=>{}});
  let n=0;
  Object.assign(coach,{step:'round',lead:'L',next:0,quiet:0,line:{next:()=>['jab','cross'][n++]}});
  function tick(t,p) {
    coach.seenAt=t;coach.guard.observe(t,p,p);coach.round(t,{},[],.05);
  }
  return {coach,said,tick};
}
test('either dropped glove or a hidden glove blocks the next call',()=>{
  for (const i of [15,16]) {
    const p=pose();p[i]=[100,182,1];assert.equal(guardState(p,p),'down');
    p[i]=[100,100,0];assert.equal(guardState(p,p),'hidden');
  }
});
test('remind once, finish speaking and keep the next combo in order',()=>{
  const {coach,said,tick}=fixture(true);
  const low=pose();low[15]=[100,175,1];
  tick(1,low);tick(1.1,low);tick(1.2,pose());tick(1.36,pose());
  assert.deepEqual(said,['hands']);assert.equal(coach.now,null);
  for(let i=14;i<=18;i++)tick(i/10,pose());
  assert.deepEqual(said,['hands','jab']);
  tick(2,low);assert.equal(coach.now.call,'jab');
  coach.now.done=true;tick(5.2,low);assert.deepEqual(said,['hands','jab','hands']);
  coach.left=.02;tick(5.3,low);assert.equal(coach.step,'done');
});
test('default mode calls normally',()=>{
  const {tick,said}=fixture(false);tick(1,null);assert.deepEqual(said,['jab']);
});
