/* Test UI v1.9: Domande suggerite locali → aggiungi a «?». */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'data-test', 'ui-suggestions');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const pw = require('C:/Users/Giovanni/Desktop/Deepseek-harness/node_modules/.pnpm/playwright@1.61.1/node_modules/playwright');
const BASE = 'http://127.0.0.1:8765';
function assert(c, m) { if (!c) throw new Error('ASSERT FAILED: ' + m); console.log('  ok:', m); }
async function apiGet(p) { const r = await fetch(BASE + p); if (!r.ok) throw new Error('GET ' + p + ' ' + r.status); return r.json(); }
async function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

let SID;
function seed() {
  fs.mkdirSync(DATA, { recursive: true });
  fs.rmSync(path.join(DATA, 'sessions'), { recursive: true, force: true });
  SID = crypto.randomUUID();
  const dir = path.join(DATA, 'sessions', SID);
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'testdata', 'formats', 'short2s.wav'), path.join(dir, 'audio.wav'));
  const session = {
    id: SID, title: 'Lezione con domande suggerite', created_at: '2026-12-19T11:30:00+01:00',
    duration: 18, language: 'it', model: 'base', word_count: 40,
    source: { kind: 'file', name: 'lezione_spunti.wav', ext: 'wav' },
    segments: [
      { start: 0, end: 3, text: 'La fotosintesi avviene nei cloroplasti.', words: [] },
      { start: 3, end: 6, text: 'La fotosintesi avviene sempre nelle piante verdi e in tutti gli organismi autotrofi.', words: [] },
      { start: 6, end: 9, text: 'La fase luminosa produce 30 molecole di ATP in 20 secondi.', words: [] },
      { start: 9, end: 12, text: 'La fotor espirazione si definisce un processo inverso alla fotosintesi.', words: [] },
      { start: 12, end: 15, text: 'La differenza tra fase luminosa e ciclo di Calvin è fondamentale.', words: [] },
      { start: 15, end: 18, text: 'Per esempio la clorofilla assorbe la luce.', words: [] },
    ],
  };
  fs.writeFileSync(path.join(dir, 'session.json'), JSON.stringify(session), 'utf8');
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

  console.log('1. Pannello Domande suggerite');
  await page.goto(BASE + '/#/session/' + SID + '/studio/domande', { waitUntil: 'networkidle' });
  await page.waitForSelector('#suggestions');
  const cards = page.locator('.suggestion');
  assert((await cards.count()) >= 3 && (await cards.count()) <= 6, 'poche domande suggerite');
  const text = await page.locator('#suggestions').innerText();
  console.log('   suggerimenti:', (await cards.count()), '|', (await page.locator('.suggestion-kind').allInnerTexts()).join(' · '));
  assert(text.includes('Domande suggerite') && text.toLowerCase().includes('caso limite') && text.toLowerCase().includes('chiarimento'), 'titolo e categorie visibili');
  assert((await page.locator('.suggestion-time').count()) === (await cards.count()), 'ogni domanda ha il minuto di riferimento');
  assert((await page.locator('.suggestion-quote').count()) === (await cards.count()), 'ogni domanda cita la frase');

  console.log('2. Aggiungi la prima domanda ai punti «?»');
  const first = cards.first();
  const qText = await first.locator('.suggestion-text').innerText();
  const qQuote = await first.locator('.suggestion-quote').innerText();
  console.log('   domanda:', qText.slice(0, 160));
  await first.locator('.suggestion-save').click();
  await page.waitForSelector('#unclear');
  const note = await page.locator('.unclear-note-input').first().inputValue();
  assert(note === qText, 'la domanda suggerita è salvata come nota nel punto ?');
  let s = await apiGet('/api/sessions/' + SID);
  assert(s.unclear_points.length === 1 && s.unclear_points[0].note === qText, 'punto «?» col note sul server');
  assert(qQuote.length > 5, 'citazione riportata');
  await page.locator('#suggestions').scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS, '36-domande-suggerite.png') });

  console.log('3. Reload e suggerimenti ancora presenti');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#suggestions');
  await page.waitForSelector('#unclear');
  assert((await page.locator('.suggestion').count()) >= 3, 'suggerimenti ancora presenti dopo reload');
  assert((await page.locator('.unclear-note-input').first().inputValue()) === qText, 'domanda salvata persiste');
  // rilanciare lo stesso suggerimento non duplica il punto
  const current = page.locator('.suggestion').filter({ hasText: qText }).first();
  if (await current.count()) {
    await current.locator('.suggestion-save').click();
    await page.waitForTimeout(500);
  }
  s = await apiGet('/api/sessions/' + SID);
  assert(s.unclear_points.length === 1, 'lo stesso suggerimento non crea un secondo punto');
  assert(errors.length === 0, 'nessun errore console/page');
  console.log('UI SUGGESTIONS FLOW: OK');
  await page.close();
  await browser.close();
  process.exit(0);
})().catch((e) => { console.error('FATAL', e.stack || e); process.exit(1); });
