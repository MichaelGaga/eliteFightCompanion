// Joins the webcam, the tracker, the voice and the coach, and hands the screen what to show.
import { useCallback, useEffect, useRef, useState } from 'react';
import taught from '../model/taught.json';
import { SMALL } from '../model/bag.js';
import { Coach } from '../model/coach.js';
import { median } from '../model/judge.js';
import { savePoints, saveRound, saveVideo } from '../model/store.js';
import { Drawn, Recorder } from './recorder.js';
import { Sound } from './sound.js';
import { Tracker } from './tracker.js';

const TROUBLE = { NotAllowedError: 'off', NotFoundError: 'none', OverconstrainedError: 'none', NotReadableError: 'busy', AbortError: 'busy' };

export function useSession({ version, onDone }) {
  const [view, setView] = useState({ at: 'off' }), video = useRef(null), on = useRef(null), done = useRef(onDone); done.current = onDone;
  const patch = (x) => setView((v) => ({ ...v, ...x }));

  const stop = useCallback(() => {
    const s = on.current; on.current = null; if (!s) return;
    s.over = true; s.stream?.getTracks().forEach((t) => t.stop()); s.tracker?.close(); s.sound?.close(); s.lock?.release?.().catch(() => {}); if (video.current) video.current.srcObject = null;
  }, []);
  useEffect(() => stop, [stop]);

  // set: which combos. record: keep a video. camera: which webcam, or nothing for the usual one. keep: carry on with what the coach already learned.
  const start = useCallback(async ({ set, record, camera, keep }) => {
    stop(); const s = (on.current = { over: false, set, record, sound: new Sound() }); setView({ at: 'camera' });
    try {
      s.sound.wake(); // the browser allows sound because he has just pressed a button
      try { s.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { ...(camera ? { deviceId: { exact: camera } } : {}), width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } }); } catch (e) { if (!s.over) setView({ at: 'trouble', why: TROUBLE[e.name] || 'other', said: e.message }); return; }
      if (s.over) { s.stream.getTracks().forEach((t) => t.stop()); return; }
      const v = video.current; v.srcObject = s.stream; await v.play();
      const track = s.stream.getVideoTracks()[0], cameras = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput').map((d, i) => ({ id: d.deviceId, name: d.label.replace(/ \([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '') || `Camera ${i + 1}` }));
      patch({ at: 'loading', cameras, camera: track.getSettings().deviceId });
      s.tracker = new Tracker(); await Promise.all([s.sound.load(), s.tracker.start(v)]); if (s.over) return s.tracker.close();
      track.onended = () => { if (!s.over) { stop(); setView({ at: 'trouble', why: 'gone' }); } };
      s.lock = await navigator.wakeLock?.request('screen').catch(() => null);
      const hooks = { say: (l) => s.sound.say(l), sound: (l) => s.sound.play(l) };
      const seconds = Number(new URLSearchParams(location.search).get('seconds')) || undefined; // a shorter round, for the tests
      if (keep?.lead) { s.coach = keep; Object.assign(keep, hooks, { set }); keep.again(); keep.t = keep.seenAt = null; } else s.coach = new Coach({ taught, set, seconds, ...hooks });
      s.frames = []; s.shots = []; s.small = Object.assign(document.createElement('canvas'), { width: 360, height: Math.round((360 * v.videoHeight) / v.videoWidth) }); s.pen = s.small.getContext('2d'); s.ticks = [];
      s.peek = Object.assign(document.createElement('canvas'), { width: SMALL, height: Math.round((SMALL * v.videoHeight) / v.videoWidth) }).getContext('2d', { willReadFrequently: true, alpha: false });
      patch({ at: 'on', size: [v.videoWidth, v.videoHeight] }); loop(s, v);
    } catch (e) { if (!s.over) { console.error(e); stop(); setView({ at: 'trouble', why: 'other', said: e.message }); } }
  }, [stop]);

  function loop(s, v) {
    let shown = 0, lastShot = 0;
    const each = (now, info) => {
      if (s.over) return;
      const at = info?.captureTime ?? now, t = at / 1000, W = v.videoWidth, H = v.videoHeight;
      let body = null; try { body = s.tracker.look(v, at); } catch (e) { console.warn(e); }
      if (s.ending) { s.drawn?.picture(v, body?.p, s.coach.lead, null); return next(); } // the last bell is still ringing
      const before = s.coach.step; s.coach.picture(t, body, W, H, grey(s.peek, v)); const c = s.coach;
      if (c.step === 'count' && s.record && !s.film) { try { s.film = new Recorder(s.stream, s.sound); } catch (e) { console.warn(e); s.film = { stop: async () => null }; } if (s.film.rec) try { s.drawn = new Drawn(v, s.sound); } catch (e) { console.warn(e); } }
      s.drawn?.picture(v, body?.p, c.lead, c.step === 'round' ? c.now : null, boxed(c.watcher, s.peek.canvas));
      s.ticks.push(performance.now()); if (s.ticks.length > 40) s.ticks.shift();
      if (c.step === 'round') {
        if (before !== 'round') { s.frames = []; s.shots = []; s.id = Date.now(); s.zero = t; }
        if (body) s.frames.push([+(t - s.zero).toFixed(3), body.p.flatMap(([x, y, q]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(q * 100) / 100]), body.w.flat().map((x) => Math.round(x * 1000) / 1000)]);
        if (t - lastShot > 0.062) { lastShot = t; s.pen.drawImage(v, 0, 0, s.small.width, s.small.height); const shot = { t, p: body?.p.map((q) => [q[0] / W, q[1] / H]) }; s.shots.push(shot); s.small.toBlob((b) => { shot.pic = b; }, 'image/jpeg', 0.7); }
      }
      if (now - shown > 60 || c.step !== before) { shown = now; patch({ step: c.step, tip: c.tip, checks: { ...c.checks }, lead: c.lead, countdown: c.countdown, left: c.left, lost: c.lost, filming: !!s.film?.rec, bag: boxed(c.watcher, s.peek.canvas), call: c.now ? { ...c.now } : null, count: c.calls.length, ticks: c.calls.filter((x) => x.ok).length, perSecond: rate(s.ticks), body: body ? body.p.map((q) => [q[0] / W, q[1] / H, q[2]]) : null }); }
      if (c.step === 'done') { s.ending = true; finish(s, v); }
      next();
    };
    const next = () => (v.requestVideoFrameCallback ? v.requestVideoFrameCallback(each) : requestAnimationFrame(each));
    next();
  }
  function grey(g, v) { const { width: w, height: h } = g.canvas; g.drawImage(v, 0, 0, w, h); const from = g.getImageData(0, 0, w, h).data, data = new Uint8Array(w * h); for (let i = 0, j = 0; i < data.length; i++, j += 4) data[i] = (from[j] * 77 + from[j + 1] * 150 + from[j + 2] * 29) >> 8; return { data, w, h }; }
  const boxed = (b, { width, height }) => (b?.found && b.hits.length > 1 ? [b.box.x / width, b.box.y / height, b.box.w / width, b.box.h / height] : null); // where it has found his bag, 0 to 1
  const rate = (ticks) => (ticks.length < 5 ? 0 : Math.round(1000 / median(ticks.slice(1).map((x, i) => x - ticks[i]))));

  async function finish(s, v) {
    const c = s.coach, round = { id: String(s.id), at: s.id, version, set: s.set, seconds: c.seconds, lead: c.lead, bag: c.bag, sure: c.sure, size: [v.videoWidth, v.videoHeight], tracker: `${s.tracker.size} ${s.tracker.by}`, perSecond: rate(s.ticks), watched: c.onBag ? 'bag' : 'arms', calls: c.calls.map((x) => ({ ...x, at: +(x.at - s.zero).toFixed(2) })), checked: {} };
    const shots = s.shots.map((x) => ({ ...x, t: x.t - s.zero })), points = { id: round.id, frames: s.frames };
    await new Promise((r) => setTimeout(r, 1800)); // let "Time" be heard, and the last little picture be packed
    const [film, drawn] = await Promise.all([s.film?.stop(), s.drawn?.stop()]); shots.forEach((x, i) => { x.pic = s.shots[i].pic; }); stop(); let oops = '';
    try { await saveRound(round); await savePoints(round.id, points); } catch { oops = 'This round could not be saved to disk.'; }
    if (s.record && !oops) try { round.video = await saveVideo(round.id, s.film.kind, film); round.videoAt = +(s.zero - s.film.from).toFixed(3); if (drawn) round.drawn = await saveVideo(round.id, s.drawn.kind, drawn, true).catch(() => { oops = 'The video is saved, but the one with the tracker on it could not be.'; }); if (round.drawn) round.drawnAt = +(s.zero - s.drawn.recorder.from).toFixed(3); await saveRound(round); } catch (e) { delete round.video; delete round.drawn; delete round.drawnAt; oops = 'The round is saved, but its video could not be.'; }
    done.current({ round, shots, points, coach: c, oops });
  }
  return { view, video, start, stop };
}
