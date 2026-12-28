// The second thread behind Shrinker in small.js.
import { shrink } from './small.js';
let pen = null;
onmessage = ({ data: { frame, skip, end, width, height } }) => {
  if (end) return close();
  if (skip) return postMessage(null);
  try { pen ??= new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true, alpha: false }); const s = shrink(pen, frame); postMessage(s, [s.data.buffer, s.rgba.buffer]); } catch (e) { console.warn(e); postMessage(null); } finally { frame.close(); }
};
