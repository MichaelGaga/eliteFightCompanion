// Punch calls are bundled MP3s and coaching prompts are generated at build time, so it is instant and works with no internet. Bell, beeps and ticks are made here.
import prompts from '../model/calibration.json' with { type: 'json' };
import { PUNCH } from '../model/calls.js';

export const LINES = [...Object.keys(PUNCH), 'jab jab', 'back', 'closer', 'side', 'stretch', 'bend', 'jabs', 'crosses', 'redo', 'gloves', 'ready', 'lost', 'time', 'chin', 'hands', 'both'];
export const VOICES = { man: 'Man', woman: 'Woman', numbers: 'Numbers' };
const file = (who, line) => {
  if (Object.hasOwn(PUNCH, line)) return `/calls/${who === 'numbers' ? PUNCH[line].number : line}.mp3`;
  if (line === 'jab jab') return '/calls/jab-jab.mp3';
  return `/say/${who === 'woman' ? 'woman' : 'man'}/${line}.wav`;
};
let sample; export const hearVoice = (who) => { sample?.pause(); sample = new Audio(file(who, who === 'numbers' ? 'jab' : 'ready')); sample.play().catch(() => {}); };
export class Sound {
  constructor() { this.ctx = new AudioContext(); this.out = this.ctx.createGain(); this.out.connect(this.ctx.destination); this.voice = {}; this.playing = []; }
  async load(who, calibrate=false) { await Promise.all((calibrate ? Object.keys(prompts) : LINES.filter(k => who !== 'numbers' || k !== 'jab jab')).map(async (k) => { const r = await fetch(file(who, k)); if (!r.ok) throw new Error('The voice is missing'); this.voice[k] = await this.ctx.decodeAudioData(await r.arrayBuffer()); })); }
  wake() { return this.ctx.resume(); }
  say(line) { // answers how long it takes to say
    const clips = this.voice[line] ? [this.voice[line]] : line.split(' ').map(k => this.voice[k]);
    if (clips.some(b => !b)) return 0;
    this.events?.push({at:this.capture ?? performance.now()/1000,kind:'say',line});
    for (const source of this.playing) source.stop(this.when ?? 0);
    const start = this.when ?? this.ctx.currentTime;
    let duration = 0;
    this.playing = clips.map(buffer => {
      const source = this.ctx.createBufferSource();
      source.buffer = buffer; source.connect(this.out); source.start(start + duration);
      duration += buffer.duration;
      return source;
    });
    if (this.when == null) window.dispatchEvent(new CustomEvent('said', { detail: line }));
    return duration;
  }
  tone(from, to, at, long, loud = 0.35, type = 'sine') {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = (this.when ?? c.currentTime) + at; o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + long);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + long); o.connect(g).connect(this.out); o.start(t); o.stop(t + long + 0.02);
  }
  play(what) {
    this.events?.push({at:this.capture ?? performance.now()/1000,kind:'play',line:what});
    if (what === 'tick') { this.tone(880, 880, 0, 0.09); this.tone(1320, 1320, 0.08, 0.16); }
    if (what === 'cross') this.tone(190, 120, 0, 0.32, 0.4, 'square');
    if (what === 'beep') this.tone(660, 660, 0, 0.16);
    if (what === 'clap') [0, 0.16].forEach((at) => this.tone(1900, 900, at, 0.05, 0.5, 'triangle'));
    if (what === 'bell') [0, 0.32, 0.64].forEach((at) => [1, 2.76, 5.4].forEach((k, i) => this.tone(620 * k, 612 * k, at, 1.3 / (i + 1), 0.3 / (i + 1))));
  }
  track() { const d = this.ctx.createMediaStreamDestination(); this.out.connect(d); return d.stream.getAudioTracks(); } // the same sound, for the recording. The microphone is never in it.
  close() { this.ctx.close().catch(() => {}); }
}
