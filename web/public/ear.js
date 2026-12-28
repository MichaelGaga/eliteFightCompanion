// Runs beside the sound card. Every 5 ms it says how loud the room is, low and high, and how loud the app itself is. No sound is kept or passed on.
class Ear extends AudioWorkletProcessor {
  constructor() { super(); this.n = 0; this.sum = [0, 0, 0, 0]; this.low = [0, 0, 0, 0]; this.out = []; }
  process([mic, own]) {
    const a = mic[0], b = own[0], size = (a || b)?.length || 128, soft = 1 - Math.exp((-2 * Math.PI * 220) / sampleRate), dark = 1 - Math.exp((-2 * Math.PI * 1200) / sampleRate);
    for (let i = 0; i < size; i++) {
      [a, b].forEach((from, k) => { const x = from ? from[i] : 0; this.low[k] += soft * (x - this.low[k]); this.low[k + 2] += dark * (x - this.low[k + 2]); const h = x - this.low[k + 2]; this.sum[k * 2] += this.low[k] ** 2; this.sum[k * 2 + 1] += h * h; });
      if (++this.n >= sampleRate / 200) { this.out.push([(currentFrame + i) / sampleRate, ...this.sum.map((x) => x / this.n)]); this.sum = [0, 0, 0, 0]; this.n = 0; }
    }
    if (this.out.length >= 6) { this.port.postMessage(this.out); this.out = []; }
    return true;
  }
}
registerProcessor('ear', Ear);
