// The body tracker: finds 33 points on him in each webcam picture, on this PC. Google's MediaPipe, packed with the app.
import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import { median } from '../model/judge.js';
import { blank } from './small.js';

const make = async (files, size, delegate) => PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: `/track/pose_landmarker_${size}.task`, delegate }, runningMode: 'VIDEO', numPoses: 1 });
function graphics() { // is there a real graphics card to lean on?
  try { const g = blank(1, 1).getContext('webgl2'); if (!g) return false; const e = g.getExtension('WEBGL_debug_renderer_info'); return !/swiftshader|basic render|llvmpipe|software/i.test(String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER))); } catch { return false; }
}

export class Tracker {
  // Tries the best way first, and settles for a lighter one only if this PC cannot keep up with the camera.
  // patient: there is no camera to keep up with, so the best one is always right.
  // same: the way another one already settled on, as [size, by].
  async start(video, patient = false, same = null) {
    const files = await FilesetResolver.forVisionTasks('/track/wasm'), ways = same ? [same] : [...(graphics() ? [['full', 'GPU']] : []), ['full', 'CPU'], ['lite', 'CPU']]; let best = null, last = 0;
    for (const [size, by] of ways) {
      let one; try { one = await make(files, size, by); const ms = [];
        for (let i = 0; i < 14; i++) { const a = performance.now(); one.detectForVideo(video, (last = Math.max(last + 1, a))); ms.push(performance.now() - a); await new Promise((r) => setTimeout(r)); }
        const took = median(ms.slice(4)); if (!best || took < best.took * 0.8) { best?.one.close(); best = { one, took, size, by }; } else one.close();
        if (best.took < 60 || patient) break; // the full tracker at 16 pictures a second still judges better than the light one at 30
      } catch (e) { one?.close?.(); console.warn('tracker', size, by, String(e)); }
    }
    if (!best) throw new Error('The body tracker could not start');
    Object.assign(this, { one: best.one, size: best.size, by: best.by, took: best.took, last });
  }
  look(video, ms, W = video.videoWidth, H = video.videoHeight) {
    this.last = Math.max(this.last + 1, ms);
    const r = this.one.detectForVideo(video, this.last), a = r.landmarks[0], b = r.worldLandmarks[0]; if (!a) return null;
    return { p: a.map((q) => [q.x * W, q.y * H, q.visibility ?? 1]), w: b.map((q) => [q.x, q.y, q.z]) };
  }
  close() { this.one?.close(); this.one = null; }
}
