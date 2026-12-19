/* Test UI v1.10.1: esercizi generati dal contenuto della lezione. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'data-test', 'ui-exercises');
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
    id: SID, title: 'Lezione con esercizi', created_at: '2026-12-19T12:00:00+01:00',
    duration: 24, language: 'it', model: 'base', word_count: 50, tags: [],
    source: { kind: 'file', name: 'lezione_esercizi.wav', ext: 'wav' },
    segments: [
      { start: 0, end: 5, text: 'La fotosintesi clorofilliana trasforma la luce solare in energia chimica.', words: [] },
      { start: 5, end: 10, text: 'La fase luminosa produce 30 molecole di ATP in 20 secondi.', words: [] },
      { start: 10, end: 15, text: 'Il ciclo di Calvin avviene nel cloroplasto e produce zuccheri semplici.', words: [] },
      { start: 15, end: 20, text: 'La clorofilla assorbe la luce rossa e blu durante la fotosintesi.', words: [] },
      { start: 20, end: 24, text: 'La fotosintesi è importante per la vita sulla Terra.', words: [] },
    ],
  }), 'utf8');
}

(async () => {
  seed();
  const res = await (await fetch(BASE + '/api/sessions/' + SID + '/exercises')).json();
  const exercises = res.exercises;
  assert(exercises.length >= 2, 'API esercizi disponibile');
  const browser = await pw.chromium.connectOverCDP('http://127.0.0.1:9222');
  const ctx = browser.contexts()[0];
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1440, height: 940 });
  const errors = [];
  page.on('pageerror', (e) => { errors.push('pageerror: ' + e.message); console.log('PAGEERROR', e.message); });
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.log('CONSOLE ERROR', m.text().slice(0, 300)); } });

  console.log('1. Pannello Esercizi nella sessione');
  await page.goto(BASE + '/#/session/' + SID + '/studio/esercizi', { waitUntil: 'networkidle' });
  await page.waitForSelector('#exercises');
  assert((await page.locator('.exercise').count()) === exercises.length, 'un esercizio per rigenerato dall’API');
  assert((await page.locator('.exercise-option').count()) >= 3, 'opzioni cliccabili presenti');
  assert((await page.locator('.exercise-prompt').count()) === exercises.length, 'prompt visibili');
  const firstCorrect = exercises.find((x) => x.kind === 'cloze').correct_index;

  console.log('2. Risposta sbagliata → riprova; risposta corretta → Esatto');
  const first = page.locator('.exercise').first();
  // fallback: scegli direttamente un indice diverso dal corretto
  const wrongIndex = firstCorrect === 0 ? 1 : 0;
  await first.locator('.exercise-option').nth(wrongIndex).click();
  await page.waitForFunction(() => document.querySelector('.exercise .exercise-feedback')?.innerText.includes('riprova'));
  assert((await first.locator('.exercise-option.is-wrong').count()) === 1, 'opzione sbagliata marcata');
  await first.locator('.exercise-option').nth(firstCorrect).click();
  await page.waitForFunction(() => document.querySelector('.exercise.is-correct .exercise-feedback')?.innerText.includes('Esatto'));
  assert(await first.evaluate((el) => el.classList.contains('is-correct')), 'esercizio completato correttamente');
  assert((await first.locator('.exercise-feedback').innerText()).includes('Testo della lezione'), 'feedback con la frase della lezione');
  await page.locator('#exercises').scrollIntoViewIfNeeded();
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOTS, '39-esercizi.png') });

  console.log('3. Reload: gli esercizi restano generati in modo deterministico');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#exercises');
  assert((await page.locator('.exercise').count()) === exercises.length, 'stesso numero di esercizi dopo reload');
  assert(errors.length === 0, 'nessun errore console/page');
  console.log('UI EXERCISES FLOW: OK');
  await page.close();
  await browser.close();
  process.exit(0);
})().catch((e) => { console.error('FATAL', e.stack || e); process.exit(1); });
