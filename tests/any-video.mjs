// Puts the tracker on videos that already exist, then checks what was saved.
// Usage: node any-video.mjs <address> <data folder> <folder for pictures> <video> [more videos]      a name starting with "broken" must be refused kindly
import fs from 'node:fs'; import path from 'node:path';
import { chromium } from 'playwright-core';
const [url, data, out, ...files] = process.argv.slice(2), videos = path.join(data, 'videos'); fs.mkdirSync(out, { recursive: true }); fs.mkdirSync(videos, { recursive: true }); fs.mkdirSync(path.join(data, 'rounds'), { recursive: true });
let bad = 0; const ok = (name, good, more = '') => { console.log(good ? 'ok  ' : 'FAIL', name, more); if (!good) bad++; };
// An older round of ours, from before the tracker was drawn on: it gets its calls drawn on too.
const id = '1798441200000', own = '28-Dec-2026 5.00.00pm.mp4'; fs.copyFileSync(files[0], path.join(videos, own));
fs.writeFileSync(path.join(data, 'rounds', `round-${id}.json`), JSON.stringify({ id, at: +id, version: '0.2.0', set: 'mix', seconds: 5, lead: 'L', size: [720, 1280], video: own, videoAt: 0.2, calls: [{ n: 1, call: 'jab cross lhook', at: 0.5, ok: true, why: 'clean', hits: [true, true, true], hit: 1.5, told: 1.7, seen: [] }], checked: {} }));
const args = ['--autoplay-policy=no-user-gesture-required', ...(process.env.ARGS || '').split(' ').filter(Boolean)], browser = await chromium.launch(process.env.BROWSER ? { executablePath: process.env.BROWSER, args } : { channel: 'msedge', args });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 760 } })).newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/INFO|XNNPACK|favicon|odml\.pa\.googleapis/.test(m.text())) errors.push(m.text()); });
const look = () => page.evaluate(async () => { // the glove dots, and the shape, in the middle of the saved video
  const v = document.querySelector('.overlay video'); v.pause(); if (v.readyState < 1) await new Promise((r) => { v.onloadedmetadata = r; }); v.currentTime = Math.min(2, v.duration / 2); await new Promise((r) => { v.onseeked = r; });
  const c = Object.assign(document.createElement('canvas'), { width: v.videoWidth, height: v.videoHeight }), g = c.getContext('2d'); g.drawImage(v, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if ((d[i] < 60 && d[i + 1] > 165 && d[i + 2] > 110 && d[i + 2] < 190) || (d[i] > 225 && d[i + 1] > 150 && d[i + 1] < 210 && d[i + 2] < 60)) n++;
  return { n, W: v.videoWidth, H: v.videoHeight, long: v.duration, pic: c.toDataURL('image/png') };
});
const finished = () => page.getByRole('heading', { name: /The tracker is on it|That one did not work/ }).waitFor({ timeout: 120000 });
try {
  await page.goto(url); await page.getByText('Your rounds').waitFor(); await page.waitForTimeout(400); await page.screenshot({ path: path.join(out, 'any-home.png') });
  for (const f of files) {
    const from = Date.now(), name = path.basename(f), said = path.basename(f, path.extname(f)); await page.locator('input[type=file]').setInputFiles(f); await page.waitForTimeout(900); if (f === files[0]) await page.screenshot({ path: path.join(out, 'any-working.png') }); await finished();
    if (name.startsWith('broken')) { ok(`${name}: says why it cannot`, await page.getByText('can’t open that kind of video').isVisible()); ok(`${name}: saves nothing`, !fs.existsSync(path.join(videos, `${said} with tracker.mp4`))); await page.screenshot({ path: path.join(out, 'any-refused.png') }); continue; }
    if (await page.getByText('That one did not work').isVisible()) { ok(`${name}: works`, false, await page.locator('.overlay').innerText()); continue; }
    const x = await look(), saved = path.join(videos, `${said} with tracker.mp4`); fs.writeFileSync(path.join(out, `any-${said}.png`), Buffer.from(x.pic.split(',')[1], 'base64')); if (f === files[0]) await page.screenshot({ path: path.join(out, 'any-done.png') });
    ok(`${name}: saved with the tracker on it`, fs.existsSync(saved) && x.n > 80, `${x.W} by ${x.H}, ${x.long.toFixed(1)} s, ${x.n} dot pixels, took ${((Date.now() - from) / 1000).toFixed(0)} s${await page.locator('.warn').count() ? ', says: ' + (await page.locator('.warn').allInnerTexts()).join(' ') : ''}`);
    if (name.startsWith('phone')) ok(`${name}: the right way up`, x.H > x.W);
  }
  await page.getByRole('button', { name: 'Home' }).first().click(); await page.getByRole('button', { name: /Add the tracker to the video/ }).click(); await finished(); const x = await look(); fs.writeFileSync(path.join(out, 'any-own-round.png'), Buffer.from(x.pic.split(',')[1], 'base64'));
  const round = JSON.parse(fs.readFileSync(path.join(data, 'rounds', `round-${id}.json`))); ok('an older round gets its second video', /^28-Dec-2026 .* with tracker\.mp4$/.test(round.drawn) && fs.existsSync(path.join(videos, round.drawn)) && x.n > 80, round.drawn);
  const before = fs.readdirSync(videos).length; await page.getByRole('button', { name: 'Home' }).first().click(); await page.getByText('Your rounds').waitFor(); await page.waitForTimeout(300); ok('and is not offered it again', !(await page.getByRole('button', { name: /Add the tracker to the video/ }).count()));
  await page.locator('input[type=file]').setInputFiles(files[0]); await page.waitForTimeout(1200); await page.getByRole('button', { name: 'Cancel' }).click(); await page.waitForTimeout(3000); ok('cancel leaves nothing behind', fs.readdirSync(videos).length === before);
} catch (e) { ok('ran to the end: ' + e.message.split('\n')[0], false); await page.screenshot({ path: path.join(out, 'any-failed.png') }).catch(() => {}); }
ok('no errors in the page', !errors.length, errors.join(' | ')); await browser.close(); console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); process.exit(bad ? 1 : 0);
