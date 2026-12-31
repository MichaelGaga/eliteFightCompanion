// Plays a round's recording with what the camera saw drawn over it: the dots, the call, each punch as it landed, and the tick or cross.
// clip: loop one part, [from, to] in round time. Without it, the whole round plays, with sound.
import { useEffect, useRef, useState } from 'react';
import { callAt, clock, formText } from '../model/calls.js';
import { bodyAt } from '../model/frames.js';
import { Body } from './Body.jsx';
import { Button, Tags } from './parts.jsx';
import { Words } from './Words.jsx';

export function Film({ round, frames, clip, onCall }) {
  const v = useRef(null), [t, setT] = useState(0), [on, setOn] = useState(true), [bad, setBad] = useState(false), off = round.videoAt || 0, [W, H] = round.size, end = round.calls.length ? Math.max(round.seconds, round.calls.at(-1).at + 4) : round.seconds;
  // Release the streaming request when leaving review. Windows can otherwise
  // keep the recording open until the detached player is garbage collected.
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    el.src = `/api/rounds/${round.id}/video`;
    return () => { el.pause(); el.removeAttribute('src'); el.load(); };
  }, [round.id]);
  const want = useRef(clip); want.current = clip;
  useEffect(() => { const el = v.current; if (!el) return; el.muted = !!clip; el.currentTime = off + (clip ? clip[0] : 0); el.play().catch(() => {}); setOn(true); }, [clip?.[0], clip?.[1], off]);
  useEffect(() => {
    let id; const each = () => { const el = v.current; if (el) { const at = el.currentTime - off, c = want.current; if (c && !el.seeking && (at > c[1] || at < c[0] - 0.6 || el.ended)) { el.currentTime = off + c[0]; if (el.paused) el.play().catch(() => {}); } setT(at); } id = requestAnimationFrame(each); };
    id = requestAnimationFrame(each); return () => cancelAnimationFrame(id);
  }, [off]);
  const live = callAt(round.calls, t), told = live?.done;
  const body = bodyAt(frames, t)?.map(([x, y, q]) => [x / W, y / H, q]);
  const jump = (to) => { v.current.currentTime = off + to; };
  useEffect(() => { if (live && onCall) onCall(live.n); }, [live?.n]);
  if (bad) return <div className="replay" style={{ aspectRatio: `${W} / ${H}` }}><p>The video for this round is not in the videos folder any more.</p></div>;
  return <div className="film">
    <div className="replay" style={{ aspectRatio: `${W} / ${H}` }}><video ref={v} playsInline preload="auto" onError={() => setBad(true)} onEnded={() => !clip && setOn(false)} /><div className="flip"><Body p={body} W={W} H={H} lead={round.lead} chin={round.chin} /></div>
      {live && <div className={`over ${told ? (live.ok ? 'yes' : 'no') : ''}`}><Words call={live.call} hits={live.hits} done={told} /><Tags of={formText(live.form)} /></div>}</div>
    {!clip && <div className="row"><Button look="line" className="tight" icon={on ? 'stop' : 'play'} onClick={() => { const el = v.current; if (el.paused) { el.play(); setOn(true); } else { el.pause(); setOn(false); } }}>{on ? 'Pause' : 'Play'}</Button><input className="grow" type="range" aria-label="Where in the round" min="0" max={end} step="0.1" value={Math.min(end, Math.max(0, t))} onChange={(e) => jump(Number(e.target.value))} /><b className="clockText">{clock(Math.max(0, t))}</b></div>}
  </div>;
}
