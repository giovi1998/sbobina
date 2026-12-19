/* Test UI v1.16: la vista Trascrizione mostra solo trascrizione; il resto va in Studio. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'data-test', 'ui-session-tabs');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const pw = require('C:/Users/Giovanni/Desktop/Deepseek-harness/node_modules/.pnpm/playwright@1.61.1/node_modules/playwright');
const BASE = 'http://127.0.0.1:8765';
function assert(c, m) { if (!c) throw new Error('ASSERT FAILED: ' + m); console.log('  ok:', m); }
let SID;
function seed() {
  fs.mkdirSync(DATA, { recursive: true });
  fs.rmSync(path.join(DATA, 'sessions'), { recursive: true, force: true });
  SID = crypto.randomUUID();
  const dir = path.join(DATA, 'sessions', SID);
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'testdata', 'formats', 'short2s.wav'), path.join(dir, 'audio.wav'));
  fs.writeFileSync(path.join(dir, 'session.json'), JSON.stringify({
    id: SID, title: 'Sessione con schede di studio', created_at: '2026-12-19T13:00:00+01:00',
    duration: 18, language: 'it', model: 'base', word_count: 65, tags: ['fotosintesi'],
    source: { kind: 'file', name: 'lezione_schede.wav', ext: 'wav' },
    segments: [
      { start: 0, end: 3, text: 'La fotosintesi avviene nei cloroplasti.', words: [] },
      { start: 3, end: 6, text: 'La fotosintesi avviene sempre nelle piante verdi e in tutti gli organismi autotrofi.', words: [] },
      { start: 6, end: 9, text: 'Ricorda che la fotosintesi è importante per la vita sulla Terra.', words: [] },
      { start: 9, end: 12, text: 'La fase luminosa produce 30 molecole di ATP in 20 secondi.', words: [] },
      { start: 12, end: 15, text: 'La differenza tra fase luminosa e ciclo di Calvin è fondamentale.', words: [] },
      { start: 15, end: 18, text: 'Per esempio la clorofilla assorbe la luce rossa e blu.', words: [] },
    ],
  }), 'utf8');
}
async function check(page) {
  const res = {};
  for (const sel of ['#transcript', '#recall', '#keypoints', '#unclear', '#suggestions', '#exercises', '.study-tabs']) {
    res[sel] = await page.locator(sel).count();
  }
  return res;
}
(async () => {
  seed();
  const browser = await pw.chromium.connectOverCDP('http://127.0.0.1:9222');
  const ctx = browser.contexts()[0];
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1440, height: 940 });
  const errors = [];
  page.on('pageerror', (e) => { errors.push('pageerror: ' + e.message); console.log('PAGEERROR', e.message); });
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.log('CONSOLE ERROR', m.text().slice(0, 300)); } });

  console.log('1. La scheda Trascrizione contiene solo player e trascrizione');
  await page.goto(BASE + '/#/session/' + SID, { waitUntil: 'networkidle' });
  await page.waitForSelector('#sessionTitle');
  await page.waitForSelector('#transcript .seg');
  let c = await check(page);
  console.log('   elementi:', JSON.stringify(c));
  assert(c['#transcript'] === 1 && c['.study-tabs'] === 0, 'solo trascrizione, nessuna sotto-scheda Studio');
  assert(c['#recall'] === 0 && c['#keypoints'] === 0 && c['#unclear'] === 0 && c['#suggestions'] === 0 && c['#exercises'] === 0, 'nessun pannello di studio nella Trascrizione');
  assert((await page.locator('.session-tabs .stab').count()) === 5, '5 schede di sessione: Trascrizione, Studio, Documento, PDF, Schema');
  assert((await page.locator('.session-tabs .stab.is-active').innerText()).includes('Trascrizione'), 'Trascrizione attiva');
  await page.screenshot({ path: path.join(SHOTS, '51-scheda-trascrizione.png') });
  await page.waitForFunction(() => state.sessionView?.audio?.readyState >= 1);
  await page.evaluate(() => { state.sessionView.audio.currentTime = 0.75; });
  await page.waitForTimeout(100);

  console.log('2. Clic su Studio → Ripasso con Auto-spiegazione e Punti chiave');
  await page.click('.stab:has-text("Studio")');
  await page.waitForFunction(() => location.hash.endsWith('/studio'));
  await page.waitForSelector('#recall');
  await page.waitForSelector('#keypoints');
  await page.waitForFunction(() => state.sessionView?.audio?.readyState >= 1);
  const audioMemoTime = await page.evaluate(() => state.sessionView.audio.currentTime);
  assert(Math.abs(audioMemoTime - 0.75) < 0.35, 'la posizione dell’audio si conserva cambiando scheda');
  c = await check(page);
  console.log('   elementi:', JSON.stringify(c));
  assert(c['#transcript'] === 0 && c['#recall'] === 1 && c['#keypoints'] === 1, 'Studio → Ripasso: solo i pannelli di ripasso');
  assert((await page.locator('.study-tab').count()) === 3, 'tre sotto-schede Studio');
  assert((await page.locator('.study-tab.is-active').innerText()).includes('Ripasso'), 'Ripasso attiva');
  assert((await page.locator('.session-tabs .stab.is-active').innerText()).includes('Studio'), 'Studio attiva nella barra di sessione');
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(SHOTS, '52-scheda-studio.png') });

  console.log('3. Domande → Punti da chiarire e Domande suggerite');
  await page.click('.study-tab:has-text("Domande")');
  await page.waitForFunction(() => location.hash.endsWith('/studio/domande'));
  await page.waitForSelector('#suggestions');
  c = await check(page);
  assert(c['#suggestions'] >= 1 || c['#suggestions'] === 1, 'Domande suggerite presenti');
  assert(c['#recall'] === 0 && c['#exercises'] === 0, 'nella scheda Domande non compaiono ripasso o esercizi');
  assert((await page.locator('.study-tab.is-active').innerText()).includes('Domande'), 'Domande attiva');

  console.log('4. Esercizi e reload → resta sulla sotto-scheda');
  await page.click('.study-tab:has-text("Esercizi")');
  await page.waitForFunction(() => location.hash.endsWith('/studio/esercizi'));
  await page.waitForSelector('#exercises');
  assert((await page.locator('.study-tab.is-active').innerText()).includes('Esercizi'), 'Esercizi attiva');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#exercises');
  assert((await page.locator('.study-tab.is-active').innerText()).includes('Esercizi'), 'la sotto-scheda resta Esercizi dopo reload');
  assert((await page.locator('#transcript').count()) === 0, 'la vista Studio non mostra la trascrizione');

  console.log('5. Link diretto e ritorno alla Trascrizione');
  await page.goto(BASE + '/#/session/' + SID + '/studio/domande', { waitUntil: 'networkidle' });
  await page.waitForSelector('#suggestions');
  assert((await page.locator('.study-tab.is-active').innerText()).includes('Domande'), 'deep link a Studio → Domande');
  await page.click('.stab:has-text("Trascrizione")');
  await page.waitForSelector('#transcript');
  c = await check(page);
  assert(c['#transcript'] === 1 && c['#suggestions'] === 0 && c['#recall'] === 0, 'ritorno a Trascrizione pulita');
  assert(errors.length === 0, 'nessun errore console/page nel tab flow');
  console.log('UI SESSION TABS FLOW: OK');
  await page.close();
  await browser.close();
  process.exit(0);
})().catch((e) => { console.error('FATAL', e.stack || e); process.exit(1); });
