// A small copy of a picture, in colour and in grey, for the parts that look at pixels: the bag and the gloves.
import { SMALL } from '../model/bag.js';
export const smallFor = (W, H) => Object.assign(document.createElement('canvas'), { width: SMALL, height: Math.round((SMALL * H) / W) }).getContext('2d', { willReadFrequently: true, alpha: false });
export function shrink(g, from) {
  const { width, height } = g.canvas; g.drawImage(from, 0, 0, width, height); const rgba = g.getImageData(0, 0, width, height).data, data = new Uint8Array(width * height);
  for (let i = 0, j = 0; i < data.length; i++, j += 4) data[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
  return { data, rgba, width, height };
}

// The same, live, on a second thread: reading a picture back from the graphics card can take longer than the body tracker has to spare.
// ask(frame, done): done gets the small copy, or null when it is already three pictures behind. It keeps their order.
export class Shrinker {
  constructor(W, H) {
    this.size = { width: SMALL, height: Math.round((SMALL * H) / W) }; this.asked = [];
    try { this.worker = new Worker(new URL('./shrinker.js', import.meta.url), { type: 'module' }); this.worker.onmessage = (e) => this.worker && this.asked.shift()?.(e.data); this.worker.onerror = (e) => { console.warn('small pictures', e.message); this.worker = null; this.asked.splice(0).forEach((f) => f(null)); }; } catch (e) { console.warn('small pictures', e); }
    this.here = this.worker ? null : smallFor(W, H);
  }
  ask(frame, done) {
    if (!this.worker || !frame.clone) { this.here ??= Object.assign(document.createElement('canvas'), this.size).getContext('2d', { willReadFrequently: true, alpha: false }); return done(shrink(this.here, frame)); }
    if (this.asked.length > 2) return this.asked.push(done) && this.worker.postMessage({ skip: true });
    this.asked.push(done); const copy = frame.clone(); this.worker.postMessage({ frame: copy, ...this.size }, [copy]);
  }
  close() { this.worker?.postMessage({ end: true }); this.worker = null; this.asked.splice(0).forEach((f) => f(null)); } // it finishes what it holds, then ends itself
}
