/* Test end-to-end della finestra desktop reale (Sbobina.exe → Edge app window → CDP 9333). */
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const pw = require('C:/Users/Giovanni/Desktop/Deepseek-harness/node_modules/.pnpm/playwright@1.61.1/node_modules/playwright');

function assert(cond, message) {
  if (!cond) throw new Error('ASSERT FAILED: ' + message);
  console.log('  ok:', message);
}

(async () => {
  const list = await (await fetch('http://127.0.0.1:9333/json/list')).json();
  const target = list.find((t) => t.type === 'page' && t.url.startsWith('http://127.0.0.1:'));
  assert(!!target, 'trovato il target della pagina app');
  const appUrl = new URL(target.url);
  const base = appUrl.origin;
  console.log('app URL:', base);

  const browser = await pw.chromium.connectOverCDP('http://127.0.0.1:9333');
  const ctx = browser.contexts()[0];
  const page = ctx.pages().find((p) => p.url().startsWith(base)) || ctx.pages()[0];
  const errors = [];
  page.on('pageerror', (e) => { errors.push('pageerror: ' + e.message); console.log('PAGEERROR', e.message); });
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.log('CONSOLE ERROR', m.text().slice(0, 300)); } });
  await page.waitForSelector('.home-hero', { timeout: 30000 });
  console.log('titolo:', await page.title());
  console.log('viewport:', JSON.stringify(await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio, document.documentElement.dataset.theme])));
  await page.screenshot({ path: path.join(SHOTS, '10-exe-window.png') });
  assert((await page.title()) === 'Nuova sbobina · Sbobina', 'home nella finestra reale');
  assert((await page.locator('#view').innerText()).includes('Trascina qui il tuo file'), 'dropzone visibile nella finestra reale');

  console.log('Upload MP4 nella finestra reale...');
  await page.setInputFiles('#fileInput', path.join(ROOT, 'testdata', 'formats', 'test_video.mp4'));
  await page.waitForSelector('#jobView', { timeout: 15000 });
  console.log('  job title:', (await page.locator('.job-title').innerText()).replace(/\n/g, ' '));
  await page.waitForFunction(() => location.hash.startsWith('#/session/'), null, { timeout: 180000 });
  await page.waitForSelector('#sessionTitle');
  await page.waitForTimeout(500);
  const info = await page.evaluate(() => ({
    title: document.querySelector('#sessionTitle').textContent,
    segs: document.querySelectorAll('#transcript .seg').length,
    words: document.querySelectorAll('#transcript .w').length,
    dur: state.sessionView.duration,
    text: state.sessionView.session.segments.map((s) => s.text).join(' ').slice(0, 120),
  }));
  console.log('sessione:', JSON.stringify(info));
  assert(info.title === 'test video', 'titolo dalla finestra reale');
  assert(info.segs >= 1 && info.words > 0, 'segmenti e parole presenti');
  assert(Math.abs(info.dur - 8) < 0.2, 'durata 8 s');
  await page.screenshot({ path: path.join(SHOTS, '11-exe-session.png') });

  console.log('Riproduzione nella finestra reale...');
  await page.locator('#transcript .w').nth(4).click();
  await page.waitForTimeout(1200);
  const play = await page.evaluate(() => ({
    paused: state.sessionView.audio.paused,
    t: state.sessionView.audio.currentTime,
    aw: document.querySelectorAll('.w.is-active').length,
    as: document.querySelectorAll('.seg.is-active').length,
  }));
  console.log('  play:', JSON.stringify(play));
  assert(play.paused === false && play.t > 0, 'audio in riproduzione nella finestra reale');
  assert(play.aw === 1 && play.as === 1, 'evidenziazione parola/frase attiva');
  await page.evaluate(() => state.sessionView.audio.pause());

  assert(errors.length === 0, 'nessun errore console nella finestra reale');
  console.log('Chiusura finestra → verifica uscita di Sbobina.exe...');
  await page.close();
  let down = false;
  const t0 = Date.now();
  while (Date.now() - t0 < 15000) {
    try {
      await fetch(base + '/api/health', { signal: AbortSignal.timeout(800) });
      await new Promise((r) => setTimeout(r, 350));
    } catch (e) { down = true; break; }
  }
  console.log('server locale chiuso:', down, 'dopo', Math.round((Date.now() - t0) / 100) / 10, 's');
  assert(down, 'il server si chiude quando si chiude la finestra');
  console.log('EXE WINDOW FLOW: OK');
  process.exit(0);
})().catch((e) => { console.error('FATAL', e.stack || e); process.exit(1); });
