// Makes the video with the tracker on it for a round he has just done, while he looks at his replay. Drawing it during the round took pictures away from the tracker.
// It steps aside as soon as he starts another round, and picks up again afterwards.
import { useEffect, useRef, useState } from 'react';
import { call, changeRound } from '../model/store.js';
import { drawOnVideo } from './onVideo.js';

export function useDrawn({ rounds, busy, onDone }) {
  const [now, setNow] = useState(null), told = useRef(onDone), next = busy ? null : rounds.find((r) => r.draw && r.video && !r.drawn)?.id ?? null; told.current = onDone; // now: { id, percent }
  useEffect(() => {
    if (!next) return; const off = new AbortController(), round = rounds.find((r) => r.id === next); setNow({ id: next, percent: 0 });
    (async () => {
      const [points, r] = await Promise.all([call(`/api/rounds/${next}/points`), fetch(`/api/rounds/${next}/video`)]); if (!r.ok) throw new Error('its video is gone');
      const file = new File([await r.blob()], round.video); if (off.signal.aborted) return;
      await drawOnVideo({ file, round, points, canvas: document.createElement('canvas'), onPercent: (percent) => !off.signal.aborted && setNow({ id: next, percent }), signal: off.signal });
    })().catch(async (e) => { if (off.signal.aborted) return; console.warn('tracker video', e.message); await changeRound(next, { draw: undefined }).catch(() => {}); }) // the button on the home screen can still make it
      .finally(() => { if (off.signal.aborted) return; setNow(null); told.current(next); });
    return () => { off.abort(); setNow(null); };
  }, [next]);
  return now;
}
