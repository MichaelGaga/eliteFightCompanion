// Plays a whole round against the recorded boxer in a real browser, then checks what landed on disk.
// Usage: node full-run.mjs <address> <data folder> <folder for pictures> [seconds] [mirror]      BROWSER=path to use another browser than Edge. BAG=still for a bag that never moves. EARS=off for no microphone. SPEED=1.5 for faster hands and a faster camera
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { Input, ALL_FORMATS, BufferSource } from 'mediabunny';
import { chromium } from 'playwright-core';
const [url, data, out, seconds = '40', mirror] = process.argv.slice(2), here = process.env.TESTS || path.dirname(fileURLToPath(import.meta.url)); fs.mkdirSync(out, { recursive: true });
let bad = 0;
const ok = (name, good, more = '') => { console.log(good ? 'ok  ' : 'FAIL', name, more); if (!good) bad++; };
const args = ['--autoplay-policy=no-user-gesture-required', ...(process.env.ARGS || '').split(' ').filter(Boolean)];
const browser = await chromium.launch(process.env.BROWSER ? { executablePath: process.env.BROWSER, args } : { channel: 'msedge', args });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 760 } })).newPage(), errors = [], away = new URL(url).origin, outside = [];
// The tracker tries to send usage counts to Google. The app's own rules stop it, and the browser grumbles about that.
page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/INFO|XNNPACK|favicon|odml\.pa\.googleapis/.test(m.text())) errors.push(m.text()); });
page.on('request', (r) => { const u = r.url(); if (!u.startsWith(away) && !/^(blob|data):/.test(u)) outside.push(u); });
await page.route('**/test-boxer/*', (r) => r.fulfill({ body: fs.readFileSync(path.join(here, 'boxer', path.basename(r.request().url()))) }));
let films = {}; await page.route('**/test-film/*', (r) => r.fulfill({ body: fs.readFileSync(films[path.basename(r.request().url())]), contentType: 'video/mp4' }));
await page.addInitScript({ path: path.join(here, 'boxer.js') }); if (mirror) await page.addInitScript(() => { window.boxer.mirror = true; });
const still = process.env.BAG === 'still'; if (still) await page.addInitScript(() => { window.boxer.still = true; }); if (process.env.SPEED) await page.addInitScript((n) => { window.boxer.speed = n; }, Number(process.env.SPEED)); if (process.env.EARS === 'off') await page.addInitScript(() => { window.boxer.deaf = true; });
const snap = (n) => page.screenshot({ path: path.join(out, `${mirror ? 'southpaw-' : ''}${n}.png`) }), see = (t, ms = 30000) => page.getByText(t, { exact: false }).first().waitFor({ timeout: ms });
const fits = async (name) => { const said = await page.evaluate(() => { const out = [], r = document.scrollingElement; if (r.scrollWidth > innerWidth + 1) out.push('slides sideways'); for (const e of document.querySelectorAll('button, h1, h2, .checkRow, .fig')) { if (!e.offsetParent) continue; const b = e.getBoundingClientRect(); if (b.left < -1 || b.right > innerWidth + 1 || e.scrollWidth > e.clientWidth + 2) out.push(e.textContent.slice(0, 30)); } return out; }); ok(`${name}: everything fits`, !said.length, said.join(' | ')); };
try {
  await page.goto(`${url}?seconds=${seconds}`); await see('What are we training?'); await snap('1-home'); await fits('home');
  const nav = page.locator('nav.tabs');
  const guard = page.getByRole('switch',{name:'Hands Up'});
  await guard.click();
  ok('Hands Up is opt-in',await guard.getAttribute('aria-checked')==='true');
  await guard.click();
  await nav.getByText('My combos').click();
  for (const key of ['Jab','Cross','Lead hook']) await page.locator('.pad button').filter({hasText:key}).first().click();
  await page.getByRole('button',{name:'Add to round'}).click();
  ok('builder keeps punch order',await page.locator('.rotation .sequence').first().textContent()==='123');
  await snap('1b-combos'); await fits('builder');
  await page.getByRole('button',{name:'Remove combo 1',exact:true}).click();
  await nav.getByText('Calibration').click(); await see('Camera and stance'); await snap('1c-profile'); await fits('profile');
  await nav.getByText('My rounds').click(); await see('Your rounds');
  await nav.getByText('Train',{exact:true}).click();
  await page.getByRole('radio',{name:'Full mix'}).click();
  const spoke = page.waitForResponse((r) => r.url().endsWith('/say/woman/jab-cross.wav') && r.ok()); await page.getByRole('radio', { name: 'Woman' }).click(); await spoke; if (!mirror) await page.getByRole('radio', { name: 'Man', exact: true }).click(); ok('a man or a woman, and each can be heard first', await page.getByRole('radio', { name: mirror ? 'Woman' : 'Man', exact: true }).getAttribute('aria-checked') === 'true');
  if (process.env.SET) await page.getByRole('radio', { name: process.env.SET, exact: true }).click(); ok('recording is on', await page.getByRole('switch', { name: 'Record' }).getAttribute('aria-checked') === 'true');
  await page.getByRole('button', { name: 'Start the round' }).click();
  await see('Arms out straight', 90000); await snap('2a-stretch'); await fits('stretch'); await see('Guard up, chin down', 25000); await snap('2b-bend'); await see('Throw 3 jabs', 25000); ok('knows how long his arms are', await page.locator('.checkRow.ok', { hasText: /Arms out|Guard up/ }).count() === 2); await snap('2-learning'); await fits('learning');
  await see('Now 3 crosses', 40000); ok('knows which hand leads', await page.getByText(mirror ? 'Southpaw' : 'Orthodox').isVisible()); await see('Both gloves up', 40000);
  await see('Listen for the first call', 30000); ok('starts by itself when the gloves go up', true);
  ok('says it is recording', await page.getByText('Recording', { exact: true }).isVisible()); await page.locator('.train.yes').waitFor({ timeout: 30000 }); await snap('3-tick'); await fits('round'); await page.locator('.train.no, .train.yes .callName .miss').first().waitFor({ timeout: 45000 }); await snap('4-cross'); // a cross, or from three punches up a tick that names the missing one
 
  await page.evaluate(() => { window.boxer.away = true; }); await see('I can’t see you', 8000); await snap('5-lost'); const held = await page.locator('.fig b').first().textContent(); await page.waitForTimeout(1500); ok('clock stops while he is out of view', held === await page.locator('.fig b').first().textContent());
  await page.evaluate(() => { window.boxer.away = false; }); await see('Was the', (Number(seconds) + 60) * 1000); await page.waitForTimeout(600); await snap('6-replay'); await fits('replay');
  const plan = await page.evaluate(() => window.boxer.plan), files = fs.readdirSync(path.join(data, 'rounds')).filter((f) => /^round-\d+\.json$/.test(f)).sort(), file = path.join(data, 'rounds', files.at(-1)), read = () => JSON.parse(fs.readFileSync(file)); let round = read();
  const points = JSON.parse(fs.readFileSync(file.replace('.json', '-points.json'))); ok('round and its body points are on disk', round.calls.length > 4 && points.frames.length > 100, `${round.calls.length} calls, ${points.frames.length} pictures, ${round.tracker}, ${round.perSecond} a second, ms ${JSON.stringify(round.took)}, camera ${round.camera}`);
  const formed = round.calls.filter((c) => c.form); ok('checks his chin and guard after each combo', formed.length >= round.calls.length - 2 && formed.every((c) => c.form.chin !== null) && round.chin > 0, `chin down ${formed.filter((c) => c.form.chin).length}, guard up ${formed.filter((c) => c.form.guard).length} of ${formed.length}. Line ${round.chin}, hands ${round.guard}. ${formed.map((c) => `${c.form.by.neck}/${c.form.by.looks.join(' ')}`).join(' | ')}`);
  // Line the calls up with what the boxer really did. The one he walked out on was dropped by the app.
  const marks = []; let j = 0; for (const c of round.calls) { while (plan[j] && plan[j].call !== c.call) j++; if (!plan[j]) break; marks.push({ ...c, ...plan[j++] }); }
  // From three punches up the app ticks and names the one it missed. So a combo with one wrong punch must not get a clean tick, and a right one must not get a cross.
  const fair = (m) => (m.right ? m.ok : m.call.split(' ').length > 2 ? m.why !== 'clean' : !m.ok), agree = marks.filter(fair).length, full = marks.filter((m) => m.right && m.why === 'clean').length; console.log(`     ${full} of ${marks.filter((m) => m.right).length} right ones ticked with every punch seen`); for (const m of marks) if (!fair(m)) console.log('     disagrees:', m.call, 'threw', m.threw, '->', m.ok ? 'tick' : 'cross', m.why, JSON.stringify(m.seen));
  const told = marks.filter((m) => m.ok).map((m) => m.told - m.hit).sort((a, b) => a - b); ok('ticks and crosses match what he threw', agree / marks.length >= Number(process.env.LEAST || 0.8), `${agree} of ${marks.length}. The tick comes ${told[told.length >> 1]?.toFixed(2)} s after the punch lands`);
  ok(still ? 'a bag that never moves: goes by his arms' : 'goes by the bag', round.watched === (still ? 'arms' : 'bag'));
  const ears = process.env.EARS || 'on'; ok(ears === 'off' ? 'no microphone: carries on without' : 'hears the punches', ears === 'off' ? round.heard === 'no microphone' : round.heard !== 'no microphone' && points.loud.length > 2000, `trusted: ${round.heard}, ${points.loud?.length || 0} loudness readings`);
  ok('coach audio rendered against video time', round.audioSynced === true);
  const film = path.join(data, 'videos', round.video || 'none'); ok('the video is on disk, under a name he can read', fs.existsSync(film) && fs.statSync(film).size > 200000, `${round.video} ${Math.round(fs.statSync(film).size / 1000)} KB, starts ${round.videoAt} s before the bell`);
  for (let i = 0; i < 90 && !round.drawn; i++) { await page.waitForTimeout(1000); round = read(); } const two = path.join(data, 'videos', round.drawn || 'none'); ok('and a second one with the tracker on it', fs.existsSync(two) && /with tracker/.test(two) && fs.statSync(two).size > 200000, `${round.drawn} ${Math.round(fs.statSync(two).size / 1000)} KB`);
  for (const name of [film,two]) {
    const input=new Input({source:new BufferSource(fs.readFileSync(name)),formats:ALL_FORMATS});
    try {
      const audio=await input.getPrimaryAudioTrack(), video=await input.getPrimaryVideoTrack();
      const difference=audio ? Math.abs(await video.computeDuration()-await audio.computeDuration()) : Infinity;
      ok('audio covers the video',difference<.15, name+' offset '+difference);
    } finally { input.dispose(); }
  }
  films = { plain: film, drawn: two }; const last1 = round.calls.at(-1), look = (which) => page.evaluate(async ([which, to]) => { // counts the tracker's own green and yellow in one picture of the video
    const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(await (await fetch('/test-film/' + which)).blob()); await new Promise((r, no) => { v.onloadeddata = r; v.onerror = () => no(new Error(which + ' does not play')); }); v.currentTime = to; await new Promise((r) => { v.onseeked = r; });
    const c = Object.assign(document.createElement('canvas'), { width: v.videoWidth, height: v.videoHeight }), g = c.getContext('2d'); g.drawImage(v, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if ((d[i] < 60 && d[i + 1] > 165 && d[i + 2] > 110 && d[i + 2] < 190) || (d[i] > 225 && d[i + 1] > 150 && d[i + 1] < 210 && d[i + 2] < 60)) n++; return { n, long: v.duration, pic: c.toDataURL('image/png') };
  }, [which, (which === 'drawn' ? round.drawnAt : round.videoAt) + last1.at + (last1.told ?? 3) + 0.3]);
  const [a0, b0] = [await look('plain'), await look('drawn')]; for (const [n, x] of [['plain', a0], ['tracker', b0]]) fs.writeFileSync(path.join(out, `video-${n}.png`), Buffer.from(x.pic.split(',')[1], 'base64'));
  ok('one is plain and one has the tracker drawn on', a0.n < 60 && b0.n > 200, `${a0.n} and ${b0.n} dot pixels`); ok('both hold the whole round', Math.abs(a0.long - round.videoAt - (b0.long - round.drawnAt)) < 0.8 && round.drawnAt > 3, `${a0.long.toFixed(1)} s and ${b0.long.toFixed(1)} s, the bell at ${round.videoAt} and ${round.drawnAt} s`);
  await page.getByRole('radio', { name: 'The whole round' }).click(); const at = () => page.evaluate(() => document.querySelector('.film video')?.currentTime ?? -1); await page.waitForTimeout(3000); const a1 = await at(); await page.waitForTimeout(1500); ok('the whole round plays', await at() > a1 + 1 && a1 > round.videoAt - 0.5, `${a1.toFixed(1)} s`);
  const jump = async (n) => { const c = round.calls[n]; await page.evaluate((to) => { const v = document.querySelector('.film video'); v.pause(); v.currentTime = to; }, round.videoAt + c.at + (c.told ?? 3) + 0.3); await page.waitForTimeout(700); return page.locator('.over').getAttribute('class'); };
  const last = round.calls.length - 1; ok('the tick or cross shows at its moment', (await jump(last)).includes(round.calls[last].ok ? 'yes' : 'no') && (await jump(1)).includes(round.calls[1].ok ? 'yes' : 'no')); await snap('6b-whole-round'); await fits('whole round');
  ok('the picture in the video is the round', await page.evaluate(() => { const v = document.querySelector('.film video'), c = Object.assign(document.createElement('canvas'), { width: 32, height: 24 }), g = c.getContext('2d'); g.drawImage(v, 0, 0, 32, 24); const d = g.getImageData(0, 0, 32, 24).data; return new Set(d.filter((_, i) => i % 4 === 0)).size > 20; })); await page.getByRole('radio', { name: 'This call' }).click(); await page.waitForTimeout(500);
  ok('has ticked, and has said when something was missing', marks.some((m) => m.why === 'clean') && marks.some((m) => m.why !== 'clean')); ok('the replay moves', await page.evaluate(() => document.querySelector('.replay video')?.currentTime > 0));
  await page.getByRole('button', { name: 'No, it was wrong' }).click(); await page.getByRole('button', { name: 'Yes, it was right' }).click(); await page.getByRole('button', { name: /The other \d+ are right/ }).click(); await see('You agreed with'); await page.waitForTimeout(400); round = read();
  ok('his own answers are kept', Object.keys(round.checked).length === round.calls.length && Object.values(round.checked).filter((x) => !x).length === 1); await snap('7-checked');
  await page.getByRole('button', { name: 'Go again' }).click(); await see('Both gloves up', 60000); ok('go again skips the learning', true); await page.getByRole('button', { name: 'Stop' }).click(); await see('Your rounds'); await page.waitForTimeout(300); await snap('8-home-after'); ok('home lists the round', await page.getByText('You agreed with').first().isVisible()); await fits('home after');
  await page.getByRole('button', { name: /Watch the round/ }).first().click(); await page.locator('.film video').waitFor(); await page.waitForTimeout(1500); ok('an old round can be watched again', await page.evaluate(() => { const v = document.querySelector('.film video'); return v.currentTime > 0.5 && !v.error; }) && await page.getByText(/You agreed with \d+%/).isVisible()); await snap('9-watch'); await fits('watch'); await page.getByRole('button', { name: 'Home' }).first().click(); await see('Your rounds');
  await page.getByRole('button', { name: 'Check for updates' }).click(); await page.locator('.update').waitFor({ timeout: 15000 }); ok('looks for updates when asked', true);
  await page.getByRole('button', { name: /Delete the round/ }).first().click(); await page.getByRole('button', { name: 'Delete', exact: true }).click(); await see('None yet'); ok('deleting a round takes both videos too', !fs.existsSync(file) && !fs.existsSync(film) && !fs.existsSync(two));
  await nav.getByText('Calibration').click();
  const voice = mirror ? 'woman' : 'man';
  const prompt = page.waitForResponse(r=>r.url().endsWith('/say/'+voice+'/cal-start.wav') && r.ok(),{timeout:60000});
  await page.getByRole('button',{name:'Calibrate now'}).click();
  await prompt;
  await page.waitForFunction(()=>window.boxer.log.some(([,line])=>line==='cal-start'),null,{timeout:60000});
  ok('calibration speaks with the selected coach',true,voice);
  await page.getByRole('button',{name:'Stop',exact:true}).click();
} catch (e) { ok('ran to the end: ' + e.message.split('\n')[0], false); await snap('failed').catch(() => {}); console.log(await page.evaluate(() => JSON.stringify(window.boxer?.log)).catch(() => '')); }
ok('nothing left this PC', !outside.length, outside.join(' ')); ok('no errors in the page', !errors.length, errors.join(' | ')); await browser.close(); console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); process.exit(bad ? 1 : 0);
