/* Test UI v1.20: seleziona più file e li trascrive in sequenza. */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'data-test', 'ui-batch');
const INPUTS = path.join(ROOT, 'data-test', 'ui-batch-inputs');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const pw = require('C:/Users/Giovanni/Desktop/Deepseek-harness/node_modules/.pnpm/playwright@1.61.1/node_modules/playwright');
const BASE = 'http://127.0.0.1:8765';
const NAMES = ['batch uno.wav', 'batch due.wav', 'batch tre.wav'];
function assert(c, m) { if (!c) throw new Error('ASSERT FAILED: ' + m); console.log('  ok:', m); }
async function api(p, options) { const r = await fetch(BASE + p, options); if (!r.ok) throw new Error('API ' + p + ' ' + r.status + ': ' + (await r.text()).slice(0, 200)); return r.json(); }

(async () => {
  fs.mkdirSync(DATA, { recursive: true });
  for (const s of ((await api('/api/sessions')).sessions || [])) await api('/api/sessions/' + s.id, { method: 'DELETE' });
  fs.rmSync(INPUTS, { recursive: true, force: true });
  fs.mkdirSync(INPUTS, { recursive: true });
  const paths = NAMES.map((name, i) => {
    const p = path.join(INPUTS, name);
    fs.copyFileSync(path.join(ROOT, 'testdata', 'formats', 'short2s.wav'), p);
    return p;
  });
  await api('/api/settings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file_model: 'base', audio_enhance: 'balanced', language: 'it' }) });
  const browser = await pw.chromium.connectOverCDP('http://127.0.0.1:9222');
  const ctx = browser.contexts()[0];
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1440, height: 940 });
  const errors = [];
  page.on('pageerror', (e) => { errors.push('pageerror: ' + e.message); console.log('PAGEERROR', e.message); });
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.log('CONSOLE ERROR', m.text().slice(0, 300)); } });

  console.log('1. Home: scelta multipla e coda visibile');
  await page.goto(BASE + '/#/new', { waitUntil: 'networkidle' });
  await page.waitForSelector('#fileInput', { state: 'attached' });
  assert((await page.locator('#fileInput').getAttribute('multiple')) != null, 'input file con attributo multiple');
  assert((await page.locator('.dz-batch-hint').innerText()).toLowerCase().includes('più file'), 'la home avvisa che si possono scegliere più file');
  await page.evaluate(() => {
    window.__batchSeen = [];
    window.__batchTimer = setInterval(() => {
      const el = document.querySelector('#jobBatch');
      const t = el ? el.innerText.replace(/\s+/g, ' ').trim() : '';
      if (t && !window.__batchSeen.includes(t)) window.__batchSeen.push(t);
    }, 40);
  });
  await page.setInputFiles('#fileInput', paths);
  await page.waitForSelector('#jobBatch');
  console.log('   striscia coda:', await page.locator('#jobBatch').innerText());
  assert((await page.locator('#jobBatch').innerText()).includes('file 1 di 3'), 'parte dal file 1 di 3');
  assert((await page.locator('#jobBatch').innerText()).includes('2 in coda'), 'mostra i due file in attesa');
  await page.screenshot({ path: path.join(SHOTS, '60-batch-sequenza.png') });

  console.log('2. I file passano in sequenza fino alla Libreria');
  await page.waitForFunction(() => location.hash === '#/library' && state.sessions.length === 3 && state.batch === null, null, { timeout: 180000 });
  await page.waitForSelector('.lib-card');
  const seen = await page.evaluate(() => { clearInterval(window.__batchTimer); return window.__batchSeen; });
  console.log('   sequenza vista:', seen);
  for (const label of ['file 1 di 3', 'file 2 di 3', 'file 3 di 3']) assert(seen.some((x) => x.includes(label)), 'passaggio ' + label);
  assert((await page.locator('.lib-card').count()) === 3, 'tre card in Libreria');
  const text = (await page.locator('#libList').innerText()).toLowerCase();
  for (const stem of ['batch uno', 'batch due', 'batch tre']) assert(text.includes(stem), 'presente la sbobina «' + stem + '»');
  assert((await page.locator('#toasts').innerText()).includes('Sequenza conclusa') && (await page.locator('#toasts').innerText()).includes('3 sbobine pronte'), 'toast riepiloga le tre sbobine pronte');
  assert(await page.evaluate(() => state.uploadQueue.length === 0), 'coda vuota a fine sequenza');
  const sessions = (await api('/api/sessions')).sessions;
  console.log('   sessioni:', sessions.map((s) => s.title));
  assert(sessions.length === 3, 'API: tre sessioni');
  const one = await api('/api/sessions/' + sessions[0].id);
  assert(one.audio_enhance && one.audio_enhance.mode === 'balanced' && one.audio_enhance.denoise === true, 'ogni job ha usato audio Bilanciato con denoise');
  await page.screenshot({ path: path.join(SHOTS, '61-batch-completata.png') });
  assert(errors.length === 0, 'nessun errore console/page nella coda multipla');
  console.log('UI BATCH FLOW: OK');
  await page.close();
  await browser.close();
  process.exit(0);
})().catch((e) => { console.error('FATAL', e.stack || e); process.exit(1); });
