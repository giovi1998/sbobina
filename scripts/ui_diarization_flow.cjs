/* Test UI v1.8: Riconosci chi parla → chip interlocutore + filtro + persistenza. */
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const pw = require('C:/Users/Giovanni/Desktop/Deepseek-harness/node_modules/.pnpm/playwright@1.61.1/node_modules/playwright');
const BASE = 'http://127.0.0.1:8765';
function assert(cond, message) { if (!cond) throw new Error('ASSERT FAILED: ' + message); console.log('  ok:', message); }
async function apiGet(p) { const r = await fetch(BASE + p); if (!r.ok) throw new Error('GET ' + p + ' ' + r.status); return r.json(); }

(async () => {
  const browser = await pw.chromium.connectOverCDP('http://127.0.0.1:9222');
  const ctx = browser.contexts()[0];
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1440, height: 920 });
  const errors = [];
  page.on('pageerror', (e) => { errors.push('pageerror: ' + e.message); console.log('PAGEERROR', e.message); });
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.log('CONSOLE ERROR', m.text().slice(0, 300)); } });
  await fetch(BASE + '/api/settings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file_model: 'base', audio_enhance: 'off' }) });

  console.log('0. Upload estratto con domande/risposte (200 s)');
  await page.goto(BASE + '/#/new', { waitUntil: 'networkidle' });
  await page.waitForSelector('.home-hero');
  await page.setInputFiles('#fileInput', path.join(ROOT, 'testdata', 'diarization_demo.wav'));
  await page.waitForSelector('#jobView', { timeout: 10000 });
  await page.waitForFunction(() => location.hash.startsWith('#/session/'), null, { timeout: 240000 });
  await page.waitForSelector('#sessionTitle');
  const sid = await page.evaluate(() => state.sessionView.session.id);
  const nseg = await page.evaluate(() => state.sessionView.session.segments.length);
  assert((await page.locator('.speaker-chip').count()) === 0, 'prima della diarizzazione nessun chip interlocutore');
  assert((await page.locator('#btnDiarize').count()) === 1 && !(await page.locator('#btnDiarize').isDisabled()), 'pulsante «Riconosci chi parla» presente e attivo');
  console.log('   sessione', sid, '| frasi', nseg);

  console.log('1. Avvio diarizzazione dalla UI e attesa');
  await page.click('#btnDiarize');
  await page.waitForFunction(() => document.querySelector('#btnDiarize') && document.querySelector('#btnDiarize').disabled, null, { timeout: 10000 });
  await page.waitForTimeout(2500);
  const mid = await page.locator('#btnDiarizeLabel').innerText().catch(() => '');
  console.log('   etichetta durante il lavoro:', mid);
  assert(/Riconosco chi parla/.test(mid), 'il pulsante mostra «Riconosco chi parla…» durante il lavoro');
  await page.waitForSelector('.speaker-chip', { timeout: 300000 });
  await page.waitForSelector('#speakerFilter', { timeout: 15000 });
  assert((await page.locator('#btnDiarize').count()) === 0, 'dopo il riconoscimento il pulsante sparisce');
  const ses = (await apiGet('/api/sessions/' + sid));
  console.log('   diarization:', JSON.stringify({ done: ses.diarization.done, speakers: ses.diarization.speaker_count, seconds: ses.diarization.seconds }));
  assert(ses.diarization && ses.diarization.done && ses.diarization.speaker_count >= 2, 'almeno due interlocutori riconosciuti');
  assert(ses.segments.every((x) => x.speaker !== null && x.speaker !== undefined), 'tutte le frasi hanno un interlocutore');
  assert((await page.locator('.speaker-chip').count()) === nseg, 'un chip per ogni frase');
  const chipLabels = await page.locator('.speaker-chip').allInnerTexts();
  console.log('   etichette:', Array.from(new Set(chipLabels)).join(' | '));
  assert(chipLabels.every((x) => x.startsWith('Interlocutore ')), 'etichette leggibili «Interlocutore N»');

  console.log('2. Filtro per interlocutore');
  const values = await page.locator('#speakerFilter option').evaluateAll((els) => els.map((e) => e.value));
  console.log('   valori filtro:', values.join(', '));
  assert(values.length >= 2 && values[0] === 'all', 'filtro con Tutti + interlocutori');
  const pick = values[1];
  const expected = await page.evaluate((v) => state.sessionView.session.segments.filter((s) => String(s.speaker) === v).length, pick);
  await page.selectOption('#speakerFilter', pick);
  const visible = await page.locator('#transcript .seg:not(.is-speaker-hidden)').count();
  assert(visible === expected && visible < nseg, `filtro ${pick}: ${visible} frasi visibili su ${nseg}`);
  await page.selectOption('#speakerFilter', 'all');
  assert((await page.locator('#transcript .seg:not(.is-speaker-hidden)').count()) === nseg, 'Tutti ripristina tutte le frasi');
  await page.locator('.speaker-chip').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS, '29-interlocutori.png') });

  console.log('3. Persistenza dopo reload');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.speaker-chip');
  assert((await page.locator('.speaker-chip').count()) === nseg, 'chip ancora presenti dopo reload');
  assert((await page.locator('#speakerFilter').count()) === 1, 'filtro ancora presente dopo reload');
  assert(errors.length === 0, 'nessun errore console/page');
  console.log('UI DIARIZATION FLOW: OK');
  await page.close();
  await browser.close();
  process.exit(0);
})().catch((e) => { console.error('FATAL', e.stack || e); process.exit(1); });
