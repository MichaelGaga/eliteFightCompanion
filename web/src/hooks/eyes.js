// Looks at the webcam's pictures as fast as this PC can: one tracker, or two taking turns when that is really quicker.
// Always the newest picture next, so it never falls behind. The answers come back in order.
const LEAST = 1.25, TRY = 10, SLOW = 40; // how much quicker two must be, pictures each for that test, and pictures a second under which a 60 a second camera is a waste

// Lets it finish and hand back the picture it is on, because the camera has only a few to go round.
const retire = (w) => { w.onmessage = ({ data }) => data.picture?.close(); setTimeout(() => w.terminate(), 600); };

export class Eyes {
  constructor(seen) { this.seen = seen; this.pool = []; this.n = 0; this.due = 0; this.done = new Map(); this.next = null; }
  // seen({ at, body, small, picture, track }) must close the picture.
  async start(video, calibrating=false) {
    this.calibrating=calibrating;
    const one = await this.open(video); if (this.over) return; Object.assign(this, { way: one.way, took: one.took, size: one.size, each: 1000 / one.took }); this.pool = [one];
    if (calibrating || one.took < 13 || (navigator.hardwareConcurrency || 4) < 4) return; // quick enough for a camera at 60, or no room for a second
    const two = await this.open(video, one.way).catch((e) => console.warn('second tracker', e)); if (!two || this.over) return;
    const alone = await this.race([one], video), both = await this.race([one, two], video); this.each = Math.max(alone, both);
    if (both > alone * LEAST) this.pool.push(two); else retire(two.worker);
  }
  open(video, same) {
    return new Promise((yes, no) => {
      const one = { worker: new Worker(new URL('./eye.js', import.meta.url)) }, picture = new VideoFrame(video, { timestamp: 0 }); (this.all ??= []).push(one.worker);
      one.worker.onerror = (e) => no(new Error(e.message || 'The body tracker could not start')); one.worker.onmessage = ({ data }) => (data.ready ? yes(Object.assign(one, data.ready)) : no(new Error(data.failed))); one.worker.postMessage({ picture, same, calibrating:this.calibrating }, [picture]);
    });
  }
  // Pictures a second with these ones working side by side.
  async race(some, video) {
    const began = performance.now(); let at = (this.clock = (this.clock || 0) + 1e3);
    await Promise.all(some.map((one) => new Promise((yes) => { let left = TRY; const go = () => { if (!left-- || this.over) return yes(); const picture = new VideoFrame(video, { timestamp: 0 }); one.worker.postMessage({ n: -1, at: (at += 16), picture }, [picture]); }; one.worker.onmessage = ({ data }) => { data.picture?.close(); if (data.free) go(); }; go(); })));
    return (1000 * TRY * some.length) / (performance.now() - began);
  }
  get wasted() { return this.each < SLOW; }
  // A new picture. If all are busy it waits, and gives way to a newer one.
  look(video, at) {
    const one = this.pool.find((x) => !x.busy); if (!one && this.next) this.next.picture.close(); const picture = new VideoFrame(video, { timestamp: Math.round(at * 1000) });
    if (one) this.send(one, picture, at); else this.next = { picture, at };
  }
  send(one, picture, at) {
    const n = this.n++, asked = performance.now(); one.busy = true; (one.asked ??= new Map()).set(n, { at, asked });
    one.worker.onmessage = ({ data }) => {
      if (this.over) return data.picture?.close();
      if (data.free) { one.busy = false; const x = this.next; if (x) { this.next = null; this.send(one, x.picture, x.at); } return; }
      const was = one.asked.get(data.n); if (!was) return data.picture?.close(); one.asked.delete(data.n); this.done.set(data.n, { ...data, at: was.at, whole: performance.now() - was.asked });
      for (let x; (x = this.done.get(this.due)); this.due++) { this.done.delete(this.due); this.seen(x); }
    };
    one.worker.postMessage({ n, at, picture }, [picture]);
  }
  close() { this.over = true; this.next?.picture.close(); this.next = null; this.done.forEach((x) => x.picture.close()); this.done.clear(); this.all?.forEach(retire); }
}
