// Draws the tracker onto a video that already exists. Goes through the file picture by picture, so none is skipped on a slow PC.
import { Steady } from '../model/steady.js';
import { callAt } from '../model/calls.js';
import { bodyAt, boxAt } from '../model/frames.js';
import { changeRound, saveOther, saveVideo } from '../model/store.js';
import { Gloves, dressed } from '../model/gloves.js';
import { overlay } from '../ui/overlay.js';
import { shrink, smallFor } from './small.js';
import { Tracker } from './tracker.js';

const speed = (r) => `Tracked ${r.perSecond} pictures a second${r.camera ? ` of ${r.camera}` : ''}${r.took ? `, ${r.took.track} ms each${r.took.late ? `, shown ${r.took.late} ms later` : ''}` : ''}, ${r.tracker}`;
const BIGGEST = 1920, STOPPED = 'stopped';
const cannot = 'This PC can’t open that kind of video. An MP4 works best. On an iPhone, set Camera > Formats to Most Compatible before you film.';

// file: any video. round: the round it belongs to, if it is one of ours, so its calls and lead hand go on too.
// canvas: where the work shows. onDone(percent). signal: stops it halfway. Answers { name, film, seen, silent }.
// points: what the tracker saw during that round, so it need not look again.
export async function drawOnVideo({ file, round, points, canvas, onPercent, signal }) {
  const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output, Quality } = await import('mediabunny');
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS }), tracker = points?.frames?.length ? null : new Tracker(); let work = null;
  const stop = () => { work?.cancel(); }; signal.addEventListener('abort', stop); const check = () => { if (signal.aborted) throw new Error(STOPPED); };
  try {
    const track = await input.getPrimaryVideoTrack().catch(() => null); check(); if (!track || !(await track.canDecode())) throw new Error(cannot);
    const w = await track.getDisplayWidth(), h = await track.getDisplayHeight(), k = Math.min(1, BIGGEST / Math.max(w, h)), even = (x) => Math.max(2, Math.round((x * k) / 2) * 2), W = even(w), H = even(h);
    canvas.width = W; canvas.height = H; const g = canvas.getContext('2d', { alpha: false }); await tracker?.start(canvas, true); check();
    let all = 0, found = 0; const steady=new Steady(), gloves = new Gloves(); gloves.arm = round?.arm || null; const peek = smallFor(W, H); const target = new BufferTarget();
    work = await Conversion.init({
      input, output: new Output({ format: new Mp4OutputFormat(), target }),
      video: { codec: 'avc', quality: new Quality('high'), width: W, height: H, fit: 'fill', forceTranscode: true, allowTransformationMetadata: false,
        process: (picture) => {
          picture.draw(g, 0, 0, W, H); all++; const t = picture.timestamp - (round?.videoAt || 0), call = round ? callAt(round.calls, t) : null;
          if (!tracker) { const k = [W / round.size[0], H / round.size[1]], p = bodyAt(points.frames, t)?.map(([x, y, q]) => [x * k[0], y * k[1], q]); if (p) found++; overlay(g, W, H, p, round.lead, call, boxAt(points.boxes, t), round.chin, speed(round)); return canvas; }
          const body = tracker.look(canvas, picture.timestamp * 1000, W, H); if (body) found++;
          overlay(g, W, H, steady.apply(t,body?.p,dressed(gloves, shrink(peek, canvas), body?.p, W, H, round?.bag)), round?.lead || 'L', call, null, round?.chin); return canvas;
        } },
    });
    check(); if (!work.isValid || !work.utilizedTracks.some((t) => t.isVideoTrack())) throw new Error(cannot);
    const silent = work.discardedTracks.some((d) => d.track.isAudioTrack()); // had sound that could not come along
    work.onProgress = (x) => onPercent(Math.min(99, Math.round(x * 100))); await work.execute(); check(); if (!all) throw new Error(cannot);
    const film = new Blob([target.buffer], { type: 'video/mp4' }); let name;
    if (round) { name = await saveVideo(round.id, 'mp4', film, true); await changeRound(round.id, { drawn: name, drawnAt: round.videoAt || 0, draw: undefined }); } else name = await saveOther(file.name, film);
    onPercent(100); return { name, film, seen: Math.round((100 * found) / all), silent };
  } catch (e) { throw signal.aborted ? new Error(STOPPED) : e; } finally { signal.removeEventListener('abort', stop); tracker?.close(); input.dispose?.(); }
}
