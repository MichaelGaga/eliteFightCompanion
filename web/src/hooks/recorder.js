// Records the round: a picture with the coach's voice, bell and ticks. Never the microphone. It goes to this PC's Videos folder.
import { syncFilm } from './sync.js';
const KINDS = [['video/mp4;codecs="avc1.42E01F,mp4a.40.2"', 'mp4'], ['video/mp4;codecs="avc1.42E01F,opus"', 'mp4'], ['video/webm;codecs="vp8,opus"', 'webm']];
export class Recorder {
  constructor(stream, sound) {
    const [type, kind] = KINDS.find(([t]) => MediaRecorder.isTypeSupported(t)) || []; if (!type) throw new Error('This browser cannot record');
    this.sound=sound;
    this.from=performance.now()/1000;
    sound.events=[{at:sound.capture ?? this.from,kind:'say',line:'ready'}];
    this.kind = kind; this.parts = []; this.rec = new MediaRecorder(new MediaStream([...stream.getVideoTracks(), ...sound.track()]), { mimeType: type, videoBitsPerSecond: (stream.getVideoTracks()[0]?.getSettings().frameRate || 30) > 40 ? 5e6 : 3e6 });
    this.rec.ondataavailable = (e) => { if (e.data.size) this.parts.push(e.data); }; this.rec.start(1000);
  }
  stop() { return new Promise((done) => { if (this.rec.state === 'inactive') return done(this.film()); this.rec.onstop = () => done(this.film()); this.rec.stop(); }); }
  async film() {
    if (!this.parts.length) return null;
    const original=new Blob(this.parts,{type:'video/'+this.kind});
    try { return await syncFilm(original,this.kind,this.sound,this.from); }
    catch (error) { this.unsynced=true; console.warn('Coach audio sync',error); return original; }
  }
}
