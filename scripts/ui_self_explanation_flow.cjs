/* Test UI v1.12: Auto-spiegazione prima dei Punti chiave. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'data-test', 'ui-recall');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const pw = require('C:/Users/Giovanni/Desktop/Deepseek-harness/node_modules/.pnpm/playwright@1.61.1/node_modules/playwright');
const BASE = 'http://127.0.0.1:8765';
function assert(c, m) { if (!c) throw new Error('ASSERT FAILED: ' + m); console.log('  ok:', m); }
async function sessionGet(sid) { const r = await fetch(BASE + '/api/sessions/' + sid); if (!r.ok) throw new Error(r.status); return r.json(); }
async function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

let SID;
function seed() {
  fs.mkdirSync(DATA, { recursive: true });
  fs.rmSync(path.join(DATA, 'sessions'), { recursive: true, force: true });
  SID = crypto.randomUUID();
  const dir = path.join(DATA, 'sessions', SID);
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'testdata', 'formats', 'short2s.wav'), path.join(dir, 'audio.wav'));
  fs.writeFileSync(path.join(dir, 'session.json'), JSON.stringify({
    id: SID, title: 'Auto-spiegazione di prova', created_at: '2026-12-19T12:30:00+01:00',
    duration: 2, language: 'it', model: 'base', word_count: 18, tags: [],
    source: { kind: 'file', name: 'lezione.wav', ext: 'wav' },
    segments: [
      { start: 0, end: 1, text: 'La fotosintesi usa la luce solare.', words: [] },
      { start: 1, end: 2, text: 'Ricorda che produce zuccheri e ossigeno.', words: [] },
    ],
  }), 'utf8');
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

  console.log('1. Riquadro Auto-spiegazione prima dei Punti chiave');
  await page.goto(BASE + '/#/session/' + SID + '/studio/ripasso', { waitUntil: 'networkidle' });
  await page.waitForSelector('#recall');
  await page.waitForSelector('#keypoints');
  const pos = await page.evaluate(() => {
    const a = document.getElementById('recall'), b = document.getElementById('keypoints');
    return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? 'prima' : 'dopo';
  });
  assert(pos === 'prima', 'auto-spiegazione compare prima dei Punti chiave');
  assert((await page.locator('#recallText').inputValue()) === '', 'testo vuoto all’inizio');
  assert((await page.locator('#recallCount').innerText()).trim() === '0 parole', 'conteggio iniziale 0 parole');
  assert((await page.locator('#btnRecallSave').innerText()).includes('Salva e confronta'), 'pulsante salva presente');
  assert((await page.locator('#btnRecallDelete').count()) === 0, 'nessun cancella all’inizio');

  console.log('2. Scrivi e salva la spiegazione');
  const text = 'La fotosintesi trasforma la luce in energia';
  await page.fill('#recallText', text);
  assert((await page.locator('#recallCount').innerText()).trim() === '7 parole', 'conteggio parole aggiornato in tempo reale');
  await page.click('#btnRecallSave');
  await page.waitForSelector('#btnRecallDelete');
  assert((await page.locator('#recallText').inputValue()) === text, 'testo presente dopo salvataggio');
  let s = await sessionGet(SID);
  assert(s.self_explanation && s.self_explanation.text === text && s.self_explanation.word_count === 7, 'auto-spiegazione salvata sul server');
  await page.evaluate(() => document.getElementById('recall').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOTS, '40-auto-spiegazione.png') });

  console.log('3. Reload: la risposta resta');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#recall');
  assert((await page.locator('#recallText').inputValue()) === text, 'testo persistente dopo reload');
  assert((await page.locator('#btnRecallSave').innerText()).includes('Aggiorna e confronta'), 'pulsante aggiorna dopo salvataggio');

  console.log('4. Aggiorna la risposta e poi cancellala');
  const text2 = 'Fotosintesi: luce in energia chimica';
  await page.fill('#recallText', text2);
  await page.click('#btnRecallSave');
  for (let i = 0; i < 50; i++) { s = await sessionGet(SID); if (s.self_explanation?.text === text2) break; await sleep(100); }
  assert(s.self_explanation.text === text2 && s.self_explanation.word_count === 5, 'auto-spiegazione aggiornata e conteggio corretto');
  await page.click('#btnRecallDelete');
  await page.waitForFunction(() => document.querySelector('#recallText')?.value === '');
  assert((await page.locator('#recallCount').innerText()).trim() === '0 parole', 'conteggio torna a zero');
  assert((await sessionGet(SID)).self_explanation == null, 'auto-spiegazione cancellata sul server');
  assert(errors.length === 0, 'nessun errore console/page');
  console.log('UI SELF EXPLANATION FLOW: OK');
  await page.close();
  await browser.close();
  process.exit(0);
})().catch((e) => { console.error('FATAL', e.stack || e); process.exit(1); });
