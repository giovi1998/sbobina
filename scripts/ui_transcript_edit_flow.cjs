/* Test UI v1.4: modifica diretta della Trascrizione + salvataggio + auto-scroll sulla parola. */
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

  console.log('0. Upload lezione demo');
  await page.goto(BASE + '/#/new', { waitUntil: 'networkidle' });
  await page.waitForSelector('.home-hero');
  await page.setInputFiles('#fileInput', path.join(ROOT, 'testdata', 'lezione_demo.mp3'));
  await page.waitForSelector('#jobView', { timeout: 15000 });
  await page.waitForFunction(() => location.hash.startsWith('#/session/'), null, { timeout: 240000 });
  await page.waitForSelector('#sessionTitle');
  await page.waitForSelector('#transcript .seg');
  const sid = await page.evaluate(() => state.sessionView.session.id);
  const segCount = await page.locator('#transcript .seg').count();
  console.log('   sessione', sid, '| frasi', segCount);

  console.log('1. Auto-scroll legato alla PAROLA attiva');
  await page.evaluate(() => {
    document.querySelector('#main').scrollTop = 0;
    window.__scrollLog = [];
    if (!window.__scrollPatched) {
      const orig = Element.prototype.scrollIntoView;
      Element.prototype.scrollIntoView = function (...args) {
        window.__scrollLog.push({ cls: String(this.className || ''), tag: this.tagName });
        return orig.apply(this, args);
      };
      window.__scrollPatched = true;
    }
    const sv = state.sessionView;
    const wi = Math.floor(sv.flat.length * 0.7);
    const w = sv.flat[wi];
    sv.audio.currentTime = Math.max(0, w.start + 0.02);
    sv.audio.play().catch(() => {});
  });
  await page.waitForTimeout(1800);
  const st = await page.evaluate(() => {
    const sv = state.sessionView;
    const a = sv.flat[sv.activeWord] && sv.flat[sv.activeWord].el;
    if (!a) return { word: -1 };
    const r = a.getBoundingClientRect(); const m = document.querySelector('#main').getBoundingClientRect();
    return {
      word: sv.activeWord, paused: sv.audio.paused, inside: r.top >= m.top && r.bottom <= m.bottom,
      scrollTop: document.querySelector('#main').scrollTop,
      wordScrolls: window.__scrollLog.filter((x) => (' ' + x.cls + ' ').includes(' w ')).length,
      allScrolls: window.__scrollLog.length,
    };
  });
  console.log('   stato scroll:', JSON.stringify(st));
  assert(st.word >= 0 && st.paused === false, 'audio in riproduzione e parola attiva');
  assert(st.inside, 'la parola attiva è dentro il viewport');
  assert(st.scrollTop > 0, 'la pagina è scorsa seguendo la lettura');
  assert(st.wordScrolls >= 1, 'lo scroll è stato richiesto sulla parola .w attiva (non solo sulla frase)');
  await page.evaluate(() => state.sessionView.audio.pause());

  console.log('2. Modifica diretta della Trascrizione e salvataggio');
  await page.evaluate(() => { document.querySelector('#main').scrollTop = 0; });
  await page.click('#btnEditTranscript');
  await page.waitForSelector('#transcript.is-editing');
  assert(await page.locator('#transcriptEditBar').isVisible(), 'compare la barra Salva trascrizione / Annulla');
  assert((await page.locator('.seg-text[contenteditable="true"]').count()) === segCount, 'tutte le frasi sono modificabili');
  const firstText = await page.locator('#transcript .seg-text').first().innerText();
  const newText = 'CORREZIONE PROVA: ' + firstText;
  await page.locator('#transcript .seg-text').first().evaluate((el, val) => { el.innerText = val; el.dispatchEvent(new Event('input', { bubbles: true })); }, newText);
  await page.locator('#transcriptEditBar').scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(SHOTS, '21-trascrizione-modifica.png') });
  await page.click('#btnSaveTranscript');
  await page.waitForFunction(() => !document.querySelector('#transcript.is-editing'), null, { timeout: 15000 });
  await page.waitForSelector('#btnEditTranscript');
  await page.waitForSelector('#transcript .seg');
  let ses = await apiGet('/api/sessions/' + sid);
  console.log('   server:', JSON.stringify(ses.segments[0].text).slice(0, 120), '| words', ses.segments[0].words.length, '| edited', ses.segments[0].edited);
  assert(ses.segments[0].text === newText, 'la correzione è salvata sul server');
  assert(ses.segments[0].edited === true && ses.segments[0].words.length > 0, 'la frase modificata ha ancora parole ritimbrate');
  assert((await page.locator('#transcript .seg-text').first().innerText()).includes('CORREZIONE PROVA'), 'la trascrizione aggiornata è mostrata subito');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#transcript .seg');
  assert((await page.locator('#transcript .seg-text').first().innerText()).includes('CORREZIONE PROVA'), 'la correzione persiste dopo reload');
  await page.waitForSelector('#btnEditTranscript');
  assert(!(await page.locator('#transcript').evaluate((el) => el.classList.contains('is-editing'))), 'dopo il salvataggio si torna alla vista normale');

  console.log('3. Annulla: le modifiche non salvate non restano');
  await page.click('#btnEditTranscript');
  await page.waitForSelector('#transcript.is-editing');
  await page.locator('#transcript .seg-text').first().evaluate((el) => { el.innerText = 'TESTO DA ANNULLARE'; });
  await page.click('#btnCancelTranscript');
  await page.waitForFunction(() => !document.querySelector('#transcript.is-editing'), null, { timeout: 15000 });
  await page.waitForSelector('#transcript .seg');
  ses = await apiGet('/api/sessions/' + sid);
  assert(ses.segments[0].text === newText, 'Annulla non salva sul server');
  assert(!(await page.locator('#transcript').innerText()).includes('TESTO DA ANNULLARE'), 'la vista torna al testo salvato');

  assert(errors.length === 0, 'nessun errore console/page');
  console.log('UI TRANSCRIPT EDIT FLOW: OK');
  await page.close();
  await browser.close();
  process.exit(0);
})().catch((e) => { console.error('FATAL', e.stack || e); process.exit(1); });
