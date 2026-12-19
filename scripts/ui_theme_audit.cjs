/* Audit UI tema chiaro/scuro e schede Trascrizione/Studio su una sessione reale (server 8765). */
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const pw = require('C:/Users/Giovanni/Desktop/Deepseek-harness/node_modules/.pnpm/playwright@1.61.1/node_modules/playwright');
const BASE = 'http://127.0.0.1:8765';
const SID = 'ba78ddc8-b552-4162-9cba-22f22eb31ae9';
function assert(c, m) { if (!c) throw new Error('ASSERT FAILED: ' + m); console.log('  ok:', m); }
async function theme(page, value) {
  await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, value);
  await page.waitForTimeout(200);
}
async function scrollTo(page, sel) {
  await page.evaluate((s) => {
    const el = document.querySelector(s); const main = document.getElementById('main');
    if (el) { el.scrollIntoView({ block: 'start' }); main.scrollTop = Math.max(0, main.scrollTop - 230); }
  }, sel);
  await page.waitForTimeout(180);
}
async function open(page, suffix) {
  await page.goto(BASE + '/#/session/' + SID + suffix, { waitUntil: 'networkidle' });
}

(async () => {
  const browser = await pw.chromium.connectOverCDP('http://127.0.0.1:9222');
  const ctx = browser.contexts()[0];
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1440, height: 1000 });
  const errors = [];
  page.on('pageerror', (e) => { errors.push('pageerror: ' + e.message); console.log('PAGEERROR', e.message); });
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.log('CONSOLE ERROR', m.text().slice(0, 250)); } });

  console.log('1. Trascrizione: solo trascrizione e player');
  await open(page, '');
  await page.waitForSelector('#transcript .seg');
  await theme(page, 'light');
  const transcriptMetrics = await page.evaluate(() => {
    const main = document.getElementById('main'), tr = document.getElementById('transcript');
    return {
      viewport: innerHeight, mainClient: main.clientHeight, mainScroll: main.scrollHeight,
      transcriptTop: Math.round(tr.getBoundingClientRect().top + main.scrollTop), transcriptHeight: Math.round(tr.getBoundingClientRect().height),
      studyBlocks: document.querySelectorAll('#recall,#keypoints,#unclear,#suggestions,#exercises,.study-tabs').length,
    };
  });
  console.log('TRANSCRIPT METRICS:', JSON.stringify(transcriptMetrics, null, 2));
  assert(transcriptMetrics.studyBlocks === 0, 'nessun pannello di studio nella scheda Trascrizione');
  assert(transcriptMetrics.transcriptTop < 1400, 'la trascrizione inizia entro circa una schermata (top=' + transcriptMetrics.transcriptTop + 'px)');
  await page.screenshot({ path: path.join(SHOTS, '51-scheda-trascrizione.png') });

  console.log('2. Studio → Ripasso in chiaro e scuro');
  await open(page, '/studio/ripasso');
  await page.waitForSelector('#recall');
  await page.waitForSelector('#keypoints');
  await theme(page, 'light');
  await page.evaluate(() => { document.getElementById('main').scrollTop = 0; });
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(SHOTS, '48-tema-chiaro-ripasso.png') });
  await theme(page, 'dark');
  await page.screenshot({ path: path.join(SHOTS, '45-tema-scuro-ripasso.png') });
  const darkRip = await page.evaluate(() => ({
    recallBg: getComputedStyle(document.querySelector('.recall')).backgroundImage,
    recallText: getComputedStyle(document.querySelector('.recall-text')).color,
    tabsBg: getComputedStyle(document.querySelector('.study-tabs')).backgroundColor,
    activeStudy: document.querySelector('.study-tab.is-active')?.innerText.trim(),
  }));
  console.log('DARK RIPASSO:', JSON.stringify(darkRip));
  assert(/rgb\(32, 40, 32\)/.test(darkRip.recallBg || ''), 'Auto-spiegazione usa gradiente verde scuro');
  assert(darkRip.activeStudy.includes('Ripasso'), 'la sotto-scheda Ripasso è attiva');

  console.log('3. Studio → Domande in chiaro e scuro');
  await open(page, '/studio/domande');
  await page.waitForSelector('#suggestions');
  await page.waitForSelector('#unclear');
  await theme(page, 'light');
  await scrollTo(page, '#suggestions');
  await page.screenshot({ path: path.join(SHOTS, '44-tema-chiaro-domande.png') });
  await theme(page, 'dark');
  await page.screenshot({ path: path.join(SHOTS, '43-tema-scuro-domande.png') });
  const darkDom = await page.evaluate(() => {
    const cs = (s) => { const el = document.querySelector(s); return el ? getComputedStyle(el) : null; };
    return {
      suggestionsBg: cs('.suggestions')?.backgroundImage,
      suggTagBg: cs('.sugg-tag')?.backgroundColor, suggTagFg: cs('.sugg-tag')?.color,
      suggestionKind: cs('.suggestion-kind')?.color, suggestionText: cs('.suggestion-text')?.color,
      unclearBg: cs('.unclear')?.backgroundImage, unclearCountBg: cs('.unclear-count')?.backgroundColor,
    };
  });
  console.log('DARK DOMANDE:', JSON.stringify(darkDom));
  assert(/rgb\(27, 42, 51\)/.test(darkDom.suggestionsBg || ''), 'Domande suggerite usa gradiente scuro');
  assert(darkDom.suggTagBg === 'rgb(36, 54, 64)' && darkDom.suggTagFg === 'rgb(168, 206, 230)', 'badge Domande leggibile nel tema scuro');
  assert(darkDom.suggestionText === 'rgb(240, 233, 218)', 'testo domanda usa inchiostro scuro del tema');
  assert(/rgb\(44, 39, 24\)/.test(darkDom.unclearBg || ''), 'Punti da chiarire usa gradiente giallo scuro');
  await scrollTo(page, '#unclear');
  await page.screenshot({ path: path.join(SHOTS, '47-tema-scuro-punti.png') });

  console.log('4. Studio → Esercizi in scuro');
  await open(page, '/studio/esercizi');
  await page.waitForSelector('#exercises');
  await theme(page, 'dark');
  const exInfo = await page.evaluate(() => ({
    bg: getComputedStyle(document.querySelector('.exercises')).backgroundImage,
    maxWords: Math.max(0, ...Array.from(document.querySelectorAll('.exercise-prompt')).map((el) => el.innerText.trim().split(/\s+/).length)),
    activeStudy: document.querySelector('.study-tab.is-active')?.innerText.trim(),
  }));
  console.log('DARK ESERCIZI:', JSON.stringify(exInfo));
  assert(/rgb\(41, 37, 29\)/.test(exInfo.bg || ''), 'Esercizi usa gradiente caldo scuro');
  assert(exInfo.maxWords <= 31, 'nessun prompt enorme: massimo ' + exInfo.maxWords + ' parole');
  assert(exInfo.activeStudy.includes('Esercizi'), 'la sotto-scheda Esercizi è attiva');
  await scrollTo(page, '#exercises');
  await page.screenshot({ path: path.join(SHOTS, '46-tema-scuro-esercizi.png') });

  console.log('5. Libreria e Piano di ripasso in scuro');
  await theme(page, 'dark');
  await page.goto(BASE + '/#/library', { waitUntil: 'networkidle' });
  await page.waitForSelector('.lib-card');
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOTS, '49-tema-scuro-libreria.png') });
  const libInfo = await page.evaluate(() => ({ cards: document.querySelectorAll('.lib-card').length, body: getComputedStyle(document.body).backgroundColor }));
  assert(libInfo.cards >= 1 && libInfo.body === 'rgb(21, 19, 15)', 'Libreria e sfondo scuro presenti');
  const d = new Date(); d.setDate(d.getDate() + 20);
  const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const rr = await fetch(BASE + '/api/study/exam-date', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ exam_date: iso }) });
  assert(rr.ok, 'piano di prova creato per lo screenshot');
  await page.goto(BASE + '/#/study', { waitUntil: 'networkidle' });
  await page.waitForSelector('.study-summary');
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOTS, '50-tema-scuro-studio.png') });
  assert((await page.locator('.study-task').count()) >= 1, 'Piano di ripasso visibile in tema scuro');
  assert(errors.length === 0, 'nessun errore console/page');
  console.log('THEME AUDIT: OK');
  await page.close();
  await browser.close();
  process.exit(0);
})().catch((e) => { console.error('FATAL', e.stack || e); process.exit(1); });
