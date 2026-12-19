/* Test UI v1.18: pacchetto di studio condiviso (export dalla sessione, import dalla Libreria). */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'data-test', 'ui-share-pack');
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
  const now = new Date().toISOString();
  fs.writeFileSync(path.join(dir, 'session.json'), JSON.stringify({
    id: SID, title: 'Fotosintesi condivisa', created_at: '2026-12-19T14:00:00+01:00',
    duration: 2, language: 'it', model: 'base', word_count: 20, subject: 'Biologia', tags: ['fotosintesi', 'gruppo'],
    source: { kind: 'file', name: 'lezione.wav', ext: 'wav' },
    segments: [
      { start: 0, end: 1, text: 'La fotosintesi avviene nei cloroplasti.', words: [] },
      { start: 1, end: 2, text: 'La clorofilla assorbe la luce rossa e blu.', words: [] },
    ],
    study_questions: [{ text: 'Che cos’è la fotosintesi?', seg: 0, kind_label: 'Definizione' }],
    self_explanation: { text: 'Ho capito che la fotosintesi usa la luce.', word_count: 7, created_at: now, updated_at: now },
    unclear_points: [{ id: 'u-share', seg: 1, start: 1, end: 2, text: 'La clorofilla assorbe la luce rossa e blu.', note: 'Perché anche il blu?', resolved: false, created_at: now }],
  }), 'utf8');
  fs.writeFileSync(path.join(dir, 'notes.json'), JSON.stringify({ version: 1, html: '<h1>Appunti del gruppo</h1><p>Nota condivisa.</p>', strokes: [], updated_at: now }), 'utf8');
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

  console.log('1. Dalla sessione scarico il pacchetto condiviso');
  await page.goto(BASE + '/#/session/' + SID, { waitUntil: 'networkidle' });
  await page.waitForSelector('#btnSharePack');
  assert((await page.locator('#btnSharePack').getAttribute('href')) === '/api/sessions/' + SID + '/share', 'pulsante Condividi pacchetto collegato all’endpoint');
  const dlDir = path.join(ROOT, 'data-test', 'ui-share-download');
  fs.mkdirSync(dlDir, { recursive: true });
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click('#btnSharePack')]);
  const zipPath = path.join(dlDir, dl.suggestedFilename());
  await dl.saveAs(zipPath);
  const sig = Buffer.from(fs.readFileSync(zipPath).subarray(0, 4));
  console.log('   download:', dl.suggestedFilename(), fs.statSync(zipPath).size, 'byte');
  assert(sig.toString('hex') === '504b0304', 'il download è uno ZIP valido (firma PK)');
  assert((await page.locator('#sessionTitle').innerText()) === 'Fotosintesi condivisa', 'la sessione originale resta aperta');

  console.log('2. Libreria → Importa pacchetto condiviso');
  await page.goto(BASE + '/#/library', { waitUntil: 'networkidle' });
  await page.waitForSelector('#btnImportShare');
  assert((await page.locator('.lib-card').count()) === 1, 'prima dell’import: una sbobina');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#btnImportShare')]);
  await fc.setFiles(zipPath);
  await page.waitForFunction(() => (document.body.innerText || '').includes('Sbobina importata'));
  await page.waitForFunction(() => document.querySelectorAll('.lib-card').length === 2);
  const cards = (await page.locator('.lib-card').allInnerTexts()).join('\n');
  assert(cards.includes('Fotosintesi condivisa'), 'la nuova sbobina compare in Libreria');
  assert((await page.locator('#toasts .toast-action').count()) === 1, 'toast con azione Apri');
  await page.screenshot({ path: path.join(SHOTS, '57-pacchetto-importato.png') });

  console.log('3. Apri la sbobina importata: tutto è presente');
  await page.locator('#toasts .toast-action').click();
  await page.waitForSelector('#sessionTitle');
  await page.waitForFunction(() => state.sessionView && state.sessionView.session.source && state.sessionView.session.source.kind === 'shared');
  const info = await page.evaluate(() => ({
    id: state.sessionView.session.id, title: state.sessionView.session.title,
    source: state.sessionView.session.source.kind, shared: state.sessionView.session.shared_from?.title,
    q: state.sessionView.session.study_questions?.length || 0, u: state.sessionView.session.unclear_points?.length || 0,
    selfex: state.sessionView.session.self_explanation?.text || '',
  }));
  console.log('   sessione importata:', JSON.stringify(info));
  assert(info.id !== SID && info.title === 'Fotosintesi condivisa' && info.source === 'shared', 'nuova sessione, sorgente condiviso');
  assert(info.q === 1 && info.u === 1 && info.selfex.includes('fotosintesi'), 'domande, punto «?» e auto-spiegazione importati');
  assert((await page.locator('.session-kind').innerText()).toLowerCase().includes('sbobina condivisa'), 'etichetta Sbobina condivisa visibile');
  await page.waitForFunction(() => state.sessionView?.audio?.readyState >= 1);
  assert((await page.evaluate(() => state.sessionView.audio.duration)) > 0, 'audio importato e caricabile');
  const notes = await (await fetch(BASE + '/api/sessions/' + info.id + '/notes')).json();
  assert(notes.html.includes('Nota condivisa'), 'le note del documento sono state importate');
  await page.screenshot({ path: path.join(SHOTS, '58-sbobina-condivisa.png') });
  assert(errors.length === 0, 'nessun errore console/page nel flusso condiviso');
  console.log('UI SHARE PACK FLOW: OK');
  await page.close();
  await browser.close();
  process.exit(0);
})().catch((e) => { console.error('FATAL', e.stack || e); process.exit(1); });
