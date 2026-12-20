/* Test UI v1.20: «Prepara tutto» dalla scheda Studio. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'data-test', 'ui-prepare');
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
  const texts = [
    'La fotosintesi clorofilliana avviene nei cloroplasti delle piante.',
    'La clorofilla assorbe la luce rossa e blu e produce energia chimica.',
    'La fotosintesi trasforma la luce solare in zuccheri e ossigeno.',
    'La fase luminosa produce ATP e la fase oscura fissa l’anidride carbonica.',
    'La fotosintesi e la clorofilla sono importanti per la vita delle piante.',
    'Ricorda che la fotosintesi produce glucosio e ossigeno: è un concetto importante per l’esame.',
  ];
  const segments = [];
  let t = 0;
  for (let r = 0; r < 4; r++) for (const text of texts) { segments.push({ start: t, end: t + 4, text, words: [] }); t += 5; }
  fs.writeFileSync(path.join(dir, 'session.json'), JSON.stringify({
    id: SID, title: 'La fotosintesi', created_at: '2026-12-19T20:00:00+01:00', duration: t,
    language: 'it', model: 'base', status: 'done', word_count: 60, tags: [],
    source: { kind: 'file', name: 'fotosintesi.wav', ext: 'wav' }, segments,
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

  console.log('1. Scheda Studio: pulsante Prepara tutto');
  await page.goto(BASE + '/#/session/' + SID + '/studio', { waitUntil: 'networkidle' });
  await page.waitForSelector('#btnPrepareAll');
  assert((await page.locator('#btnPrepareAll').innerText()).toLowerCase().includes('prepara tutto'), 'pulsante Prepara tutto nella scheda Studio');
  const aiNote = await page.locator('.study-ai-note').innerText();
  assert(aiNote.includes('senza un modello AI') && aiNote.includes('Contesto per AI'), 'nota Studio: Prepara tutto è locale, l’AI si usa da Esporta → Contesto per AI');
  const before = await page.evaluate(() => ({ tags: state.sessionView.session.tags || [], kp: document.querySelectorAll('.kp-item').length }));
  console.log('   prima:', JSON.stringify(before));
  assert(before.tags.length === 0, 'la sbobina di prova parte senza tag');

  console.log('2. Clic: tag, conteggi e ricarica');
  await page.click('#btnPrepareAll');
  await page.waitForFunction(() => (document.querySelector('#toasts')?.innerText || '').includes('Preparazione pronta'), null, { timeout: 30000 });
  await page.waitForFunction(() => (state.sessionView?.session?.tags || []).length > 0, null, { timeout: 15000 });
  const after = await page.evaluate(() => ({ tags: state.sessionView.session.tags || [], kp: document.querySelectorAll('.kp-item').length, exercises: document.querySelectorAll('.exercise').length }));
  console.log('   dopo:', JSON.stringify(after), '| toast:', (await page.locator('#toasts').innerText()).replace(/\n/g, ' | ').slice(0, 260));
  assert(after.tags.some((x) => /fotosintesi|clorofilla|cloroplast/i.test(x)), 'tag automatici pertinenti aggiunti alla sbobina');
  const toast = await page.locator('#toasts').innerText();
  assert(toast.includes('punti chiave') && toast.includes('domande') && toast.includes('esercizi'), 'il riepilogo mostra le sezioni preparate');
  assert((await page.locator('.study-tab.is-active').innerText()).toLowerCase().includes('ripasso'), 'dopo la preparazione resta nella scheda Studio');
  await page.screenshot({ path: path.join(SHOTS, '62-prepara-tutto.png') });
  assert(errors.length === 0, 'nessun errore console/page in Prepara tutto');
  console.log('UI PREPARE ALL FLOW: OK');
  await page.close();
  await browser.close();
  process.exit(0);
})().catch((e) => { console.error('FATAL', e.stack || e); process.exit(1); });
