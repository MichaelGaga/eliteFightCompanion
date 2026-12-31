import test from 'node:test';
import assert from 'node:assert/strict';
import { Order, numbersOf, PUNCH, handsOf } from '../web/src/model/calls.js';
import { Sound, LINES } from '../web/src/hooks/sound.js';

test('numbers stay relative to stance', () => {
  assert.equal(numbersOf('jab cross lhook rhook lupper rupper'), '1‑2‑3‑4‑5‑6');
});

test('custom rounds repeat in order regardless of round progress', () => {
  for (const list of [['jab jab'], ['rhook lupper', 'cross', 'jab jab cross lhook cross']]) {
    const order = new Order(list);
    for (let i = 0; i < 30; i++) assert.equal(order.next(i / 30), list[i % list.length]);
  }
  assert.deepEqual(handsOf('rhook lupper', 'R'), ['L', 'R']);
  for (const list of [[], ['kick'], ['jab jab jab jab jab jab']]) assert.throws(() => new Order(list));
});

test('custom speech schedules each strike and interrupts pending clips', () => {
  for (const k of Object.keys(PUNCH)) assert.ok(LINES.includes(k));
  globalThis.window = new EventTarget();
  const starts = [];
  let stopped = 0;
  const sound = Object.assign(Object.create(Sound.prototype), {
    playing: [], voice: { rhook: { duration: 1 }, lupper: { duration: .5 } },
    ctx: { currentTime: 3, createBufferSource: () => ({
      connect() {}, start(t) { starts.push(t); }, stop() { stopped++; }
    }) }
  });
  assert.equal(sound.say('rhook lupper rhook'), 2.5);
  assert.deepEqual(starts, [3,4,4.5]);
  sound.say('lupper');
  assert.equal(stopped, 3);
});
