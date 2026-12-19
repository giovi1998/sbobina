/* Test UI v1.9: confronto automatico generico su una sbobina con PDF allegato. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'data-test', 'ui-cmpauto');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const pw = require('C:/Users/Giovanni/Desktop/Deepseek-harness/node_modules/.pnpm/playwright@1.61.1/node_modules/playwright');
const BASE = 'http://127.0.0.1:8765';
function assert(c, m) { if (!c) throw new Error('ASSERT FAILED: ' + m); console.log('  ok:', m); }

async function seed() {
  fs.mkdirSync(DATA, { recursive: true });
  fs.rmSync(path.join(DATA, 'sessions'), { recursive: true, force: true });
  const sid = crypto.randomUUID();
  const dir = path.join(DATA, 'sessions', sid);
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'testdata', 'formats', 'short2s.wav'), path.join(dir, 'audio.wav'));
  const session = {
    id: sid, title: 'Lezione con PDF per confronto automatico', created_at: '2026-12-19T10:30:00+01:00',
    duration: 17, language: 'it', language_probability: 0.99, model: 'base', word_count: 30,
    source: { kind: 'file', name: 'lezione_prova.wav', ext: 'wav' }, tags: [],
    segments: [
      { start: 0, end: 3, text: 'La fotosintesi clorofilliana trasforma la luce solare in energia chimica.', words: [] },
      { start: 3, end: 6, text: 'La fase luminosa dipende dalla luce e produce ATP e NADPH.', words: [] },
      { start: 6, end: 9, text: 'Oggi parliamo anche del colore delle foglie in autunno, che non è nelle slide.', words: [] },
    ],
  };
  fs.writeFileSync(path.join(dir, 'session.json'), JSON.stringify(session), 'utf8');
  return sid;
}

(async () => {
  const sid = await seed();
  const pdf = fs.readFileSync(path.join(ROOT, 'testdata', 'slide_di_prova.pdf'));
  const fd = new FormData();
  fd.append('file', new Blob([pdf], { type: 'application/pdf' }), 'slide_di_prova.pdf');
  const rr = await fetch(BASE + '/api/sessions/' + sid + '/pdf', { method: 'POST', body: fd });
  assert(rr.status === 200, 'PDF di prova allegato alla sessione via API');
  const browser = await pw.chromium.connectOverCDP('http://127.0.0.1:9222');
  const ctx = browser.contexts()[0];
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1440, height: 940 });
  const errors = [];
  page.on('pageerror', (e) => { errors.push('pageerror: ' + e.message); console.log('PAGEERROR', e.message); });
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.log('CONSOLE ERROR', m.text().slice(0, 300)); } });

  console.log('1. Scheda Confronto visibile con il solo PDF allegato');
  await page.goto(BASE + '/#/session/' + sid, { waitUntil: 'networkidle' });
  await page.waitForSelector('#sessionTitle');
  assert((await page.locator('.session-tabs .stab', { hasText: 'Confronto' }).count()) === 1, 'tab Confronto visibile con PDF allegato');
  await page.locator('.session-tabs .stab', { hasText: 'Confronto' }).click();
  await page.waitForSelector('#btnCmpGenerate');
  assert((await page.locator('.doc-lead').innerText()).includes('bozza di confronto automatico'), 'spiegazione del confronto automatico');

  console.log('2. Genera confronto automatico dalla scheda');
  await page.click('#btnCmpGenerate');
  await page.waitForSelector('.cmp-stats', { timeout: 20000 });
  const text = await page.locator('.comparison-view').innerText();
  console.log('   paragrafi vista:', text.split('\n').filter(Boolean).slice(0, 8).join(' | ').slice(0, 500));
  assert(text.includes('Confronto automatico locale'), 'banner di confronto automatico');
  assert(text.includes('bozza euristica') || text.includes('bozza automatica'), 'avviso di bozza euristica');
  assert((await page.locator('.cmp-card').count()) >= 2, 'almeno due schede dal confronto');
  assert((await page.locator('#btnCmpAnnotated').count()) === 0, 'nessun pulsante di dispensa annotata inesistente');
  assert((await page.locator('#btnCmpShare').count()) === 0, 'nessun pulsante di condivisione PDF annotato inesistente');
  assert((await page.locator('#btnCmpReport').count()) === 1, 'pulsante report del confronto presente');
  const src = await page.locator('#cmpPdf').getAttribute('src');
  assert(src.includes('dispensa_originale?inline=1'), 'anteprima usa la dispensa originale (' + src + ')');
  assert((await page.locator('#btnCmpGenerate').count()) === 0, 'il pulsante genera sparisce dopo la generazione');
  await page.evaluate(() => { document.querySelector('#main').scrollTop = 0; });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOTS, '34-confronto-automatico.png') });

  console.log('3. Persistenza dopo reload e file scaricabili');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.cmp-stats');
  assert((await page.locator('.cmp-card').count()) >= 2, 'confronto persiste dopo reload');
  const cmpres = await fetch(BASE + '/api/sessions/' + sid + '/comparison');
  assert(cmpres.status === 200 && (await cmpres.json()).comparison.meta.automatico === true, 'comparison API automatico');
  const rep = await fetch(BASE + '/api/sessions/' + sid + '/comparison/file/report_html');
  assert(rep.status === 200 && (await rep.text()).includes('Confronto automatico'), 'report HTML scaricabile');
  assert(errors.length === 0, 'nessun errore console/page');
  console.log('UI COMPARISON AUTO FLOW: OK');
  await page.close();
  await browser.close();
  process.exit(0);
})().catch((e) => { console.error('FATAL', e.stack || e); process.exit(1); });
