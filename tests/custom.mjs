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

test('recorded strike names and numbers load with the selected coaching prompts', async t => {
  t.mock.method(globalThis, 'fetch', async url => ({ ok: true, arrayBuffer: async () => url }));
  for (const who of ['man', 'woman', 'numbers']) {
    const sound = Object.assign(Object.create(Sound.prototype), {
      voice: {}, ctx: { decodeAudioData: async url => url }
    });
    await sound.load(who);
    for (const [key, punch] of Object.entries(PUNCH)) {
      assert.equal(sound.voice[key], `/calls/${who === 'numbers' ? punch.number : key}.mp3`);
    }
    assert.equal(sound.voice['jab jab'], who === 'numbers' ? undefined : '/calls/jab-jab.mp3');
    assert.equal(sound.voice.ready, who === 'woman' ? '/say/woman/ready.wav' : '/say/man/ready.wav');
  }
});

test('both offline coaches include every training and calibration prompt', async t => {
  const { readFile } = await import('node:fs/promises');
  t.mock.method(globalThis, 'fetch', async url => {
    const data = await readFile(new URL('../web/public' + url, import.meta.url));
    if (url.endsWith('.wav')) {
      assert.equal(data.toString('ascii', 8, 12), 'WAVE');
      assert.ok(data.length > 4800);
    }
    return { ok: true, arrayBuffer: async () => data };
  });
  for (const who of ['man', 'woman', 'numbers']) {
    const sound = Object.assign(Object.create(Sound.prototype), {
      voice: {}, ctx: { decodeAudioData: async data => data }
    });
    await sound.load(who);
    await sound.load(who, true);
  }
});
