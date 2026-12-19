/* Test UI v1.3: selettore «Migliora l'audio», persistenza, badge sessione, modalità Spento. */
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const pw = require('C:/Users/Giovanni/Desktop/Deepseek-harness/node_modules/.pnpm/playwright@1.61.1/node_modules/playwright');
const BASE = 'http://127.0.0.1:8765';
function assert(cond, message) { if (!cond) throw new Error('ASSERT FAILED: ' + message); console.log('  ok:', message); }
async function apiGet(p) { const r = await fetch(BASE + p); if (!r.ok) throw new Error('GET ' + p + ' ' + r.status); return r.json(); }
async function patchSettings(payload) {
  const r = await fetch(BASE + '/api/settings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  if (!r.ok) throw new Error('PATCH settings: ' + (await r.text()).slice(0, 200));
  return r.json();
}

(async () => {
  const browser = await pw.chromium.connectOverCDP('http://127.0.0.1:9222');
  const ctx = browser.contexts()[0];
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1440, height: 920 });
  const errors = [];
  page.on('pageerror', (e) => { errors.push('pageerror: ' + e.message); console.log('PAGEERROR', e.message); });
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.log('CONSOLE ERROR', m.text().slice(0, 300)); } });

  console.log('1. Impostazioni: selettore audio, default Bilanciato, persistenza');
  await page.goto(BASE + '/#/settings', { waitUntil: 'networkidle' });
  await page.waitForSelector('#setAudioEnhance');
  assert((await page.inputValue('#setAudioEnhance')) === 'balanced', 'default «Migliora l\'audio dei file» = Bilanciato');
  const opts = await page.locator('#setAudioEnhance option').evaluateAll((els) => els.map((e) => e.value));
  assert(JSON.stringify(opts) === JSON.stringify(['off', 'light', 'balanced', 'strong']), 'opzioni Spento/Leggero/Bilanciato/Forte');
  const langOpts = await page.locator('#setLanguage option').evaluateAll((els) => els.map((e) => e.value));
  assert(JSON.stringify(langOpts) === JSON.stringify(['it']), 'lingua disponibile: solo Italiano');
  const picks = await page.locator('#modelPick [data-file-model-pick]').evaluateAll((els) => els.map((e) => [e.dataset.fileModelPick, e.innerText.replace(/\s+/g, ' ').trim()]));
  console.log('   scelte modello:', JSON.stringify(picks));
  assert(picks.some(([id, t]) => id === 'base' && t.toLowerCase().includes('veloce')) && picks.some(([id, t]) => id === 'medium' && t.toLowerCase().includes('qualità')), 'scelta rapida Veloce (Base) / Qualità (Medium)');
  let st;
  await page.locator('#modelPick [data-file-model-pick="base"]').click();
  await page.waitForFunction(() => state.settings.file_model === 'base');
  st = (await apiGet('/api/settings')).settings;
  assert(st.file_model === 'base', 'click su Veloce imposta file_model=base');
  await page.selectOption('#setAudioEnhance', 'balanced');
  await page.waitForFunction(() => state.settings.audio_enhance === 'balanced');
  st = (await apiGet('/api/settings')).settings;
  assert(st.audio_enhance === 'balanced', 'PATCH del selettore salva audio_enhance=balanced');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#setAudioEnhance');
  assert((await page.inputValue('#setAudioEnhance')) === 'balanced', 'impostazione persiste dopo reload');
  assert(await page.locator('#modelPick [data-file-model-pick="base"]').evaluate((el) => el.classList.contains('is-active')), 'card Veloce attiva dopo reload');
  await page.locator('#setAudioEnhance').scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS, '19-audio-settings.png') });

  console.log('2. Upload con Bilanciato → badge «Audio migliorato» e info sessione');
  await patchSettings({ file_model: 'base' });
  await page.goto(BASE + '/#/new', { waitUntil: 'networkidle' });
  await page.waitForSelector('#fileInput', { state: 'attached' });
  await page.setInputFiles('#fileInput', path.join(ROOT, 'testdata', 'formats', 'short2s.wav'));
  await page.waitForSelector('#jobView', { timeout: 10000 });
  await page.waitForFunction(() => location.hash.startsWith('#/session/'), null, { timeout: 120000 });
  await page.waitForSelector('#sessionTitle');
  const sid = await page.evaluate(() => state.sessionView.session.id);
  const ses = await apiGet('/api/sessions/' + sid);
  console.log('   audio_enhance:', { mode: ses.audio_enhance?.mode, denoise: ses.audio_enhance?.denoise, gain: ses.audio_enhance?.gain_db, snr: ses.audio_enhance?.snr_gain_db });
  assert(ses.audio_enhance && ses.audio_enhance.mode === 'balanced' && ses.audio_enhance.denoise === true, 'la sessione porta i dati del miglioramento Bilanciato');
  await page.waitForSelector('.meta-item.meta-audio', { timeout: 5000 });
  assert((await page.locator('.meta-item.meta-audio').innerText()).includes('Audio migliorato · Bilanciato'), 'badge «Audio migliorato · Bilanciato» nella sessione');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click('#btnDownloadAudio')]);
  const dest = path.join(ROOT, 'data-test', 'audio-migliorato.wav');
  await dl.saveAs(dest);
  const stat = fs.statSync(dest);
  console.log('   download audio:', dl.suggestedFilename(), stat.size, 'byte');
  assert(stat.size > 10000 && /migliorato/i.test(dl.suggestedFilename()), 'scarica il WAV dell\'audio migliorato');
  await page.evaluate(() => { document.querySelector('#main').scrollTop = 0; });
  await page.screenshot({ path: path.join(SHOTS, '20-sessione-audio.png') });

  console.log('3. Spento → nessuna modifica, nessun badge');
  await patchSettings({ audio_enhance: 'off' });
  await page.goto(BASE + '/#/new', { waitUntil: 'networkidle' });
  await page.waitForSelector('#fileInput', { state: 'attached' });
  await page.setInputFiles('#fileInput', path.join(ROOT, 'testdata', 'formats', 'short2s.wav'));
  await page.waitForFunction(() => location.hash.startsWith('#/session/'), null, { timeout: 120000 });
  await page.waitForSelector('#sessionTitle');
  const sid2 = await page.evaluate(() => state.sessionView.session.id);
  const ses2 = await apiGet('/api/sessions/' + sid2);
  assert(ses2.audio_enhance == null, 'con Spento la sessione non registra miglioramento');
  assert((await page.locator('.meta-item.meta-audio').count()) === 0, 'nessun badge Audio migliorato con Spento');
  assert((await page.locator('#btnDownloadAudio').innerText()).includes('Scarica audio') && !(await page.locator('#btnDownloadAudio').innerText()).includes('migliorato'), 'senza miglioramento il pulsante scarica l\'audio semplice');
  assert(errors.length === 0, 'nessun errore console/page nel flusso audio');
  console.log('UI AUDIO ENHANCE FLOW: OK');
  await page.close();
  await browser.close();
  process.exit(0);
})().catch((e) => { console.error('FATAL', e.stack || e); process.exit(1); });
