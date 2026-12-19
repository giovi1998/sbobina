/* Test UI v1.2: Punti chiave, materia/tag, filtri e raggruppamento libreria, export contesto AI. */
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const pw = require('C:/Users/Giovanni/Desktop/Deepseek-harness/node_modules/.pnpm/playwright@1.61.1/node_modules/playwright');
const BASE = 'http://127.0.0.1:8765';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function assert(cond, message) { if (!cond) throw new Error('ASSERT FAILED: ' + message); console.log('  ok:', message); }
async function apiGet(p) { const r = await fetch(BASE + p); if (!r.ok) throw new Error('GET ' + p + ' ' + r.status); return r.json(); }

async function uploadSecondSession() {
  const fd = new FormData();
  fd.append('file', new Blob([fs.readFileSync(path.join(ROOT, 'testdata', 'formats', 'short2s.wav'))], { type: 'audio/wav' }), 'breve_storia.wav');
  const r = await fetch(BASE + '/api/files/transcribe', { method: 'POST', body: fd });
  const j = await r.json();
  if (!r.ok) throw new Error('upload2: ' + JSON.stringify(j));
  const t0 = Date.now();
  while (Date.now() - t0 < 120000) {
    const s = await (await fetch(BASE + '/api/jobs/' + j.job_id)).json();
    if (s.status === 'done') {
      const p = await fetch(BASE + '/api/sessions/' + j.session_id, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subject: 'Storia', tags: ['Medioevo', 'capitolo 3'] }) });
      if (!p.ok) throw new Error('patch2: ' + (await p.text()).slice(0, 200));
      console.log('   seconda sessione:', j.session_id, '| job status done');
      return j.session_id;
    }
    if (s.status === 'error' || s.status === 'cancelled') throw new Error('upload2 job: ' + JSON.stringify(s).slice(0, 300));
    await sleep(300);
  }
  throw new Error('upload2 timeout');
}

(async () => {
  const browser = await pw.chromium.connectOverCDP('http://127.0.0.1:9222');
  const ctx = browser.contexts()[0];
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1440, height: 920 });
  const errors = [];
  page.on('pageerror', (e) => { errors.push('pageerror: ' + e.message); console.log('PAGEERROR', e.message); });
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.log('CONSOLE ERROR', m.text().slice(0, 300)); } });

  console.log('1. Upload lezione demo → Punti chiave');
  await page.goto(BASE + '/#/new', { waitUntil: 'networkidle' });
  await page.waitForSelector('.home-hero');
  await page.setInputFiles('#fileInput', path.join(ROOT, 'testdata', 'lezione_demo.mp3'));
  await page.waitForSelector('#jobView', { timeout: 15000 });
  await page.waitForFunction(() => location.hash.startsWith('#/session/'), null, { timeout: 240000 });
  await page.waitForSelector('#sessionTitle');
  const sid = await page.evaluate(() => state.sessionView.session.id);
  const kp = (await apiGet('/api/sessions/' + sid + '/keypoints')).keypoints;
  console.log('   keypoints API:', kp.map((k) => `#${k.index} [${k.reasons.join(',')}] ${k.text.slice(0, 70)}`).join(' || '));
  assert(kp.length >= 2, 'almeno due Punti chiave rilevati nella lezione demo');
  assert(kp.every((k) => k.text.trim().endsWith('.') || k.text.trim().endsWith('!') || k.text.trim().endsWith('?')), 'i Punti chiave sono frasi complete (non pezzi di segmento)');
  assert(kp.every((k) => Array.isArray(k.segments) && k.segments.length >= 1), 'ogni Punto chiave indica i segmenti che copre');
  const markedExpected = new Set(kp.flatMap((k) => k.segments || [k.index])).size;
  assert((await page.locator('.seg.is-keypoint').count()) === markedExpected, 'frasi importanti marcate anche nella trascrizione');
  await page.click('.stab:has-text("Studio")');
  await page.waitForSelector('#keypoints', { timeout: 8000 });
  assert((await page.locator('.kp-item').count()) === kp.length, 'pannello Punti chiave con lo stesso numero di elementi');
  const kpText = await page.locator('#keypoints').innerText();
  assert(kpText.includes('Punti chiave') && /ricorda|esame|importante/i.test(kpText), 'il pannello mostra titolo e parole spia');
  await page.evaluate(() => document.getElementById('keypoints').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS, '16-punti-chiave.png') });

  console.log('2. Click su un Punto chiave → riascolto');
  await page.locator('.kp-item').first().click();
  await page.waitForTimeout(1200);
  const pl = await page.evaluate(() => ({ paused: state.sessionView.audio.paused, t: state.sessionView.audio.currentTime, active: state.sessionView.activeSeg }));
  console.log('   play:', JSON.stringify(pl), '| start attesa:', kp[0].start);
  assert(pl.paused === false && pl.t >= Math.max(0, kp[0].start - 0.2), 'click sul Punto chiave fa partire l\'audio dal punto giusto');
  await page.evaluate(() => state.sessionView.audio.pause());

  console.log('3. Modale Materia e tag → salvataggio e persistenza');
  await page.click('#btnEditOrg');
  await page.waitForSelector('.modal-org');
  await page.fill('#orgSubject', 'Biologia');
  await page.fill('#orgTags', 'Fotosintesi, Esame, capitolo 3');
  await page.screenshot({ path: path.join(SHOTS, '17-organizza.png') });
  await page.click('#orgSave');
  await page.waitForFunction(() => !document.querySelector('.modal-org'));
  await page.waitForFunction(() => (document.querySelector('#sessionOrg')?.innerText || '').includes('Biologia'));
  const orgText = await page.locator('#sessionOrg').innerText();
  assert(orgText.includes('Biologia') && orgText.includes('#Fotosintesi') && orgText.includes('#Esame') && orgText.includes('#capitolo 3'), 'materia e tag visibili nella sessione');
  let sess = await apiGet('/api/sessions/' + sid);
  console.log('   server:', sess.subject, JSON.stringify(sess.tags));
  assert(sess.subject === 'Biologia' && JSON.stringify(sess.tags) === JSON.stringify(['Fotosintesi', 'Esame', 'capitolo 3']), 'materia e tag salvati sul server');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#keypoints');
  assert((await page.locator('#sessionOrg').innerText()).includes('Biologia'), 'materia/tag persistono dopo reload');
  assert((await page.locator('.kp-item').count()) === kp.length, 'Punti chiave persistono dopo reload');

  console.log('4. Export «Contesto per AI» dal menu Esporta');
  await page.click('#btnExport');
  await page.waitForSelector('#exportMenu:not([hidden])');
  const menuCount = await page.locator('#exportMenu [data-export]').count();
  console.log('   voci menu export:', menuCount, '|', (await page.locator('#exportMenu [data-export]').evaluateAll((els) => els.map((e) => e.dataset.export))).join(','));
  assert(menuCount === 9, 'il menu Esporta ha Schema di studio, Contesto per AI, Sbobina completa (HTML) e Schema a frecce (SVG)');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.locator('[data-export="context"]').click()]);
  const ctxPath = path.join(ROOT, 'data-test', 'ui5-contesto-ai.md');
  await dl.saveAs(ctxPath);
  const md = fs.readFileSync(ctxPath, 'utf-8');
  console.log('   contesto scaricato:', dl.suggestedFilename(), md.length, 'caratteri');
  assert(md.includes('# Contesto Sbobina') && md.includes('## Punti chiave') && md.includes('Biologia') && md.includes('## Istruzioni per l\'AI'), 'il file contesto AI contiene materia, punti chiave e istruzioni');
  assert(md.includes('## Documento dell\'utente') && md.includes('## Trascrizione (con tempi)'), 'il contesto include documento e trascrizione');

  console.log('5. Seconda sbobina e filtri/raggruppamento in Libreria');
  const sid2 = await uploadSecondSession();
  await page.goto(BASE + '/#/library', { waitUntil: 'networkidle' });
  await page.waitForSelector('.lib-card');
  assert((await page.locator('.lib-card').count()) === 2, 'libreria con due sbobine');
  const opts = await page.locator('#libSubject option').evaluateAll((els) => els.map((e) => e.value));
  console.log('   opzioni materia:', JSON.stringify(opts));
  assert(opts.includes('Biologia') && opts.includes('Storia'), 'filtro Materia popolato dalle materie esistenti');
  const tagopts = await page.locator('#libTag option').evaluateAll((els) => els.map((e) => e.value));
  assert(tagopts.includes('Fotosintesi') && tagopts.includes('Esame') && tagopts.includes('Medioevo'), 'filtro Tag popolato dai tag esistenti');
  const allCardText = (await page.locator('.lib-card').allInnerTexts()).join('\n');
  assert(allCardText.includes('Biologia') && allCardText.includes('Storia') && allCardText.includes('#Fotosintesi'), 'le card mostrano materia e tag');

  await page.selectOption('#libSubject', 'Biologia');
  await page.waitForTimeout(200);
  assert((await page.locator('.lib-card').count()) === 1, 'filtro per materia Biologia → 1 card');
  assert((await page.locator('.lib-card').innerText()).includes('Biologia'), 'la card filtrata è quella giusta');
  await page.selectOption('#libSubject', '');
  await page.selectOption('#libTag', 'Esame');
  await page.waitForTimeout(200);
  assert((await page.locator('.lib-card').count()) === 1, 'filtro per tag Esame → 1 card');
  await page.selectOption('#libTag', '');
  await page.fill('#libSearch', 'medioevo');
  await page.waitForTimeout(300);
  assert((await page.locator('.lib-card').count()) === 1 && (await page.locator('.lib-card').innerText()).includes('Storia'), 'ricerca libera trova anche per tag');
  await page.fill('#libSearch', '');
  await page.waitForTimeout(250);

  await page.click('#libGroup');
  await page.waitForSelector('.lib-group');
  const groups = await page.locator('.lib-group-head h3').allInnerTexts();
  console.log('   gruppi:', JSON.stringify(groups));
  assert(groups.length === 2 && groups.includes('Biologia') && groups.includes('Storia'), 'raggruppamento per materia → due gruppi');
  assert((await page.locator('.lib-group .lib-card').count()) === 2, 'tutte le card presenti nei gruppi');
  assert((await page.locator('#libGroup').getAttribute('aria-pressed')) === 'true', 'pulsante raggruppa indicato come attivo');
  await page.evaluate(() => { document.querySelector('#main').scrollTop = 0; });
  await page.screenshot({ path: path.join(SHOTS, '18-libreria-tag.png') });
  // filtro + raggruppamento insieme
  await page.selectOption('#libSubject', 'Storia');
  await page.waitForTimeout(200);
  assert((await page.locator('.lib-group').count()) === 1 && (await page.locator('.lib-group-head h3').innerText()) === 'Storia', 'filtro e raggruppamento funzionano insieme');
  await page.click('#libGroup');

  console.log('ERRORI CONSOLE:', errors.length ? errors : 'nessuno');
  assert(errors.length === 0, 'nessun errore console/page nel flusso v1.2');
  await page.close();
  await browser.close();
  console.log('UI ORG INSIGHTS FLOW: OK');
  process.exit(0);
})().catch((e) => { console.error('FATAL', e.stack || e); process.exit(1); });
