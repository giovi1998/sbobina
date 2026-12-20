/* Test end-to-end v1.1: PDF con audio, documento modificabile (testo, immagini, penna), annotazioni PDF. */
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const pw = require('C:/Users/Giovanni/Desktop/Deepseek-harness/node_modules/.pnpm/playwright@1.61.1/node_modules/playwright');
const BASE = 'http://127.0.0.1:8765';

function assert(cond, message) {
  if (!cond) throw new Error('ASSERT FAILED: ' + message);
  console.log('  ok:', message);
}
async function apiGet(p) { const r = await fetch(BASE + p); if (!r.ok) throw new Error('GET ' + p + ' ' + r.status); return r.json(); }

(async () => {
  await fetch(BASE + '/api/settings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file_model: 'base' }) });
  const browser = await pw.chromium.connectOverCDP('http://127.0.0.1:9222');
  const ctx = browser.contexts()[0];
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1440, height: 920 });
  const errors = [];
  page.on('pageerror', (e) => { errors.push('pageerror: ' + e.message); console.log('PAGEERROR', e.message); });
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.log('CONSOLE ERROR', m.text().slice(0, 300)); } });

  console.log('1. Home v1.1: controllo PC + PDF facoltativo');
  await page.goto(BASE + '/#/new', { waitUntil: 'networkidle' });
  await page.waitForSelector('.home-hero');
  assert((await page.locator('.dz-hw').innerText()).includes('Controllo del PC'), 'riga di controllo del PC in home');
  assert((await page.locator('.dz-hw').innerText()).includes('thread'), 'thread CPU riportati in home');
  assert((await page.locator('#btnPendingPdf').count()) === 1, 'pulsante Allega PDF presente');
  const [fcPdf] = await Promise.all([page.waitForEvent('filechooser'), page.click('#btnPendingPdf')]);
  await fcPdf.setFiles(path.join(ROOT, 'testdata', 'slide_di_prova.pdf'));
  await page.waitForFunction(() => (document.querySelector('#pendingPdfChip')?.innerText || '').includes('slide_di_prova.pdf'));
  console.log('   PDF in attesa:', (await page.locator('#pendingPdfChip').innerText()).trim());
  await page.screenshot({ path: path.join(SHOTS, '01b-home-pdf.png') });

  console.log('2. Upload audio MP4 + PDF insieme');
  await page.setInputFiles('#fileInput', path.join(ROOT, 'testdata', 'formats', 'test_video.mp4'));
  await page.waitForSelector('#jobView', { timeout: 15000 });
  await page.waitForFunction(() => location.hash.startsWith('#/session/'), null, { timeout: 180000 });
  await page.waitForSelector('#sessionTitle');
  await page.waitForTimeout(500);
  const sid = await page.evaluate(() => state.sessionView.session.id);
  const sess = await page.evaluate(() => state.sessionView.session);
  console.log('   sessione', sid, '| titolo:', sess.title, '| pdf:', JSON.stringify(sess.pdf));
  assert(sess.pdf && sess.pdf.pages === 3, 'PDF allegato dall\'upload, 3 pagine');
  assert((await page.locator('.session-tabs .stab').count()) === 6, 'sei tab di sessione (Trascrizione, Studio, Documento, PDF, Schema, Confronto con PDF)');
  assert((await page.locator('.stab .stab-count').innerText()).trim() === '3', 'badge pagine PDF nella tab');
  await page.screenshot({ path: path.join(SHOTS, '03-session.png') });

  console.log('3. Documento: apertura, modifica testo, formattazione');
  await page.click('.stab:has-text("Documento")');
  await page.waitForSelector('#noteContent');
  await page.waitForFunction(() => (document.querySelector('#noteContent')?.innerText || '').includes('Buongiorno'));
  assert((await page.locator('#noteContent').getAttribute('contenteditable')) === 'true', 'documento editabile');
  assert(await page.evaluate(() => document.querySelector('#noteContent h1') !== null), 'titolo nel documento generato');
  assert(await page.evaluate(() => document.querySelector('#noteContent img') === null), 'nessuna immagine iniziale');
  // digita in fondo al documento
  await page.evaluate(() => {
    const c = document.querySelector('#noteContent'); c.focus();
    const r = document.createRange(); r.selectNodeContents(c); r.collapse(false);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  });
  await page.keyboard.type(' Appunto aggiunto a mano.');
  await page.waitForTimeout(300);
  assert((await page.locator('#noteContent').innerText()).includes('Appunto aggiunto a mano'), 'testo digitato nel documento');
  // seleziona "Buongiorno" e applicalo grassetto
  await page.evaluate(() => {
    const p = Array.from(document.querySelectorAll('#noteContent p')).find((x) => x.textContent.includes('Buongiorno'));
    const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) { const i = n.nodeValue.indexOf('Buongiorno'); if (i >= 0) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 'Buongiorno'.length); const s = getSelection(); s.removeAllRanges(); s.addRange(r); break; } }
  });
  await page.waitForTimeout(200);
  await page.click('#docToolbar [data-cmd="bold"]');
  await page.waitForTimeout(300);
  assert(await page.evaluate(() => /<(b|strong)[^>]*>\s*Buongiorno/i.test(document.querySelector('#noteContent').innerHTML)), 'grassetto applicato a Buongiorno');
  await page.selectOption('#docBlock', 'H2');
  await page.waitForTimeout(300);
  assert(await page.evaluate(() => Array.from(document.querySelectorAll('#noteContent h2')).some((h) => h.textContent.includes('Buongiorno'))), 'stile Titolo 2 applicato al paragrafo selezionato');
  await page.selectOption('#docBlock', 'P');
  await page.waitForTimeout(200);
  // il testo era ancora selezionato: sposta il cursore in fondo prima di inserire l'immagine (altrimenti la sostituirebbe)
  await page.evaluate(() => {
    const c = document.querySelector('#noteContent'); c.focus();
    const r = document.createRange(); r.selectNodeContents(c); r.collapse(false);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  });
  await page.waitForTimeout(200);

  console.log('4. Documento: immagine e salvataggio');
  const [fcImg] = await Promise.all([page.waitForEvent('filechooser'), page.click('#btnDocImage')]);
  await fcImg.setFiles(path.join(ROOT, 'testdata', 'immagine_prova.png'));
  await page.waitForFunction(() => !!document.querySelector('#noteContent img'), null, { timeout: 15000 });
  await page.waitForTimeout(1200);
  const imgInfo = await page.evaluate(() => { const i = document.querySelector('#noteContent img'); return { src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0, nw: i.naturalWidth }; });
  console.log('   immagine:', JSON.stringify(imgInfo));
  assert(imgInfo.src.includes('/assets/') && imgInfo.ok, 'immagine caricata e visibile nel documento');
  let notes = await apiGet('/api/sessions/' + sid + '/notes');
  assert(notes.html.includes('Appunto aggiunto a mano') && notes.html.includes('<img'), 'HTML salvato sul server dopo le modifiche');

  console.log('5. Documento: penna, undo, persistenza dopo reload');
  await page.click('#btnDocPen');
  await page.waitForSelector('#docPenBar:not([hidden])');
  assert((await page.locator('#noteContent').getAttribute('contenteditable')) === 'false', 'in modalità penna il testo non è editabile');
  const cb = await page.locator('#noteCanvas').boundingBox();
  await page.mouse.move(cb.x + cb.width * 0.25, cb.y + cb.height * 0.18);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(cb.x + cb.width * (0.25 + i * 0.03), cb.y + cb.height * (0.18 + Math.sin(i / 2) * 0.04));
  await page.mouse.up();
  await page.waitForTimeout(900);
  notes = await apiGet('/api/sessions/' + sid + '/notes');
  console.log('   strokes dopo penna:', notes.strokes.length, notes.strokes[0] ? notes.strokes[0].points.length : 0, 'punti');
  assert(notes.strokes.length === 1 && notes.strokes[0].points.length >= 2, 'tratto di penna salvato');
  assert(notes.strokes[0].color === '#1f1c16', 'colore inchiostro predefinito');
  await page.click('#docPenUndo');
  await page.waitForTimeout(800);
  notes = await apiGet('/api/sessions/' + sid + '/notes');
  assert(notes.strokes.length === 0, 'Annulla tratto funziona');
  // ridisegna per lasciare una firma nel documento e fare lo screenshot
  await page.mouse.move(cb.x + cb.width * 0.28, cb.y + cb.height * 0.18);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(cb.x + cb.width * (0.28 + i * 0.025), cb.y + cb.height * (0.18 + Math.sin(i / 2) * 0.035));
  await page.mouse.up();
  await page.waitForTimeout(900);
  await page.click('#btnDocPen');
  await page.waitForTimeout(200);
  assert((await page.locator('#noteContent').getAttribute('contenteditable')) === 'true', 'tornati alla modalità testo');
  await page.evaluate(() => { document.querySelector('#main').scrollTop = 0; });
  await page.screenshot({ path: path.join(SHOTS, '12-documento.png') });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#noteContent');
  await page.waitForFunction(() => document.querySelector('#noteContent')?.innerText.includes('Appunto aggiunto a mano'));
  notes = await apiGet('/api/sessions/' + sid + '/notes');
  assert(notes.strokes.length === 1, 'penna persistita dopo reload');
  assert(await page.evaluate(() => { const c = document.querySelector('#noteCanvas'); return c && c.width > 100; }), 'canvas penna ridimensionato dopo reload');
  assert(await page.evaluate(() => !!document.querySelector('#noteContent img')), 'immagine persistita dopo reload');
  assert(await page.evaluate(() => /<(b|strong)[^>]*>\s*Buongiorno/i.test(document.querySelector('#noteContent').innerHTML)), 'formattazione persistita dopo reload');

  console.log('5b. Cancellare un vecchio tratto con la gomma e una vecchia scritta');
  notes = await apiGet('/api/sessions/' + sid + '/notes');
  assert(notes.strokes.length === 1, 'dopo il reload c’è un vecchio tratto da cancellare');
  await page.click('#btnDocPen');
  await page.waitForSelector('#docPenBar:not([hidden])');
  await page.click('#docPenEraser');
  assert((await page.locator('#docPenEraser').getAttribute('aria-pressed')) === 'true', 'gomma del Documento attiva');
  const oldStroke = notes.strokes[0];
  const oldPoint = oldStroke.points[Math.floor(oldStroke.points.length / 2)];
  await page.locator('#noteCanvas').scrollIntoViewIfNeeded();
  const dbox = await page.locator('#noteCanvas').boundingBox();
  const ex = dbox.x + oldPoint[0] * (dbox.width / 900), ey = dbox.y + oldPoint[1] * (dbox.width / 900);
  await page.mouse.move(ex, ey);
  await page.mouse.down();
  await page.mouse.move(ex + 5, ey + 5, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(800);
  notes = await apiGet('/api/sessions/' + sid + '/notes');
  console.log('   strokes dopo gomma:', notes.strokes.length);
  assert(notes.strokes.length === 0, 'la gomma cancella il vecchio tratto dopo il reload');
  assert(notes.html.includes('Appunto aggiunto a mano'), 'la gomma non tocca il testo');
  await page.click('#btnDocPen');
  await page.waitForFunction(() => document.querySelector('#noteContent')?.getAttribute('contenteditable') === 'true');
  const selectedOldText = await page.evaluate(() => {
    const root = document.querySelector('#noteContent');
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const needle = 'Appunto aggiunto a mano.';
      const at = node.nodeValue.indexOf(needle);
      if (at >= 0) {
        const range = document.createRange();
        range.setStart(node, at);
        range.setEnd(node, at + needle.length);
        const sel = window.getSelection();
        sel.removeAllRanges(); sel.addRange(range);
        document.dispatchEvent(new Event('selectionchange'));
        return true;
      }
    }
    return false;
  });
  assert(selectedOldText, 'vecchia frase selezionata nel Documento');
  await page.click('#btnDocDeleteSelection');
  await page.waitForTimeout(900);
  notes = await apiGet('/api/sessions/' + sid + '/notes');
  assert(!notes.html.includes('Appunto aggiunto a mano'), 'Elimina selezione cancella la vecchia scritta');
  assert(notes.html.includes('Buongiorno'), 'il resto del documento resta');

  console.log('6. PDF: rendering pagina, penna, evidenziatore, nota di testo');
  await page.click('.stab:has-text("PDF")');
  await page.waitForSelector('#pdfImage');
  await page.waitForFunction(() => { const i = document.querySelector('#pdfImage'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 15000 });
  const p1 = await page.evaluate(() => ({ nw: document.querySelector('#pdfImage').naturalWidth, now: document.querySelector('#pdfPageNow').textContent, total: document.querySelector('#pdfPageTotal').textContent }));
  console.log('   pagina 1:', JSON.stringify(p1));
  assert(p1.now === '1' && p1.total === '3' && p1.nw > 100, 'pagina 1 del PDF renderizzata');
  const pbox = await page.locator('#pdfCanvas').boundingBox();
  // penna
  await page.mouse.move(pbox.x + pbox.width * 0.2, pbox.y + pbox.height * 0.32);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(pbox.x + pbox.width * (0.2 + i * 0.035), pbox.y + pbox.height * (0.32 + Math.sin(i / 2) * 0.02));
  await page.mouse.up();
  await page.waitForTimeout(800);
  let pnotes = await apiGet('/api/sessions/' + sid + '/pdf_notes');
  assert(pnotes.pages['1'] && pnotes.pages['1'].strokes.length === 1, 'tratto penna sul PDF salvato');
  // evidenziatore
  await page.click('[data-pdf-tool="highlighter"]');
  await page.mouse.move(pbox.x + pbox.width * 0.18, pbox.y + pbox.height * 0.5);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(pbox.x + pbox.width * (0.18 + i * 0.06), pbox.y + pbox.height * 0.5);
  await page.mouse.up();
  await page.waitForTimeout(800);
  pnotes = await apiGet('/api/sessions/' + sid + '/pdf_notes');
  console.log('   strokes PDF:', pnotes.pages['1'].strokes.map((s) => s.tool).join(', '));
  assert(pnotes.pages['1'].strokes.length === 2 && pnotes.pages['1'].strokes[1].tool === 'highlighter', 'evidenziatore salvato con tool corretto');
  // undo
  await page.click('#pdfUndo');
  await page.waitForTimeout(700);
  pnotes = await apiGet('/api/sessions/' + sid + '/pdf_notes');
  assert(pnotes.pages['1'].strokes.length === 1, 'undo tratto PDF');
  await page.click('[data-pdf-tool="pen"]');
  // nota di testo
  await page.click('[data-pdf-tool="text"]');
  await page.mouse.click(pbox.x + pbox.width * 0.14, pbox.y + pbox.height * 0.46);
  await page.waitForSelector('.pdf-text-note .ptn-text');
  await page.keyboard.type('Ricordare la fase luminosa');
  await page.waitForTimeout(1000);
  pnotes = await apiGet('/api/sessions/' + sid + '/pdf_notes');
  const texts = (pnotes.pages['1'] || {}).texts || [];
  console.log('   nota di testo:', JSON.stringify(texts.map((t) => t.text)));
  assert(texts.length === 1 && texts[0].text.includes('Ricordare la fase luminosa'), 'nota di testo salvata sul PDF');
  // navigazione pagina 2 e ritorno
  await page.click('#pdfNext');
  await page.waitForFunction(() => document.querySelector('#pdfPageNow').textContent === '2');
  await page.waitForFunction(() => { const i = document.querySelector('#pdfImage'); return i && i.complete && i.naturalWidth > 0 && i.src.includes('/pages/2.png'); });
  await page.waitForTimeout(400);
  const p2st = await page.evaluate(() => ({ now: document.querySelector('#pdfPageNow').textContent, texts: document.querySelectorAll('.pdf-text-note').length }));
  console.log('   pagina 2:', JSON.stringify(p2st));
  assert(p2st.now === '2' && p2st.texts === 0, 'navigazione a pagina 2');
  await page.click('#pdfPrev');
  await page.waitForFunction(() => document.querySelector('#pdfPageNow').textContent === '1');
  await page.waitForFunction(() => { const i = document.querySelector('#pdfImage'); return i && i.complete && i.naturalWidth > 0 && i.src.includes('/pages/1.png'); });
  await page.waitForSelector('.pdf-text-note .ptn-text');
  await page.waitForTimeout(400);
  assert((await page.locator('.pdf-text-note .ptn-text').innerText()).includes('Ricordare la fase luminosa'), 'nota di testo ancora presente tornando a pagina 1');
  await page.evaluate(() => { document.querySelector('#main').scrollTop = 0; });
  await page.screenshot({ path: path.join(SHOTS, '13-pdf-view.png') });

  console.log('6b. PDF: cancellare un vecchio tratto con gomma e una nota');
  pnotes = await apiGet('/api/sessions/' + sid + '/pdf_notes');
  assert(pnotes.pages['1'].strokes.length === 1 && pnotes.pages['1'].texts.length === 1, 'su pagina 1 ci sono tratto e nota');
  await page.locator('#pdfCanvas').scrollIntoViewIfNeeded();
  const pboxErase = await page.locator('#pdfCanvas').boundingBox();
  const pstroke = pnotes.pages['1'].strokes[0];
  const pmid = pstroke.points[Math.floor(pstroke.points.length / 2)];
  const pex = pboxErase.x + pmid[0] * pboxErase.width, pey = pboxErase.y + pmid[1] * pboxErase.height;
  await page.click('[data-pdf-tool="eraser"]');
  assert((await page.locator('[data-pdf-tool="eraser"]').getAttribute('aria-pressed')) === 'true', 'gomma del PDF attiva');
  await page.mouse.move(pex, pey);
  await page.mouse.down();
  await page.mouse.move(pex + 5, pey + 5, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(800);
  pnotes = await apiGet('/api/sessions/' + sid + '/pdf_notes');
  assert(pnotes.pages['1'].strokes.length === 0, 'la gomma PDF cancella il vecchio tratto');
  assert(pnotes.pages['1'].texts.length === 1, 'la gomma PDF non tocca le note di testo');
  await page.locator('.pdf-text-note .ptn-del').click();
  await page.waitForTimeout(800);
  pnotes = await apiGet('/api/sessions/' + sid + '/pdf_notes');
  assert((((pnotes.pages || {})['1'] || {}).texts || []).length === 0, 'la × cancella la vecchia nota PDF');

  console.log('7. Rimozione e ri-allegato PDF');
  await page.click('#btnPdfRemove');
  await page.waitForSelector('.modal .btn-confirm');
  await page.click('.modal .btn-confirm');
  await page.waitForSelector('.pdf-empty', { timeout: 10000 });
  assert((await page.locator('.pdf-empty h2').innerText()).includes('slide'), 'stato vuoto PDF dopo la rimozione');
  const sessNoPdf = await apiGet('/api/sessions/' + sid);
  assert(!sessNoPdf.pdf, 'PDF rimosso dal server');
  const [fcPdf2] = await Promise.all([page.waitForEvent('filechooser'), page.click('#btnAttachPdf')]);
  await fcPdf2.setFiles(path.join(ROOT, 'testdata', 'slide_di_prova.pdf'));
  await page.waitForSelector('#pdfImage', { timeout: 20000 });
  await page.waitForFunction(() => { const i = document.querySelector('#pdfImage'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 15000 });
  assert((await page.locator('#pdfPageTotal').innerText()) === '3', 'PDF ri-allegato dallo stato vuoto');
  const pnotesAfter = await apiGet('/api/sessions/' + sid + '/pdf_notes');
  assert(Object.keys(pnotesAfter.pages || {}).length === 0, 'annotazioni azzerate con il nuovo PDF');
  await page.click('.stab:has-text("Trascrizione")');
  await page.waitForSelector('#transcript .seg');
  assert((await page.locator('.stab .stab-count').innerText()).trim() === '3', 'tab PDF aggiornata dopo il ri-allegato');

  console.log('ERRORI CONSOLE:', errors.length ? errors : 'nessuno');
  assert(errors.length === 0, 'nessun errore console/page nel flusso workspace');
  await page.close();
  await browser.close();
  console.log('UI WORKSPACE FLOW: OK');
  process.exit(0);
})().catch((e) => { console.error('FATAL', e.stack || e); process.exit(1); });
