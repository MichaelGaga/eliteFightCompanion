// Records the round: a picture with the coach's voice, bell and ticks. Never the microphone. It goes to this PC's Videos folder.
import { overlay } from '../ui/overlay.js';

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
  picture(video, p, lead, call, bag, chin) {
    const g = this.pen, W = this.canvas.width, H = this.canvas.height; g.drawImage(video, 0, 0, W, H);
    overlay(g, W, H, p, lead, call, bag, chin);
  }
  async stop() { const film = await this.recorder.stop(); this.stream.getTracks().forEach((t) => t.stop()); return film; }
}
