// Plays a whole round against the recorded boxer in a real browser, then checks what landed on disk.
// Usage: node full-run.mjs <address> <data folder> <folder for pictures> [seconds] [mirror]      BROWSER=path to use another browser than Edge
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
const [url, data, out, seconds = '40', mirror] = process.argv.slice(2), here = process.env.TESTS || path.dirname(fileURLToPath(import.meta.url)); fs.mkdirSync(out, { recursive: true });
let bad = 0; const ok = (name, good, more = '') => { console.log(good ? 'ok  ' : 'FAIL', name, more); if (!good) bad++; };
const args = ['--autoplay-policy=no-user-gesture-required', ...(process.env.ARGS || '').split(' ').filter(Boolean)];
const browser = await chromium.launch(process.env.BROWSER ? { executablePath: process.env.BROWSER, args } : { channel: 'msedge', args });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 760 } })).newPage(), errors = [], away = new URL(url).origin, outside = [];
// The tracker tries to send usage counts to Google. The app's own rules stop it, and the browser grumbles about that.
page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/INFO|XNNPACK|favicon|odml\.pa\.googleapis/.test(m.text())) errors.push(m.text()); });
page.on('request', (r) => { const u = r.url(); if (!u.startsWith(away) && !/^(blob|data):/.test(u)) outside.push(u); });
await page.route('**/test-boxer/*', (r) => r.fulfill({ body: fs.readFileSync(path.join(here, 'boxer', path.basename(r.request().url()))) }));
await page.addInitScript({ path: path.join(here, 'boxer.js') }); if (mirror) await page.addInitScript(() => { window.boxer.mirror = true; });
const snap = (n) => page.screenshot({ path: path.join(out, `${mirror ? 'southpaw-' : ''}${n}.png`) }), see = (t, ms = 30000) => page.getByText(t, { exact: false }).first().waitFor({ timeout: ms });
const fits = async (name) => { const said = await page.evaluate(() => { const out = [], r = document.scrollingElement; if (r.scrollWidth > innerWidth + 1) out.push('slides sideways'); for (const e of document.querySelectorAll('button, h1, h2, .checkRow, .fig')) { if (!e.offsetParent) continue; const b = e.getBoundingClientRect(); if (b.left < -1 || b.right > innerWidth + 1 || e.scrollWidth > e.clientWidth + 2) out.push(e.textContent.slice(0, 30)); } return out; }); ok(`${name}: everything fits`, !said.length, said.join(' | ')); };
try {
  await page.goto(`${url}?seconds=${seconds}`); await see('One round. Jab and cross.'); await snap('1-home'); await fits('home');
  await page.getByRole('button', { name: 'Start the round' }).click();
  await see('Throw 3 jabs', 90000); await snap('2-learning'); await fits('learning');
  await see('Now 3 crosses', 40000); ok('knows which hand leads', await page.getByText(mirror ? 'Southpaw' : 'Orthodox').isVisible()); await see('Both gloves up', 40000);
  await see('Listen for the first call', 30000); ok('starts by itself when the gloves go up', true);
  await page.locator('.train.yes').waitFor({ timeout: 20000 }); await snap('3-tick'); await fits('round'); await page.locator('.train.no').waitFor({ timeout: 30000 }); await snap('4-cross');
  await page.evaluate(() => { window.boxer.away = true; }); await see('I can’t see you', 8000); await snap('5-lost'); const held = await page.locator('.fig b').first().textContent(); await page.waitForTimeout(1500); ok('clock stops while he is out of view', held === await page.locator('.fig b').first().textContent());
  await page.evaluate(() => { window.boxer.away = false; }); await see('Was the', (Number(seconds) + 60) * 1000); await page.waitForTimeout(600); await snap('6-replay'); await fits('replay');
  const plan = await page.evaluate(() => window.boxer.plan), files = fs.readdirSync(path.join(data, 'rounds')).filter((f) => /^round-\d+\.json$/.test(f)).sort(), file = path.join(data, 'rounds', files.at(-1)), read = () => JSON.parse(fs.readFileSync(file)); let round = read();
  const points = JSON.parse(fs.readFileSync(file.replace('.json', '-points.json'))); ok('round and its body points are on disk', round.calls.length > 5 && points.frames.length > 100, `${round.calls.length} calls, ${points.frames.length} pictures, ${round.tracker}, ${round.perSecond} a second`);
  // Line the calls up with what the boxer really did. The one he walked out on was dropped by the app.
  const marks = []; let j = 0; for (const c of round.calls) { while (plan[j] && plan[j].call !== c.call) j++; if (!plan[j]) break; marks.push({ ...c, ...plan[j++] }); }
  const agree = marks.filter((m) => m.ok === m.right).length; for (const m of marks) if (m.ok !== m.right) console.log('     disagrees:', m.call, 'threw', m.threw, '->', m.ok ? 'tick' : 'cross', m.why, JSON.stringify(m.seen));
  const told = marks.filter((m) => m.ok).map((m) => m.told - m.hit).sort((a, b) => a - b); ok('ticks and crosses match what he threw', agree / marks.length >= Number(process.env.LEAST || 0.8), `${agree} of ${marks.length}. The tick comes ${told[told.length >> 1]?.toFixed(2)} s after the punch lands`);
  ok('has given both', marks.some((m) => m.ok) && marks.some((m) => !m.ok)); ok('the replay moves', await page.locator('.replay img').isVisible());
  await page.getByRole('button', { name: 'No, it was wrong' }).click(); await page.getByRole('button', { name: 'Yes, it was right' }).click(); await page.getByRole('button', { name: /The other \d+ are right/ }).click(); await see('You agreed with'); await page.waitForTimeout(400); round = read();
  ok('his own answers are kept', Object.keys(round.checked).length === round.calls.length && Object.values(round.checked).filter((x) => !x).length === 1); await snap('7-checked');
  await page.getByRole('button', { name: 'Go again' }).click(); await see('Both gloves up', 60000); ok('go again skips the learning', true); await page.getByRole('button', { name: 'Stop' }).click(); await see('Your rounds'); await page.waitForTimeout(300); await snap('8-home-after'); ok('home lists the round', await page.getByText('You agreed with').first().isVisible()); await fits('home after');
  await page.getByRole('button', { name: 'Check for updates' }).click(); await page.locator('.update').waitFor({ timeout: 15000 }); ok('looks for updates when asked', true);
  await page.getByRole('button', { name: /Delete the round/ }).first().click(); await page.getByRole('button', { name: 'Delete', exact: true }).click(); await see('None yet'); ok('a round can be deleted', !fs.existsSync(file));
} catch (e) { ok('ran to the end: ' + e.message.split('\n')[0], false); await snap('failed').catch(() => {}); console.log(await page.evaluate(() => JSON.stringify(window.boxer?.log)).catch(() => '')); }
ok('nothing left this PC', !outside.length, outside.join(' ')); ok('no errors in the page', !errors.length, errors.join(' | ')); await browser.close(); console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); process.exit(bad ? 1 : 0);
