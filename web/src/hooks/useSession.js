// Joins the webcam, the tracker, the voice and the coach, and hands the screen what to show.
import { useCallback, useEffect, useRef, useState } from 'react';
import taught from '../model/taught.json';
import { Coach } from '../model/coach.js';
import { formScore } from '../model/calls.js';
import { Ear } from '../model/ear.js';
import { Gloves, dressed } from '../model/gloves.js';
import { median } from '../model/judge.js';
import { savePoints, saveRound, saveVideo } from '../model/store.js';
import { overlay } from '../ui/overlay.js';
import { Eyes } from './eyes.js';
import { listen } from './listen.js';
import { Recorder } from './recorder.js';
import { Calibration, light, readProfile } from '../model/profile.js';
import { Steady } from '../model/steady.js';
import { Sound } from './sound.js';

const TROUBLE = { NotAllowedError: 'off', NotFoundError: 'none', OverconstrainedError: 'none', NotReadableError: 'busy', AbortError: 'busy' };

export function useSession({ version, onDone }) {
  const [view, setView] = useState({ at: 'off' }), video = useRef(null), lines = useRef(null), on = useRef(null), done = useRef(onDone); done.current = onDone;
  const patch = (x) => setView((v) => ({ ...v, ...x }));

  const stop = useCallback(() => {
    const s = on.current; on.current = null; if (!s) return;
    s.over = true; s.mic?.stop(); s.stream?.getTracks().forEach((t) => t.stop()); s.eyes?.close(); s.sound?.close(); s.lock?.release?.().catch(() => {}); if (video.current) video.current.srcObject = null;
  }, []);
  useEffect(() => stop, [stop]);

  // set: which combos. record: keep a video. hear: listen for the punches too. voice: man or woman. camera: which webcam, or nothing for the usual one. keep: carry on with what the coach already learned.
  const start = useCallback(async ({ handsUp, set, record, hear, voice, camera, keep, angle, calibrate, lead }) => {
    stop(); const s = (on.current = { over: false, set, record, sound: new Sound() }); setView({ at: 'camera' });
    try {
      s.sound.wake(); // the browser allows sound because he has just pressed a button
      try { s.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { ...(camera ? { deviceId: { exact: camera } } : {}), width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 } } }); } catch (e) { if (!s.over) setView({ at: 'trouble', why: TROUBLE[e.name] || 'other', said: e.message }); return; }
      if (s.over) { s.stream.getTracks().forEach((t) => t.stop()); return; }
      const v = video.current; v.srcObject = s.stream; await v.play();
      const track = s.stream.getVideoTracks()[0], cameras = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput').map((d, i) => ({ id: d.deviceId, name: d.label.replace(/ \([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '') || `Camera ${i + 1}` }));
      patch({ at: 'loading', cameras, camera: track.getSettings().deviceId });
      s.ear = keep?.ear || new Ear(); s.loud = [];
      const ears = !hear ? null : (async () => { // no microphone, or a no: it goes by the camera alone
        patch({ hear: 'asking' }); const mic = await listen(s.sound, s.ear, track.getSettings().deviceId, (t, e) => { if (s.coach?.step === 'round' && s.zero) s.loud.push([Math.round((t - s.zero) * 1000), ...e.map((x) => Math.round(10 * Math.log10(x + 1e-10)))]); });
        if (s.over) return mic.stop(); s.mic = mic; patch({ hear: 'on' });
      })().catch((e) => { console.warn('microphone', e.name, e.message); if (!s.over) patch({ hear: 'off' }); });
      s.eyes = new Eyes((x) => s.saw?.(x)); await Promise.all([s.sound.load(voice,calibrate), s.eyes.start(v,calibrate), Promise.race([ears, new Promise((r) => setTimeout(r, 20000))])]); if (s.over) return s.eyes.close();
      if (s.eyes.wasted && track.getSettings().frameRate > 31) await track.applyConstraints({ width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }).catch(() => {}); // twice the pictures it can look at would only slow it down
      track.onended = () => { if (!s.over) { stop(); setView({ at: 'trouble', why: 'gone' }); } };
      s.lock = await navigator.wakeLock?.request('screen').catch(() => null);
      const hooks = { handsUp, say: (l) => s.sound.say(l), sound: (l) => s.sound.play(l) };
      const seconds = Number(new URLSearchParams(location.search).get('seconds')) || undefined; // a shorter round, for the tests
      if (keep?.lead) { s.coach = keep; Object.assign(keep, hooks, { set }); keep.again(); keep.t = keep.seenAt = null; } else s.coach = new Coach({ taught, set, seconds, ...hooks }); s.coach.ear = hear ? s.ear : null;
      const device=track.getSettings().deviceId;
      s.steady=new Steady();
      if (calibrate) s.setup=new Calibration(angle,lead,device,hooks.say,()=>s.sound.play('beep'));
      const profile=readProfile(angle);
      if (!calibrate && profile && profile.camera===device && profile.lead===lead) s.coach.profile=profile;
      s.frames = []; s.shots = []; s.small = Object.assign(document.createElement('canvas'), { width: 360, height: Math.round((360 * v.videoHeight) / v.videoWidth) }); s.pen = s.small.getContext('2d'); s.ticks = [];
      s.took = { track: [], rest: [], late: [] }; s.boxes = []; s.coach.gloveFinder ??= new Gloves();
      patch({ at: 'on', size: [v.videoWidth, v.videoHeight] }); loop(s, v);
    } catch (e) { if (!s.over) { console.error(e); stop(); setView({ at: 'trouble', why: 'other', said: e.message }); } }
  }, [stop]);

  function loop(s, v) {
    let shown = 0, lastShot = 0, glued = false; const pen = lines.current.getContext('2d', { alpha: true });
    const each = (now, info) => {
      if (s.over) return; const at = info?.captureTime ?? now;
      if (info?.presentedFrames) { s.shown ??= [info.presentedFrames, at]; s.camera = [info.presentedFrames, at]; }
      try { s.eyes.look(v, at); } catch (e) { console.warn(e); } next();
    };
    s.saw = ({ at, body, small, picture, track }) => {
      const W = picture.displayWidth, H = picture.displayHeight, began = performance.now(); if (W !== v.videoWidth || H !== v.videoHeight) return picture.close(); // from before the camera changed its size
      s.took.track.push(track); try { const seen = think(began, at / 1000, body, small, picture, W, H); draw(picture, seen, W, H); } finally { picture.close(); } s.took.rest.push(performance.now() - began); s.took.late.push(performance.now() - at);
    };
    // The lines go on the very picture they were found in, so they sit on his hands however fast he is. Too few pictures for that: the lines alone, over the live camera.
    const draw = (picture, seen, W, H) => {
      const c = s.coach, n = rate(s.ticks), g = pen; glued = n >= (glued ? 18 : 22); if (g.canvas.width !== W || g.canvas.height !== H) { g.canvas.width = W; g.canvas.height = H; }
      if (glued) g.drawImage(picture, 0, 0, W, H); else g.clearRect(0, 0, W, H);
      overlay(g, W, H, seen, c.lead, null, boxed(c.watcher, s.eyes.size), chinLine(c));
    };
    // What to make of a picture. This comes a moment after it, always in order.
    const think = (now, t, body, small, picture, W, H) => {
      let detected = dressed(s.coach.gloveFinder, small, body?.p, W, H, s.coach.bag);
      if (s.setup) detected=s.setup.overlay(t,body,detected);
      const seen = s.steady.apply(t,body?.p,detected);
      if (s.coach.step!=='round') {
        const level=light(small);
        if (level!=null) s.light=level;
        s.quality={left:body?.p[15][2]>.45,right:body?.p[16][2]>.45,
          gloves:s.coach.gloveFinder.ready,light:s.light,profile:s.coach.profile?.angle};
      }
      if (s.setup) {
        const a=s.setup;
        a.add(t,body);
        s.ticks.push(now); if (s.ticks.length>40) s.ticks.shift();
        if (now-shown>100) {
          shown=now;
          patch({step:'calibrate',instruction:a.instruction,warn:a.warn,complete:a.complete,saved:a.saved,
            progress:a.step,quality:s.quality,perSecond:rate(s.ticks),fps:filmed(s)});
        }
        return seen;
      }
      if (s.ending) return seen; // the last bell is still ringing
      // The round and replay use capture time, including when inference finishes late.
      s.sound.capture=t;
      const before = s.coach.step; s.coach.picture(t, body, W, H, small, seen); const c = s.coach;
      if (c.step === 'count' && s.record && !s.film) { try { s.film = new Recorder(s.stream, s.sound); } catch (e) { console.warn(e); s.film = { stop: async () => null }; } }
      const box = boxed(c.watcher, s.eyes.size);
      s.ticks.push(performance.now()); if (s.ticks.length > 40) s.ticks.shift();
      if (c.step === 'round') {
        if (before !== 'round') { s.frames = []; s.shots = []; s.boxes = []; s.id = Date.now(); s.zero = t; }
        if (String(s.boxes.at(-1)?.[1] ?? '') !== String(box ?? '')) s.boxes.push([+(t - s.zero).toFixed(2), box?.map((x) => +x.toFixed(4)) ?? null]);
        if (body) s.frames.push([+(t - s.zero).toFixed(3), body.p.flatMap(([x, y, q]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(q * 100) / 100]), body.w.flat().map((x) => Math.round(x * 1000) / 1000), [...seen[15], ...seen[16]].map((x) => Math.round(x * 10) / 10)]);
        if (!s.film?.rec && t - lastShot > 0.062) { // little pictures for the replay, when there is no video to play
          lastShot = t; s.pen.drawImage(picture, 0, 0, s.small.width, s.small.height); const shot = { t, p: seen?.map((q) => [q[0] / W, q[1] / H, q[2]]) }; s.shots.push(shot); s.small.toBlob((b) => { shot.pic = b; }, 'image/jpeg', 0.7); }
      }
      if (now - shown > 60 || c.step !== before) { shown = now; patch({ waiting:c.waiting, hands:c.guard.hands, handsUp:c.handsUp, seconds:c.seconds,
        nextCombo:c.line?.custom ? c.line.custom[c.line.index % c.line.custom.length] : null, quality:s.quality, step: c.step, tip: c.tip, checks: { ...c.checks }, lead: c.lead, countdown: c.countdown, left: c.left, lost: c.lost, chin: chinLine(c), form: formScore(c.calls), filming: !!s.film?.rec, bag: box, hears: !!(s.mic && (s.ear.trusted || s.ear.leads)), call: c.now ? { ...c.now } : null, count: c.calls.length, ticks: c.calls.filter((x) => x.ok).length, perSecond: rate(s.ticks), fps: filmed(s) }); }
      if (c.step === 'done') { s.ending = true; finish(s, v); }
      return seen;
    };
    const next = () => (v.requestVideoFrameCallback ? v.requestVideoFrameCallback(each) : requestAnimationFrame(each));
    next();
  }
  const chinLine = (c) => (c.checks.bend && ['count', 'round'].includes(c.step) ? c.form.line : null); // from here on his head turns red when his chin comes up
  const boxed = (b, { width, height }) => (b?.found && b.hits.length > 1 ? [b.box.x / width, b.box.y / height, b.box.w / width, b.box.h / height] : null); // where it has found his bag, 0 to 1
  const filmed = (s) => (s.camera && s.camera[1] > s.shown[1] ? Math.round((1000 * (s.camera[0] - s.shown[0])) / (s.camera[1] - s.shown[1])) : 0); // what the camera itself gives
  const rate = (ticks) => (ticks.length < 5 ? 0 : Math.round((1000 * (ticks.length - 1)) / (ticks.at(-1) - ticks[0])));

  async function finish(s, v) {
    const c = s.coach, round = { id: String(s.id), at: s.id, version, handsUp: !!c.handsUp, set: Array.isArray(s.set) ? 'custom' : s.set, seconds: c.seconds, lead: c.lead, bag: c.bag, sure: c.sure, arm: c.limbs.size, chin: c.form.line, guard: c.form.hand, size: [v.videoWidth, v.videoHeight], tracker: `${s.eyes.way.join(' ')}${s.eyes.pool.length > 1 ? ' x2' : ''}`, perSecond: rate(s.ticks), camera: filmed(s), took: Object.fromEntries(Object.entries(s.took).map(([k, l]) => [k, Math.round(median(l.slice(-600)))])), watched: c.calls.some((x) => x.by === 'bag') ? 'bag' : 'arms', heard: !s.mic ? 'no microphone' : s.ear.trusted || s.ear.leads ? 'yes' : 'not sure enough', calls: c.calls.map((x) => ({ ...x, at: +(x.at - s.zero).toFixed(2) })), checked: {} };
    const shots = s.shots.map((x) => ({ ...x, t: x.t - s.zero })), points = { id: round.id, frames: s.frames, boxes: s.boxes, loud: s.loud };
    await new Promise((r) => setTimeout(r, 1800)); // let "Time" be heard, and the last little picture be packed
    const film = await s.film?.stop(); if (s.over) return; shots.forEach((x, i) => { x.pic = s.shots[i].pic; }); stop(); let oops = '';
    try { await saveRound(round); await savePoints(round.id, points); } catch { oops = 'This round could not be saved to disk.'; }
    if (s.record && !oops) try { round.audioSynced = !s.film.unsynced; round.video = await saveVideo(round.id, s.film.kind, film); round.videoAt = +(s.zero - s.film.from).toFixed(3); round.draw = true; await saveRound(round); } catch (e) { delete round.video; delete round.draw; oops = 'The round is saved, but its video could not be.'; } // the one with the tracker on it is made afterwards, from what was saved
    if (!oops && s.film?.unsynced) oops='Saved the original recording. Audio timing could not be corrected on this PC.';
    done.current({ round, shots: round.video ? null : shots, points, coach: c, oops });
  }
  const saveProfile=()=>{
    try { return on.current?.setup?.save(); }
    catch { patch({saveError:'Could not save on this device. Check local storage.'}); return false; }
  };
  return { view, video, lines, start, stop, saveProfile, retryStep:()=>on.current?.setup?.repeat() };
}
