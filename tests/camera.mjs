// The camera itself: a real (pretend) webcam through the browser's own camera path, one that is refused, and none at all.
// Usage: node camera.mjs <address> <folder for pictures>
import fs from 'node:fs'; import path from 'node:path'; import { chromium } from 'playwright-core';
const [url, out] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true }); let bad = 0; const ok = (name, good) => { console.log(good ? 'ok  ' : 'FAIL', name); if (!good) bad++; };
const open = (args) => chromium.launch({ ...(process.env.BROWSER ? { executablePath: process.env.BROWSER } : { channel: 'msedge' }), args: ['--autoplay-policy=no-user-gesture-required', ...(process.env.ARGS || '').split(' ').filter(Boolean), ...args] });
for (const [name, args, allow, want] of [['a webcam', ['--use-fake-device-for-media-stream'], true, 'Step back'], ['a refused webcam', ['--use-fake-device-for-media-stream', '--deny-permission-prompts'], false, 'The camera is switched off for this app'], ['no webcam', ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream=device-count=0'], true, 'No camera found']]) {
  const b = await open(args), c = await b.newContext({ viewport: { width: 1280, height: 760 } }); if (allow) await c.grantPermissions(['camera'], { origin: new URL(url).origin }); const p = await c.newPage();
  await p.goto(url); await p.getByRole('button', { name: 'Start the round' }).click();
  const seen = await p.getByText(want).first().waitFor({ timeout: 60000 }).then(() => true, () => false); ok(`${name}: says "${want}"`, seen); if (allow && seen && want === 'Step back') { await p.waitForTimeout(1500); ok('the picture is live', await p.evaluate(() => { const v = document.querySelector('video'); return v.videoWidth > 300 && v.currentTime > 1; })); }
  await p.screenshot({ path: path.join(out, `camera-${name.replace(/ /g, '-')}.png`) }); if (!allow) { await p.getByRole('button', { name: 'Stop' }).click(); ok('Stop goes home', await p.getByText('Your rounds').isVisible()); }
  await b.close();
}
process.exit(bad ? 1 : 0);
