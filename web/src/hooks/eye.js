// One tracker in a thread of its own, so looking at a picture never holds up the screen, the voice or the clock.
// In: { picture, same } once to start, then { n, at, picture }. Out: { ready }, then for each picture { free } when it can take another, and { n, body, small, picture, track }.
import { Shrinker } from './small.js';
import { Tracker } from './tracker.js';

const tracker = new Tracker(); let peek = null;
onmessage = async ({ data: { n, at, picture, same, calibrating } }) => {
  const W = picture.displayWidth, H = picture.displayHeight;
  if (n === undefined) {
    try { await tracker.start(picture, calibrating, same); peek = new Shrinker(W, H); postMessage({ ready: { way: [tracker.size, tracker.by], took: tracker.took, size: peek.size } }); } catch (e) { postMessage({ failed: String(e?.message || e) }); }
    return picture.close();
  }
  let body, small, left = 2; const began = performance.now(), out = { n, body: null, small: null, picture, track: 0 };
  const done = () => { if (--left) return; postMessage(out, [picture, ...(out.small ? [out.small.data.buffer, out.small.rgba.buffer] : [])]); };
  peek.ask(picture, (x) => { small = x; out.small = small; done(); }); // the small copy is under way while the tracker works
  try { body = tracker.look(picture, at, W, H); } catch (e) { console.warn(e); } out.body = body || null; out.track = performance.now() - began;
  postMessage({ free: true }); done();
};
