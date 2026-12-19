/* Test end-to-end del live (server 8766 con microfono simulato WAV). */
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const pw = require('C:/Users/Giovanni/Desktop/Deepseek-harness/node_modules/.pnpm/playwright@1.61.1/node_modules/playwright');
const BASE = 'http://127.0.0.1:8766';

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
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.log('CONSOLE ERROR', m.text().slice(0, 300)); } });

  console.log('1. Live idle');
  await page.goto(BASE + '/#/live', { waitUntil: 'networkidle' });
  await page.waitForSelector('.live-setup');
  await page.screenshot({ path: path.join(SHOTS, '07-live-idle.png') });
  assert((await page.locator('#btnStartLive').innerText()).includes('Inizia a registrare'), 'pulsante di avvio presente');

  console.log('2. Avvio registrazione simulata');
  await page.fill('#liveTitleInput', 'Memoria — lezione dal vivo');
  await page.evaluate(() => {
    window.__liveSeen = { interim: 0, segs: 0, levels: false, maxLevel: 0 };
    window.__liveWatch = setInterval(() => {
      const lv = state && state.live;
      if (!lv) return;
      if (lv.interim) window.__liveSeen.interim = Math.max(window.__liveSeen.interim, lv.interim.length);
      window.__liveSeen.segs = Math.max(window.__liveSeen.segs, (lv.segments || []).length);
      const mx = Math.max(0, ...(lv.levels || []));
      if (mx > window.__liveSeen.maxLevel) window.__liveSeen.maxLevel = mx;
      if (mx > 0.05) window.__liveSeen.levels = true;
    }, 100);
  });
  await page.locator('#btnStartLive').click();
  await page.waitForSelector('.recording-view', { timeout: 20000 });
  console.log('  recording view visibile');
  assert((await page.locator('#liveStatusText').innerText()).toLowerCase().includes('in registrazione'), 'stato In registrazione');

  // aspetta che compaia almeno un segmento definitivo (e possibilmente l'anteprima)
  await page.waitForFunction(() => state.live && (state.live.segments || []).length >= 1, null, { timeout: 60000 });
  await page.waitForTimeout(350);
  console.log('2b. Schema vivo durante la registrazione');
  await page.waitForFunction(() => document.querySelectorAll('#liveSchemaBody .live-topic').length >= 1, null, { timeout: 15000 });
  const schemaSeen = await page.evaluate(() => ({
    topics: Array.from(document.querySelectorAll('#liveSchemaBody .live-topic')).map((el) => el.innerText),
    defs: document.querySelectorAll('#liveSchemaBody .live-def').length,
    heading: document.querySelector('#liveSchemaCard .eyebrow')?.innerText,
  }));
  console.log('  schema vivo visto:', JSON.stringify(schemaSeen));
  assert((schemaSeen.heading || '').toLowerCase() === 'schema vivo', 'pannello Schema vivo presente');
  assert(schemaSeen.topics.some((t) => t.toLowerCase().includes('memoria')), 'titolo tratto dalla lezione mostrato nello schema');
  await page.screenshot({ path: path.join(SHOTS, '41-schema-vivo.png') });
  await page.screenshot({ path: path.join(SHOTS, '08-live-recording.png') });
  const mid = await page.evaluate(() => ({
    segs: state.live.segments.length,
    interim: state.live.interim,
    elapsed: state.live.elapsed,
    timer: document.querySelector('#liveTimer')?.textContent,
    bars: Array.from(document.querySelectorAll('#liveBars span')).map((s) => s.style.height).filter((h) => h && parseInt(h, 10) > 8).length,
    count: document.querySelector('#liveCount')?.textContent,
  }));
  console.log('  metà registrazione:', JSON.stringify({ ...mid, interim: (mid.interim || '').slice(0, 80) }));
  assert(mid.segs >= 1, 'segmenti definitivi appaiono durante la registrazione');
  assert(mid.bars > 0, 'le barre del visualizzatore si muovono');

  console.log('3. Fine live → sessione sincronizzata');
  await page.waitForFunction(() => location.hash.startsWith('#/session/'), null, { timeout: 120000 });
  await page.waitForSelector('#sessionTitle');
  await page.waitForTimeout(500);
  const seen = await page.evaluate(() => { clearInterval(window.__liveWatch); return window.__liveSeen; });
  console.log('  visto durante il live:', JSON.stringify(seen));
  const s = await page.evaluate(() => ({
    title: document.querySelector('#sessionTitle').textContent,
    kind: state.sessionView.session.source.kind,
    segs: state.sessionView.session.segments.length,
    dur: state.sessionView.duration,
    peaks: state.sessionView.peaks.length,
    text: state.sessionView.session.segments.map((x) => x.text).join(' ').slice(0, 260),
  }));
  console.log('  sessione live:', JSON.stringify(s));
  assert(s.title === 'Memoria — lezione dal vivo', 'titolo live mantenuto');
  assert(s.kind === 'live', 'sorgente live');
  assert(s.segs >= 1, 'sbobina live con segmenti');
  assert(s.dur > 5, 'audio della registrazione salvato');
  assert(s.peaks > 0, 'forma d\'onda presente');
  assert(seen.levels, 'livelli audio ricevuti durante la registrazione');
  assert(seen.interim > 0, 'anteprima interim vista durante la registrazione');
  assert((s.text + '').toLowerCase().includes('memoria'), 'testo live contiene il tema');

  // click su una parola → riascolto
  await page.locator('#transcript .w').nth(4).click();
  await page.waitForTimeout(1100);
  const p = await page.evaluate(() => ({
    paused: state.sessionView.audio.paused,
    t: state.sessionView.audio.currentTime,
    activeWord: document.querySelectorAll('.w.is-active').length,
    activeSeg: document.querySelectorAll('.seg.is-active').length,
  }));
  console.log('  riascolto live:', JSON.stringify(p));
  assert(p.paused === false && p.t > 0, 'riproduzione della sessione live dopo click parola');
  assert(p.activeWord === 1 && p.activeSeg === 1, 'evidenziazione sincronizzata anche per il live');
  await page.screenshot({ path: path.join(SHOTS, '09-session-live.png') });
  await page.evaluate(() => state.sessionView.audio.pause());

  console.log('4. Seconda registrazione: pausa e riprendi');
  await page.goto(BASE + '/#/live', { waitUntil: 'networkidle' });
  await page.waitForSelector('.live-setup');
  await page.fill('#liveTitleInput', 'Prova pausa');
  await page.locator('#btnStartLive').click();
  await page.waitForSelector('.recording-view', { timeout: 20000 });
  await page.waitForTimeout(1400);
  await page.locator('#btnLivePause').click();
  await page.waitForTimeout(400);
  assert((await page.locator('#liveStatusText').innerText()).toLowerCase().includes('in pausa'), 'stato In pausa dopo il click');
  assert((await page.locator('#btnLivePause').innerText()).includes('Riprendi'), 'pulsante diventa Riprendi');
  const t1 = await page.locator('#liveTimer').innerText();
  await page.waitForTimeout(1200);
  const t2 = await page.locator('#liveTimer').innerText();
  console.log('  timer in pausa:', t1, '→', t2);
  assert(t1 === t2, 'il timer resta fermo in pausa');
  await page.locator('#btnLivePause').click();
  await page.waitForTimeout(400);
  assert((await page.locator('#liveStatusText').innerText()).toLowerCase().includes('in registrazione'), 'registrazione riprende');
  await page.waitForFunction(() => location.hash.startsWith('#/session/'), null, { timeout: 120000 });
  await page.waitForSelector('#sessionTitle');
  await page.waitForTimeout(400);
  const s2 = await page.evaluate(() => ({
    title: document.querySelector('#sessionTitle').textContent,
    dur: state.sessionView.duration,
    segs: state.sessionView.session.segments.length,
  }));
  console.log('  sessione con pausa:', JSON.stringify(s2));
  assert(s2.title === 'Prova pausa', 'seconda sbobina live creata');
  assert(s2.segs >= 1, 'seconda sbobina ha segmenti dopo la pausa');
  assert(s2.dur < s.dur + 0.5, 'la pausa riduce la durata registrata');

  console.log('ERRORI CONSOLE:', errors.length ? errors : 'nessuno');
  assert(errors.length === 0, 'nessun errore console/page nel flusso live');
  await page.close();
  await browser.close();
  console.log('UI LIVE FLOW: OK');
  process.exit(0);
})().catch((e) => { console.error('FATAL', e.stack || e); process.exit(1); });
