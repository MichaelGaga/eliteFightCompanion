// A stand-in for the webcam: a recorded boxer (CMU motion data, free to use) who hears the app's voice and answers it.
// Now and then he gets it wrong on purpose, so the test can see whether crosses land as well as ticks.
window.boxer = { plan: [], clip: 'idle', from: 0, away: false, mirror: false, still: false, log: [], hits: [] };
(() => {
  const B = window.boxer, wait = (ms) => new Promise((r) => setTimeout(r, ms)), W = 640, H = 480; let I, blob, pen, busy = false, n = 0, armsUp = false;
  const load = async () => { I = await (await fetch('/test-boxer/boxer.json')).json(); blob = await (await fetch('/test-boxer/boxer.bin')).blob(); };
  const clip = async (name, more) => { B.clip = name; B.from = performance.now(); await wait((I[name].length * 1000) / 30); if (!more && B.clip === name && name !== 'up') { B.clip = 'idle'; B.from = performance.now(); } };
  const pick = (list) => list[n++ % list.length], JAB = ['jab1', 'jab2', 'jab3'], CROSS = ['cross1', 'cross2', 'cross3', 'cross4'];
  // His bag swings when he hits it, unless this run is about a bag that never moves. A plain black one, hung from the top.
  const bag = { x: 0, v: 0, t: 0, hit: null };
  function swing(pic, k, list) {
    const now = performance.now() / 1000; for (let left = Math.min(0.2, now - bag.t); left > 0; left -= 0.004) { bag.v += (-20 * bag.x - 1.6 * bag.v) * 0.004; bag.x += bag.v * 0.004; } bag.t = now;
    if (!/idle|up$/.test(B.clip) && k >= list.length * 0.42 && bag.hit !== B.from) { bag.hit = B.from; B.hits.push([now, B.clip]); bag.v += 0.6 * (190 - bag.v); } if (Math.abs(bag.x) < 0.3) return;
    const z = pic.width / W; for (let y = 44; y < 372; y += 8) { const d = bag.x * (0.45 + (y - 44) / 330); pen.drawImage(pic, 168 * z, y * z, 98 * z, 8 * z, 168 - d, y, 98, 8); pen.fillStyle = y < 335 ? '#b6b0a8' : '#75675a'; if (d > 0) pen.fillRect(266 - d, y, d, 8); else pen.fillRect(168, y, -d, 8); }
  }
  async function draw() {
    if (busy) return; busy = true;
    const list = I[B.clip], k = Math.floor(((performance.now() - B.from) * 30) / 1000), at = list[B.clip === 'idle' ? k % list.length : Math.min(k, list.length - 1)];
    const pic = await createImageBitmap(blob.slice(at[0], at[0] + at[1])); pen.save(); if (B.mirror) { pen.translate(W, 0); pen.scale(-1, 1); }
    if (B.away) { pen.fillStyle = '#a8b0b6'; pen.fillRect(0, 0, W, H); } else { pen.drawImage(pic, 0, 0, W, H); if (!B.still) swing(pic, k, list); } pen.restore(); pic.close(); busy = false;
  }
  window.addEventListener('said', async ({ detail: line }) => {
    B.log.push([Math.round(performance.now()), line]);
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
  navigator.mediaDevices.getUserMedia = async () => {
    await load(); const c = Object.assign(document.createElement('canvas'), { width: W, height: H }); pen = c.getContext('2d'); await draw(); setInterval(draw, 33); return c.captureStream(30);
  };
  navigator.mediaDevices.enumerateDevices = async () => [{ kind: 'videoinput', deviceId: 'boxer', label: 'Recorded boxer' }];
})();
