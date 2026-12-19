/* Test v1.1 della finestra reale del pacchetto: Documento (penna) + PDF + trascrizione. */
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const pw = require('C:/Users/Giovanni/Desktop/Deepseek-harness/node_modules/.pnpm/playwright@1.61.1/node_modules/playwright');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function assert(cond, message) { if (!cond) throw new Error('ASSERT FAILED: ' + message); console.log('  ok:', message); }

(async () => {
  console.log('0. Attendo la finestra applicazione (CDP 9333)…');
  let list = null;
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch('http://127.0.0.1:9333/json/list');
      list = await r.json();
      if (list.some((t) => t.type === 'page' && t.url.startsWith('http://127.0.0.1:'))) break;
    } catch (e) { /* non ancora */ }
    await sleep(500);
  }
  assert(list && list.some((t) => t.type === 'page' && t.url.startsWith('http://127.0.0.1:')), 'pagina app visibile su CDP');
  const browser = await pw.chromium.connectOverCDP('http://127.0.0.1:9333');
  const ctx = browser.contexts()[0];
  const page = ctx.pages().find((p) => p.url().startsWith('http://127.0.0.1:')) || ctx.pages()[0];
  const base = new URL(page.url()).origin;
  console.log('   base URL:', base);
  const errors = [];
  page.on('pageerror', (e) => { errors.push(e.message); console.log('PAGEERROR', e.message); });
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.log('CONSOLE ERROR', m.text().slice(0, 300)); } });
  await page.waitForSelector('.home-hero', { timeout: 30000 });
  assert((await page.locator('#view').innerText()).includes('Controllo del PC'), 'home v1.1 con controllo del PC');

  console.log('1. Dalla finestra: PDF facoltativo + audio MP4');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#btnPendingPdf')]);
  await fc.setFiles(path.join(ROOT, 'testdata', 'slide_di_prova.pdf'));
  await page.waitForFunction(() => (document.querySelector('#pendingPdfChip')?.innerText || '').includes('slide_di_prova.pdf'));
  await page.setInputFiles('#fileInput', path.join(ROOT, 'testdata', 'lezione_demo.mp3'));
  await page.waitForSelector('#jobView', { timeout: 15000 });
  await page.waitForFunction(() => location.hash.startsWith('#/session/'), null, { timeout: 240000 });
  await page.waitForSelector('#sessionTitle');
  await page.waitForTimeout(500);
  const s = await page.evaluate(() => state.sessionView.session);
  console.log('   sessione:', s.title, '| pdf:', s.pdf && s.pdf.pages, 'pagine');
  assert(s.pdf && s.pdf.pages === 3, 'PDF arrivato nella finestra reale');
  assert((await page.locator('.session-tabs .stab').count()) === 6, 'tab Trascrizione / Studio / Documento / PDF / Schema / Confronto');
  const sid = s.id;
  assert(s.audio_enhance && s.audio_enhance.mode === 'balanced' && s.audio_enhance.denoise === true, 'miglioramento audio Bilanciato con denoise registrato nella sessione');
  assert((await page.locator('.session-meta').innerText()).includes('Audio migliorato'), 'badge Audio migliorato nella finestra reale');

  console.log('1b. Punti chiave e Materia/tag nella finestra reale');
  await page.click('.stab:has-text("Studio")');
  await page.waitForSelector('#keypoints', { timeout: 8000 });
  const kp = (await (await fetch(base + '/api/sessions/' + sid + '/keypoints')).json()).keypoints;
  console.log('   keypoints:', kp.length, '|', kp.map((k) => k.reasons.join('+')).join(' | '));
  assert(kp.length >= 2 && (await page.locator('.kp-item').count()) === kp.length, 'Punti chiave presenti nella finestra reale');
  await page.locator('.kp-item').first().scrollIntoViewIfNeeded();
  await page.locator('.kp-item').first().click();
  await page.waitForTimeout(1000);
  const kpPlay = await page.evaluate(() => ({ paused: state.sessionView.audio.paused, t: state.sessionView.audio.currentTime, active: document.querySelectorAll('.seg.is-active').length }));
  assert(kpPlay.paused === false && kpPlay.t >= Math.max(0, kp[0].start - 0.2), 'click sul Punto chiave riascolta dalla frase giusta');
  await page.evaluate(() => state.sessionView.audio.pause());
  await page.click('#btnEditOrg');
  await page.waitForSelector('.modal-org');
  await page.fill('#orgSubject', 'Biologia');
  await page.fill('#orgTags', 'Fotosintesi, Esame');
  await page.click('#orgSave');
  await page.waitForFunction(() => !document.querySelector('.modal-org'));
  await page.waitForFunction(() => (document.querySelector('#sessionOrg')?.innerText || '').includes('Biologia'));
  const changed = await (await fetch(base + '/api/sessions/' + sid)).json();
  assert(changed.subject === 'Biologia' && changed.tags.includes('Esame'), 'materia e tag salvati dalla finestra reale');

  console.log('2. Documento nella finestra reale');
  await page.click('.stab:has-text("Documento")');
  await page.waitForSelector('#noteContent');
  await page.waitForFunction(() => (document.querySelector('#noteContent')?.innerText || '').includes('Buongiorno'));
  assert((await page.locator('#noteContent').getAttribute('contenteditable')) === 'true', 'documento editabile');
  await page.evaluate(() => { const c = document.querySelector('#noteContent'); c.focus(); const r = document.createRange(); r.selectNodeContents(c); r.collapse(false); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); });
  await page.keyboard.type(' Modifica dalla finestra.');
  await page.waitForTimeout(900);
  await page.click('#btnDocPen');
  const cb = await page.locator('#noteCanvas').boundingBox();
  await page.mouse.move(cb.x + cb.width * 0.3, cb.y + cb.height * 0.2);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(cb.x + cb.width * (0.3 + i * 0.03), cb.y + cb.height * (0.2 + Math.sin(i / 2) * 0.04));
  await page.mouse.up();
  await page.waitForTimeout(900);
  let notes = await (await fetch(base + '/api/sessions/' + sid + '/notes')).json();
  console.log('   note: html', notes.html.length, '| strokes', notes.strokes.length);
  assert(notes.html.includes('Modifica dalla finestra') && notes.strokes.length === 1, 'testo e tratto penna salvati');
  await page.evaluate(() => { document.querySelector('#main').scrollTop = 0; });
  await page.screenshot({ path: path.join(SHOTS, '14-exe-documento.png') });

  console.log('3. PDF nella finestra reale');
  await page.click('.stab:has-text("PDF")');
  await page.waitForSelector('#pdfImage');
  await page.waitForFunction(() => { const i = document.querySelector('#pdfImage'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 15000 });
  assert((await page.locator('#pdfPageNow').innerText()) === '1' && (await page.locator('#pdfPageTotal').innerText()) === '3', 'PDF 1/3 renderizzato');
  const pb = await page.locator('#pdfCanvas').boundingBox();
  await page.mouse.move(pb.x + pb.width * 0.25, pb.y + pb.height * 0.3);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(pb.x + pb.width * (0.25 + i * 0.04), pb.y + pb.height * (0.3 + Math.sin(i / 2) * 0.025));
  await page.mouse.up();
  await page.waitForTimeout(700);
  await page.click('[data-pdf-tool="text"]');
  await page.mouse.click(pb.x + pb.width * 0.15, pb.y + pb.height * 0.16);
  await page.waitForSelector('.pdf-text-note .ptn-text');
  await page.keyboard.type('Appunto PDF dalla finestra');
  await page.waitForTimeout(1000);
  const pn = await (await fetch(base + '/api/sessions/' + sid + '/pdf_notes')).json();
  const p1 = pn.pages['1'] || { strokes: [], texts: [] };
  console.log('   pdf_notes: strokes', p1.strokes.length, '| testi', p1.texts.map((t) => t.text));
  assert(p1.strokes.length === 1 && p1.texts.length === 1 && p1.texts[0].text.includes('Appunto PDF dalla finestra'), 'penna e nota di testo salvate sul PDF');
  await page.evaluate(() => { document.querySelector('#main').scrollTop = 0; });
  await page.screenshot({ path: path.join(SHOTS, '15-exe-pdf.png') });

  console.log('4. Trascrizione e riascolto ancora funzionanti');
  await page.click('.stab:has-text("Trascrizione")');
  await page.waitForSelector('#transcript .seg');
  await page.waitForTimeout(300);
  await page.locator('#transcript .w').nth(3).click();
  await page.waitForTimeout(1100);
  const pl = await page.evaluate(() => ({ paused: state.sessionView.audio.paused, t: state.sessionView.audio.currentTime, aw: document.querySelectorAll('.w.is-active').length, as: document.querySelectorAll('.seg.is-active').length }));
  console.log('   play:', JSON.stringify(pl));
  assert(pl.paused === false && pl.aw === 1 && pl.as === 1, 'riproduzione sincronizzata ok dopo il refactoring');
  await page.evaluate(() => state.sessionView.audio.pause());
  assert(errors.length === 0, 'nessun errore console nella finestra reale');

  console.log('5. Chiusura finestra → uscita exe');
  await page.close();
  let down = false; const t0 = Date.now();
  while (Date.now() - t0 < 15000) {
    try { await fetch(base + '/api/health', { signal: AbortSignal.timeout(800) }); await sleep(350); } catch (e) { down = true; break; }
  }
  console.log('   server chiuso:', down, 'dopo', Math.round((Date.now() - t0) / 100) / 10, 's');
  assert(down, 'il server si chiude con la finestra');
  console.log('EXE WINDOW WORKSPACE FLOW: OK');
  process.exit(0);
})().catch((e) => { console.error('FATAL', e.stack || e); process.exit(1); });
