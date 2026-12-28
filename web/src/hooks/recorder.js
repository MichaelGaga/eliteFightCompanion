// Records the round: a picture with the coach's voice, bell and ticks. No microphone. It goes to this PC's Videos folder.
import { PUNCH, split } from '../model/calls.js';
import { HANDS, LINES, dot } from '../ui/Body.jsx';

const KINDS = [['video/mp4;codecs="avc1.42E01F,mp4a.40.2"', 'mp4'], ['video/mp4;codecs="avc1.42E01F,opus"', 'mp4'], ['video/webm;codecs="vp8,opus"', 'webm']];
export class Recorder {
  constructor(stream, sound) {
    const [type, kind] = KINDS.find(([t]) => MediaRecorder.isTypeSupported(t)) || []; if (!type) throw new Error('This browser cannot record');
    this.kind = kind; this.parts = []; this.rec = new MediaRecorder(new MediaStream([...stream.getVideoTracks(), ...sound.track()]), { mimeType: type, videoBitsPerSecond: 3e6 });
    this.rec.ondataavailable = (e) => { if (e.data.size) this.parts.push(e.data); }; this.rec.onstart = () => { this.from = performance.now() / 1000; }; this.rec.start(1000);
  }
  stop() { return new Promise((done) => { if (this.rec.state === 'inactive') return done(this.film()); this.rec.onstop = () => done(this.film()); this.rec.stop(); }); }
  film() { return this.parts.length ? new Blob(this.parts, { type: 'video/' + this.kind }) : null; }
}

// The second version: each webcam picture with what the tracker saw in that very picture drawn over it, plus the call and its tick or cross.
export class Drawn {
  constructor(video, sound) {
    const c = (this.canvas = Object.assign(document.createElement('canvas'), { width: video.videoWidth, height: video.videoHeight })); this.pen = c.getContext('2d', { alpha: false }); this.pen.drawImage(video, 0, 0);
    this.stream = c.captureStream(); this.recorder = new Recorder(this.stream, sound);
  }
  get kind() { return this.recorder.kind; }
  picture(video, p, lead, call) {
    const g = this.pen, W = this.canvas.width, H = this.canvas.height, k = H / 100; g.drawImage(video, 0, 0, W, H);
    if (p) {
      g.strokeStyle = '#ffffffd9'; g.lineWidth = k * 0.9; g.lineCap = 'round'; g.beginPath(); for (const [a, b] of LINES) { g.moveTo(p[a][0], p[a][1]); g.lineTo(p[b][0], p[b][1]); } g.stroke();
      for (const [i, h] of HANDS) { g.fillStyle = dot(h, lead); g.beginPath(); g.arc(p[i][0], p[i][1], k * 2.6, 0, 7); g.fill(); }
    }
    if (call) this.words(call, k, W, H);
  }
  words({ call, hits, done, ok }, k, W, H) { // same colours as the screen: green as it lands, yellow for one it did not see
    const g = this.pen, words = split(call).map((x) => PUNCH[x].name), mark = done ? k * 7 : 0; let size = k * 5.5, wide;
    const font = () => { g.font = `700 ${size}px "Inter Variable", Inter, sans-serif`; wide = words.map((w) => g.measureText(w).width); return wide.reduce((a, b) => a + b, 0) + (words.length - 1) * size * 0.45 + mark + k * 5; };
    let all = font(); if (all > W * 0.94) { size *= (W * 0.94 - mark - k * 5) / (all - mark - k * 5); all = font(); }
    const x0 = k * 3, h = k * 10, y0 = H - h - k * 3, y = y0 + h / 2; g.fillStyle = !done ? '#16191de6' : ok ? '#007a5b' : '#b3202f'; g.beginPath(); g.roundRect(x0, y0, all, h, k * 2); g.fill();
    let x = x0 + k * 2.5; g.textBaseline = 'middle'; words.forEach((w, i) => { g.fillStyle = hits[i] ? (done ? '#fff' : '#4fe3be') : done && ok ? '#ffd166' : done ? '#ffffff99' : '#fff'; g.fillText(w, x, y); x += wide[i] + size * 0.45; });
    if (!done) return; const m = k * 2; x = x0 + all - k * 2.5 - m * 2; g.strokeStyle = '#fff'; g.lineWidth = k; g.lineJoin = 'round'; g.beginPath();
    if (ok) { g.moveTo(x, y); g.lineTo(x + m * 0.7, y + m * 0.7); g.lineTo(x + m * 2, y - m * 0.8); } else { g.moveTo(x, y - m); g.lineTo(x + m * 2, y + m); g.moveTo(x + m * 2, y - m); g.lineTo(x, y + m); } g.stroke();
  }
  async stop() { const film = await this.recorder.stop(); this.stream.getTracks().forEach((t) => t.stop()); return film; }
}
