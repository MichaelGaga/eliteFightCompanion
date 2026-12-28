// Draws the tracker onto a video that already exists. Goes through the file picture by picture, so none is skipped on a slow PC.
import { callAt } from '../model/calls.js';
import { saveOther, saveRound, saveVideo } from '../model/store.js';
import { Gloves, dressed } from '../model/gloves.js';
import { overlay } from '../ui/overlay.js';
import { shrink, smallFor } from './small.js';
import { Tracker } from './tracker.js';

const BIGGEST = 1920, STOPPED = 'stopped';
const cannot = 'This PC can’t open that kind of video. An MP4 works best. On an iPhone, set Camera > Formats to Most Compatible before you film.';

// file: any video. round: the round it belongs to, if it is one of ours, so its calls and lead hand go on too.
// canvas: where the work shows. onDone(percent). signal: stops it halfway. Answers { name, film, seen, silent }.
export async function drawOnVideo({ file, round, canvas, onPercent, signal }) {
  const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output, Quality } = await import('mediabunny');
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS }), tracker = new Tracker(); let work = null;
  const stop = () => { work?.cancel(); }; signal.addEventListener('abort', stop); const check = () => { if (signal.aborted) throw new Error(STOPPED); };
  try {
    const track = await input.getPrimaryVideoTrack().catch(() => null); check(); if (!track || !(await track.canDecode())) throw new Error(cannot);
    const w = await track.getDisplayWidth(), h = await track.getDisplayHeight(), k = Math.min(1, BIGGEST / Math.max(w, h)), even = (x) => Math.max(2, Math.round((x * k) / 2) * 2), W = even(w), H = even(h);
    canvas.width = W; canvas.height = H; const g = canvas.getContext('2d', { alpha: false }); await tracker.start(canvas, true); check();
    let all = 0, found = 0; const gloves = new Gloves(); gloves.arm = round?.arm || null; const peek = smallFor(W, H); const target = new BufferTarget();
    work = await Conversion.init({
      input, output: new Output({ format: new Mp4OutputFormat(), target }),
      video: { codec: 'avc', quality: new Quality('high'), width: W, height: H, fit: 'fill', forceTranscode: true, allowTransformationMetadata: false,
        process: (picture) => {
          picture.draw(g, 0, 0, W, H); const body = tracker.look(canvas, picture.timestamp * 1000, W, H); all++; if (body) found++;
          const seen = dressed(gloves, shrink(peek, canvas), body?.p, W, H, round?.bag);
          overlay(g, W, H, seen, round?.lead || 'L', round ? callAt(round.calls, picture.timestamp - (round.videoAt || 0)) : null, null, round?.chin); return canvas;
        } },
    });
    check(); if (!work.isValid || !work.utilizedTracks.some((t) => t.isVideoTrack())) throw new Error(cannot);
    const silent = work.discardedTracks.some((d) => d.track.isAudioTrack()); // had sound that could not come along
    work.onProgress = (x) => onPercent(Math.min(99, Math.round(x * 100))); await work.execute(); check(); if (!all) throw new Error(cannot);
    const film = new Blob([target.buffer], { type: 'video/mp4' }); let name;
    if (round) { name = await saveVideo(round.id, 'mp4', film, true); await saveRound({ ...round, drawn: name }); } else name = await saveOther(file.name, film);
    onPercent(100); return { name, film, seen: Math.round((100 * found) / all), silent };
  } catch (e) { throw signal.aborted ? new Error(STOPPED) : e; } finally { signal.removeEventListener('abort', stop); tracker.close(); input.dispose?.(); }
}
