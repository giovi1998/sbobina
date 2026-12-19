/* Test end-to-end dell'interfaccia: upload file → trascrizione → sessione → libreria → impostazioni. */
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });
const pw = require('C:/Users/Giovanni/Desktop/Deepseek-harness/node_modules/.pnpm/playwright@1.61.1/node_modules/playwright');
const BASE = 'http://127.0.0.1:8765';

function assert(cond, message) {
  if (!cond) throw new Error('ASSERT FAILED: ' + message);
  console.log('  ok:', message);
}

(async () => {
  const browser = await pw.chromium.connectOverCDP('http://127.0.0.1:9222');
  const ctx = browser.contexts()[0];
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1440, height: 920 });
  const errors = [];
  page.on('pageerror', (e) => { errors.push('pageerror: ' + e.message); console.log('PAGEERROR', e.message); });
  page.on('console', (m) => {
    if (m.type() === 'error') { errors.push(m.text()); console.log('CONSOLE ERROR', m.text().slice(0, 300)); }
  });

  console.log('1. Home');
  await page.goto(BASE + '/#/new', { waitUntil: 'networkidle' });
  await page.waitForSelector('.home-hero');
  assert((await page.title()) === 'Nuova sbobina · Sbobina', 'titolo home');
  assert((await page.locator('#view').innerText()).includes('Trascina qui il tuo file'), 'dropzone visibile');

  console.log('2. Upload');
  await page.setInputFiles('#fileInput', path.join(ROOT, 'testdata', 'lezione_demo.mp3'));
  await page.waitForSelector('#jobView', { timeout: 15000 });
  console.log('  job title:', (await page.locator('.job-title').innerText()).replace(/\n/g, ' '));
  await page.waitForFunction(() => document.querySelectorAll('#jobSegments .seg').length >= 3, null, { timeout: 90000 });
  await page.screenshot({ path: path.join(SHOTS, '02-job.png') });
  console.log('  job stage:', await page.locator('#jobStage').innerText(), '| pct:', await page.locator('#jobPct').innerText());
  await page.waitForFunction(() => location.hash.startsWith('#/session/'), null, { timeout: 120000 });
  await page.waitForSelector('#sessionTitle');
  await page.waitForTimeout(400);

  console.log('3. Sessione');
  const info = await page.evaluate(() => ({
    title: document.querySelector('#sessionTitle').textContent,
    segs: document.querySelectorAll('#transcript .seg').length,
    words: document.querySelectorAll('#transcript .w').length,
    dur: state.sessionView.duration,
    peaks: state.sessionView.peaks.length,
    lang: langName(state.sessionView.session.language),
    text: state.sessionView.session.segments.map((s) => s.text).join(' ').slice(0, 150),
  }));
  console.log('  info:', JSON.stringify(info));
  assert(info.segs === 9, '9 segmenti');
  assert(info.words === 125, '125 parole con timestamp');
  assert(Math.abs(info.dur - 51.46) < 0.1, 'durata 51,46 s');
  assert(info.peaks === 1200, '1200 punti forma d\'onda');
  assert(info.lang === 'Italiano', 'lingua rilevata Italiano');
  assert(info.text.includes('fotosintesi'), 'testo della lezione presente');
  assert((await page.locator('#curTime').innerText()) === '00:00', 'tempo corrente iniziale');
  await page.screenshot({ path: path.join(SHOTS, '03-session.png') });

  console.log('4. Click parola → play sincronizzato');
  const wData = await page.evaluate(() => {
    const el = document.querySelectorAll('#transcript .w')[34];
    const si = Number(el.dataset.s), wi = Number(el.dataset.w);
    return { si, wi, start: state.sessionView.session.segments[si].words[wi].start, text: el.textContent };
  });
  console.log('  parola scelta:', JSON.stringify(wData));
  await page.locator('#transcript .w').nth(34).click();
  await page.waitForTimeout(1300);
  const playState = await page.evaluate(() => ({
    paused: state.sessionView.audio.paused,
    t: state.sessionView.audio.currentTime,
    activeWord: document.querySelectorAll('.w.is-active').length,
    activeSeg: document.querySelectorAll('.seg.is-active').length,
    aria: document.querySelector('#btnPlay').getAttribute('aria-label'),
  }));
  console.log('  play state:', JSON.stringify(playState));
  assert(playState.paused === false, 'audio in riproduzione dopo click su parola');
  assert(playState.t >= wData.start, 'audio posizionato alla parola');
  assert(playState.activeWord === 1, 'una parola evidenziata');
  assert(playState.activeSeg === 1, 'un segmento evidenziato');
  await page.screenshot({ path: path.join(SHOTS, '04-session-playing.png') });

  console.log('5. Tastiera e pausa');
  await page.keyboard.press('Space');
  await page.waitForTimeout(300);
  assert(await page.evaluate(() => state.sessionView.audio.paused), 'Spazio mette in pausa');
  await page.keyboard.press('Space');
  await page.waitForTimeout(300);
  assert(await page.evaluate(() => !state.sessionView.audio.paused), 'Spazio riprende');
  await page.evaluate(() => state.sessionView.audio.pause());
  await page.waitForTimeout(150);

  console.log('6. Ricerca forma d\'onda (click al 50%)');
  const box = await page.locator('#waveCanvas').boundingBox();
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height / 2);
  await page.waitForTimeout(400);
  const afterSeek = await page.evaluate(() => ({ t: state.sessionView.audio.currentTime, dur: state.sessionView.duration }));
  console.log('  after seek:', JSON.stringify(afterSeek));
  assert(Math.abs(afterSeek.t - afterSeek.dur / 2) < 1.5, 'seek al centro della forma d\'onda');
  assert(afterSeek.t > 20, 'tempo aggiornato dopo seek');

  console.log('7. Velocità e segui');
  await page.locator('#btnSpeed').click();
  await page.waitForTimeout(200);
  assert(await page.evaluate(() => Math.abs(state.sessionView.audio.playbackRate - 1.25) < 0.01), 'velocità 1,25×');
  assert((await page.locator('#btnSpeed').innerText()).includes('1,25'), 'etichetta velocità aggiornata');
  await page.evaluate(() => apiJSON('/settings', 'PATCH', { playback_rate: 1 }).then((r) => { state.settings = r.settings; }));
  const followBefore = await page.locator('#btnFollow').getAttribute('aria-pressed');
  await page.locator('#btnFollow').click();
  await page.waitForTimeout(150);
  const followAfter = await page.locator('#btnFollow').getAttribute('aria-pressed');
  assert(followBefore !== followAfter, 'toggle Segui cambia stato');
  await page.locator('#btnFollow').click();

  console.log('8. Ricerca nel testo');
  await page.fill('#searchInput', 'clorofilla');
  await page.waitForTimeout(400);
  console.log('  search count:', await page.locator('#searchCount').innerText(), '| match:', await page.locator('.seg.is-match').count());
  assert((await page.locator('.seg.is-match').count()) >= 1, 'match ricerca nel testo');
  await page.fill('#searchInput', 'zzzz');
  await page.waitForTimeout(300);
  assert((await page.locator('#searchCount').innerText()).includes('Nessun'), 'nessun risultato mostrato');
  await page.fill('#searchInput', '');
  await page.waitForTimeout(200);

  console.log('9. Export SRT');
  await page.locator('#btnExport').click();
  await page.waitForSelector('#exportMenu:not([hidden])');
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 15000 }),
    page.locator('[data-export="srt"]').click(),
  ]);
  const srtPath = path.join(ROOT, 'data-test', 'export-test.srt');
  await download.saveAs(srtPath);
  const srt = fs.readFileSync(srtPath, 'utf8');
  console.log('  download:', download.suggestedFilename(), 'bytes:', srt.length);
  assert(srt.includes('-->') && srt.includes('Buongiorno a tutti'), 'file SRT valido');

  console.log('10. Rinomina');
  await page.locator('#btnEditTitle').click();
  await page.waitForSelector('#titleEditInput');
  await page.fill('#titleEditInput', 'Fotosintesi — lezione 1');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#sessionTitle');
  await page.waitForTimeout(250);
  assert((await page.locator('#sessionTitle').innerText()) === 'Fotosintesi — lezione 1', 'titolo rinominato');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#sessionTitle');
  assert((await page.locator('#sessionTitle').innerText()) === 'Fotosintesi — lezione 1', 'titolo persistito dopo reload');
  await page.waitForTimeout(500);

  console.log('11. Libreria');
  await page.locator('a[data-nav="library"]').click();
  await page.waitForSelector('.lib-list .lib-card', { timeout: 10000 });
  assert((await page.locator('.lib-list .lib-card').count()) >= 1, 'libreria con almeno una sbobina');
  assert((await page.locator('.lib-title').first().innerText()) === 'Fotosintesi — lezione 1', 'titolo nella libreria');
  await page.screenshot({ path: path.join(SHOTS, '05-library.png') });
  await page.fill('#libSearch', 'fotosintesi');
  await page.waitForTimeout(300);
  assert((await page.locator('.lib-list .lib-card').count()) === 1, 'filtro libreria trova la sbobina');
  await page.fill('#libSearch', 'parola-inesistente');
  await page.waitForTimeout(300);
  assert(await page.locator('.lib-empty-filter').isVisible(), 'stato vuoto filtro');
  await page.fill('#libSearch', '');

  console.log('12. Impostazioni e tema');
  await page.goto(BASE + '/#/settings', { waitUntil: 'networkidle' });
  await page.waitForSelector('#setFileModel');
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS, '06-settings.png') });
  assert((await page.locator('#setFileModel').inputValue()) === 'small', 'modello file small');
  assert((await page.locator('#setLiveModel').inputValue()) === 'base', 'modello live base');
  await page.locator('#themeSeg [data-theme-value="dark"]').click();
  await page.waitForTimeout(500);
  assert((await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark', 'tema scuro applicato');
  await page.screenshot({ path: path.join(SHOTS, '06b-settings-dark.png') });
  await page.locator('a[data-nav="new"]').click();
  await page.waitForSelector('.home-hero');
  assert((await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark', 'tema scuro persiste nella home');
  await page.screenshot({ path: path.join(SHOTS, '01b-home-dark.png') });
  await page.locator('#themeToggle').click();
  await page.waitForTimeout(400);
  assert((await page.evaluate(() => document.documentElement.dataset.theme)) === 'light', 'toggle tema torna chiaro');

  console.log('13. Toggle impostazioni');
  await page.goto(BASE + '/#/settings', { waitUntil: 'networkidle' });
  await page.waitForSelector('#setFileModel');
  await page.locator('[data-toggle-setting="vad_filter"]').click();
  await page.waitForTimeout(500);
  let s = await page.evaluate(() => api('/settings'));
  assert(s.settings.vad_filter === false, 'vad_filter disattivato via UI');
  await page.locator('[data-toggle-setting="vad_filter"]').click();
  await page.waitForTimeout(500);
  s = await page.evaluate(() => api('/settings'));
  assert(s.settings.vad_filter === true, 'vad_filter riattivato');
  const langOptions = await page.locator('#setLanguage option').evaluateAll((els) => els.map((e) => e.value));
  assert(JSON.stringify(langOptions) === JSON.stringify(['it']), 'lingua disponibile: solo Italiano');
  s = await page.evaluate(() => api('/settings'));
  assert(s.settings.language === 'it', 'lingua predefinita Italiano');

  console.log('ERRORI CONSOLE:', errors.length ? errors : 'nessuno');
  assert(errors.length === 0, 'nessun errore console/page nel flusso');
  await page.close();
  await browser.close();
  console.log('UI FILE FLOW: OK');
  process.exit(0);
})().catch((e) => { console.error('FATAL', e.stack || e); process.exit(1); });
