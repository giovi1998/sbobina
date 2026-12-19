/* Test UI v1.16: tasto «?» dalla Trascrizione → Studio/Domande, note, risolto, elimina. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'data-test', 'ui-unclear');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const pw = require('C:/Users/Giovanni/Desktop/Deepseek-harness/node_modules/.pnpm/playwright@1.61.1/node_modules/playwright');
const BASE = 'http://127.0.0.1:8765';
function assert(c, m) { if (!c) throw new Error('ASSERT FAILED: ' + m); console.log('  ok:', m); }
async function apiGet(p) { const r = await fetch(BASE + p); if (!r.ok) throw new Error('GET ' + p + ' ' + r.status); return r.json(); }
async function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

let SID;
async function seed() {
  fs.mkdirSync(DATA, { recursive: true });
  fs.rmSync(path.join(DATA, 'sessions'), { recursive: true, force: true });
  SID = crypto.randomUUID();
  const dir = path.join(DATA, 'sessions', SID);
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'testdata', 'formats', 'short2s.wav'), path.join(dir, 'audio.wav'));
  const session = {
    id: SID, title: 'Lezione con dubbi da chiarire', created_at: '2026-12-19T11:00:00+01:00',
    duration: 9, language: 'it', model: 'base', word_count: 18,
    source: { kind: 'file', name: 'lezione_dubbio.wav', ext: 'wav' },
    segments: [
      { start: 0, end: 3, text: 'Il primo concetto è chiaro.', words: [] },
      { start: 3, end: 6, text: 'Il secondo concetto non mi è chiaro per niente.', words: [] },
      { start: 6, end: 9, text: 'Il terzo concetto è un esempio.', words: [] },
    ],
  };
  fs.writeFileSync(path.join(dir, 'session.json'), JSON.stringify(session), 'utf8');
}

(async () => {
  await seed();
  const browser = await pw.chromium.connectOverCDP('http://127.0.0.1:9222');
  const ctx = browser.contexts()[0];
  try { await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE }); } catch (e) { console.log('grant clipboard:', e.message); }
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1440, height: 940 });
  const errors = [];
  page.on('pageerror', (e) => { errors.push('pageerror: ' + e.message); console.log('PAGEERROR', e.message); });
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.log('CONSOLE ERROR', m.text().slice(0, 300)); } });
  const openTranscript = async () => {
    await page.goto(BASE + '/#/session/' + SID, { waitUntil: 'networkidle' });
    await page.waitForSelector('#transcript .seg');
  };
  const openDomande = async () => {
    await page.goto(BASE + '/#/session/' + SID + '/studio/domande', { waitUntil: 'networkidle' });
    await page.waitForSelector('#sessionTitle');
  };

  console.log('1. Dalla Trascrizione segna il secondo punto con «?» e apri Domande dal toast');
  await openTranscript();
  await page.waitForSelector('#sessionTitle');
  assert((await page.locator('.seg-question').count()) === 3, 'ogni frase ha il tasto ?');
  assert((await page.locator('#unclear').count()) === 0, 'nessun pannello prima del segno nella Trascrizione');
  await page.locator('.seg-question[data-unclear-seg="1"]').click();
  await page.waitForSelector('.toast-action');
  assert((await page.locator('#transcript').count()) === 1 && (await page.locator('#unclear').count()) === 0, 'il tasto ? non riempie la Trascrizione: resta solo trascrizione');
  await page.locator('.toast-action').click();
  await page.waitForFunction(() => location.hash.endsWith('/studio/domande'));
  await page.waitForSelector('#unclear');
  assert((await page.locator('.unclear-item').count()) === 1, 'un punto da chiarire nel pannello');
  assert((await page.locator('.study-tab.is-active').innerText()).includes('Domande'), 'Studio → Domande è attivo');
  let s = await apiGet('/api/sessions/' + SID);
  assert(s.unclear_points.length === 1 && s.unclear_points[0].seg === 1, 'punto salvato sul server');
  assert((await apiGet('/api/sessions')).sessions[0].unclear_count === 1, 'conteggio aperto in Libreria');
  await openTranscript();
  assert((await page.locator('.seg-question.is-marked').count()) === 1, 'la frase segnata mostra il ? attivo nella Trascrizione');
  await openDomande();
  await page.waitForSelector('.unclear-item');

  console.log('2. Scrivi la domanda e salva on blur');
  const note = 'Perché succede solo di notte?';
  await page.fill('.unclear-note-input', note);
  await page.locator('.unclear-note-input').press('Tab');
  for (let i = 0; i < 60; i++) { s = await apiGet('/api/sessions/' + SID); if ((s.unclear_points || [])[0]?.note === note) break; await sleep(120); }
  assert(s.unclear_points[0].note === note, 'nota salvata sul server');

  console.log('3. Copia domande per il ricevimento');
  await page.click('#btnCopyUnclear');
  await page.waitForTimeout(400);
  const clip = await page.evaluate(async () => await navigator.clipboard.readText()).catch(() => '');
  assert(clip.includes('Domande da portare al ricevimento') && clip.includes(note), 'clipboard con testo e nota');
  await page.evaluate(() => { document.querySelector('#unclear').scrollIntoView({ block: 'center' }); });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOTS, '35-punti-da-chiare.png') });

  console.log('4. Reload: la domanda persiste nella scheda Domande');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.unclear-item');
  assert((await page.locator('.unclear-note-input').inputValue()) === note, 'nota visibile dopo reload');
  assert((await page.locator('.study-tab.is-active').innerText()).includes('Domande'), 'la sotto-scheda resta Domande');

  console.log('5. Segna come chiarito, riapri e togli il segno «?»');
  await page.locator('[data-unclear-resolve]').click();
  await page.waitForFunction(() => (document.querySelector('.unclear-count')?.innerText || '').includes('0 aperti'));
  s = await apiGet('/api/sessions/' + SID);
  assert(s.unclear_points[0].resolved === true, 'punto risolto sul server');
  await openTranscript();
  assert((await page.locator('.seg-question.is-marked').count()) === 0, 'il ? non è più attivo dopo risolto');
  await page.locator('.seg-question[data-unclear-seg="1"]').click();
  await page.waitForSelector('.toast-action');
  await page.locator('.toast-action').click();
  await page.waitForFunction(() => document.querySelectorAll('.unclear-item').length === 2);
  s = await apiGet('/api/sessions/' + SID);
  assert(s.unclear_points.length === 2 && s.unclear_points.filter((p) => !p.resolved).length === 1, 'nuovo punto aperto dopo resolved');
  await openTranscript();
  await page.locator('.seg-question[data-unclear-seg="1"]').click();
  for (let i = 0; i < 60; i++) { s = await apiGet('/api/sessions/' + SID); if (s.unclear_points.length === 1) break; await sleep(120); }
  assert(s.unclear_points.length === 1, 'click sul ? aperto rimuove il segno');
  await openDomande();
  await page.waitForSelector('.unclear-item');

  console.log('6. Elimina il punto risolto e verifica pannello vuoto');
  await page.locator('[data-unclear-delete]').click();
  await page.waitForFunction(() => !document.querySelector('#unclear'));
  s = await apiGet('/api/sessions/' + SID);
  assert(s.unclear_points.length === 0, 'punto eliminato sul server');
  assert(errors.length === 0, 'nessun errore console/page');
  console.log('UI UNCLEAR FLOW: OK');
  await page.close();
  await browser.close();
  process.exit(0);
})().catch((e) => { console.error('FATAL', e.stack || e); process.exit(1); });
