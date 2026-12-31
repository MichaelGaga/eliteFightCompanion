// A stand-in for the webcam: a recorded boxer (CMU motion data, free to use) who hears the app's voice and answers it.
// speed: 2 throws twice as fast, in front of a camera at 60.
// Now and then he gets it wrong on purpose, so the test can see whether crosses land as well as ticks.
window.boxer = { plan: [], clip: 'idle', from: 0, away: false, mirror: false, still: false, deaf: false, speed: 1, log: [], hits: [] };
(() => {
  const B = window.boxer, wait = (ms) => new Promise((r) => setTimeout(r, ms)), W = 640, H = 480; let I, blob, pen, busy = false, n = 0, armsUp = false;
  const load = async () => { I = await (await fetch('/test-boxer/boxer.json')).json(); blob = await (await fetch('/test-boxer/boxer.bin')).blob(); I.stretch = I.up.slice(-6); I.bend = I.idle; }; // arms up in the air is a stretch too
  const clip = async (name, more) => { B.clip = name; B.from = performance.now(); await wait((I[name].length * 1000) / 30 / B.speed); if (!more && B.clip === name && name !== 'up') { B.clip = 'idle'; B.from = performance.now(); } };
  const pick = (list) => list[n++ % list.length], JAB = ['jab1', 'jab2', 'jab3'], CROSS = ['cross1', 'cross2', 'cross3', 'cross4'];
  // His bag swings when he hits it, unless this run is about a bag that never moves. A plain black one, hung from the top.
  const bag = { x: 0, v: 0, t: 0, hit: null };
  function swing(pic, k, list) {
    const now = performance.now() / 1000; for (let left = Math.min(0.2, now - bag.t); left > 0; left -= 0.004) { bag.v += (-20 * bag.x - 1.6 * bag.v) * 0.004; bag.x += bag.v * 0.004; } bag.t = now;
    if (!/idle|up$|stretch|bend/.test(B.clip) && k >= list.length * 0.42 && bag.hit !== B.from) { bag.hit = B.from; B.hits.push([now, B.clip]); bag.v += 0.6 * (190 - bag.v); } if (B.still || Math.abs(bag.x) < 0.3) return;
    const z = pic.width / W; for (let y = 44; y < 372; y += 8) { const d = bag.x * (0.45 + (y - 44) / 330); pen.drawImage(pic, 168 * z, y * z, 98 * z, 8 * z, 168 - d, y, 98, 8); pen.fillStyle = y < 335 ? '#b6b0a8' : '#75675a'; if (d > 0) pen.fillRect(266 - d, y, d, 8); else pen.fillRect(168, y, -d, 8); }
  }
  async function draw() {
    if (busy) return; busy = true;
    const list = I[B.clip], k = Math.floor(((performance.now() - B.from) * 30 * B.speed) / 1000), at = list[/idle|stretch|bend/.test(B.clip) ? k % list.length : Math.min(k, list.length - 1)];
    const pic = await createImageBitmap(blob.slice(at[0], at[0] + at[1])); pen.save(); if (B.mirror) { pen.translate(W, 0); pen.scale(-1, 1); }
    if (B.away) { pen.fillStyle = '#a8b0b6'; pen.fillRect(0, 0, W, H); } else { pen.drawImage(pic, 0, 0, W, H); swing(pic, k, list); } pen.restore(); pic.close(); busy = false;
  }
  window.addEventListener('said', async ({ detail: line }) => {
    B.log.push([Math.round(performance.now()), line]);
    if (line === 'stretch' || line === 'bend') { await wait(line === 'bend' ? 2300 : 4100); B.clip = line; B.from = performance.now(); if (line === 'bend') { await wait(2500); if (B.clip === 'bend') B.clip = 'idle'; } }
    if (line === 'jabs' || line === 'crosses' || line === 'redo') { await wait(3900); for (let i = 0; i < 3; i++) { await clip(pick(line === 'crosses' ? CROSS : JAB)); await wait(500); } }
    if (line === 'gloves') { await wait(3200); armsUp = true; clip('up'); }
    if (line === 'ready') { await wait(500); armsUp = false; B.clip = 'idle'; B.from = performance.now(); }
    const PUNCHES = ['jab', 'cross', 'lhook', 'rhook', 'lupper', 'rupper'], combo = line.split(' ');
    if (PUNCHES.includes(combo[0])) {
      const turn = B.plan.length + 1, swap = { jab: 'cross', cross: 'jab', lhook: 'rhook', rhook: 'lhook', lupper: 'rupper', rupper: 'lupper' }; let will = combo;
      if (turn % 4 === 0) will = turn % 8 === 0 ? combo.slice(0, -1) : [swap[combo[0]], ...combo.slice(1)]; // now and then: leaves off the last punch, or opens with the other hand
      B.plan.push({ call: line, threw: will.join(' ') || 'nothing', right: will === combo }); await wait(350 + 260 * combo.length);
      for (const [i, p] of will.entries()) { const quick = { jab: 'qjab', cross: 'qcross' }[p] || p; await clip(quick + (1 + (turn + i) % 2), i < will.length - 1); }
    }
  });
  // The room, as a microphone hears it: hum, footsteps, a thud for every hit, and the app's own voice coming back out of the speakers.
  let speakers = null; const plug = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...more) { if (to instanceof AudioDestinationNode && this.context instanceof AudioContext && !this.context.isRoom) { speakers = this.context.createMediaStreamDestination(); plug.call(this, speakers); } return plug.call(this, to, ...more); };
  async function room() {
    if (B.deaf) throw new DOMException('no', 'NotAllowedError');
    const c = new AudioContext(); c.isRoom = true; await c.resume(); const out = c.createMediaStreamDestination(), long = c.sampleRate, noise = c.createBuffer(1, long * 2, long), d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const gain = (v, to = out) => { const g = c.createGain(); g.gain.value = v; plug.call(g, to); return g; }, hum = c.createBufferSource(); hum.buffer = noise; hum.loop = true; plug.call(hum, gain(0.003)); hum.start();
    if (speakers) { const back = c.createMediaStreamSource(speakers.stream), wall = c.createDelay(); wall.delayTime.value = 0.05; plug.call(back, gain(0.25)); plug.call(back, wall); plug.call(wall, gain(0.1)); }
    const thud = (loud) => { const t = c.currentTime + 0.03, o = c.createOscillator(), g = gain(0), s = c.createBufferSource(), sg = gain(0); o.frequency.value = 70 + Math.random() * 50; g.gain.setValueAtTime(loud, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16); plug.call(o, g); o.start(t); o.stop(t + 0.2); s.buffer = noise; sg.gain.setValueAtTime(loud * 0.4, t); sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.03); plug.call(s, sg); s.start(t, Math.random()); s.stop(t + 0.04); };
    let told = 0; setInterval(() => { while (told < B.hits.length) { told++; if (Math.random() < 0.92) thud(0.08 + Math.random() * 0.2); } }, 5); (function step() { thud(0.008 + Math.random() * 0.02); setTimeout(step, 1500 + Math.random() * 5000); })();
    return out.stream;
  }
  navigator.mediaDevices.getUserMedia = async (want) => {
    if (want?.audio) return room();
    await load(); const c = Object.assign(document.createElement('canvas'), { width: W, height: H }); pen = c.getContext('2d'); await draw(); setInterval(draw, 33 / B.speed); return c.captureStream(Math.round(30 * B.speed));
  };
  navigator.mediaDevices.enumerateDevices = async () => [{ kind: 'videoinput', deviceId: 'boxer', label: 'Recorded boxer' }];
})();
