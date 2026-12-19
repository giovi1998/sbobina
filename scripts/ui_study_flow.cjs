/* Test UI v1.10: Piano di ripasso con data esame. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'data-test', 'ui-study');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const pw = require('C:/Users/Giovanni/Desktop/Deepseek-harness/node_modules/.pnpm/playwright@1.61.1/node_modules/playwright');
const BASE = 'http://127.0.0.1:8765';
function assert(c, m) { if (!c) throw new Error('ASSERT FAILED: ' + m); console.log('  ok:', m); }
function isoLocal(d) { const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), g = String(d.getDate()).padStart(2, '0'); return `${y}-${m}-${g}`; }
function plusDays(n) { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return isoLocal(d); }
async function apiGet(p) { const r = await fetch(BASE + p); if (!r.ok) throw new Error('GET ' + p + ' ' + r.status); return r.json(); }

function seed() {
  fs.mkdirSync(DATA, { recursive: true });
  fs.rmSync(path.join(DATA, 'sessions'), { recursive: true, force: true });
  fs.rmSync(path.join(DATA, 'study_plan.json'), { force: true });
  for (let i = 0; i < 3; i++) {
    const sid = crypto.randomUUID();
    const dir = path.join(DATA, 'sessions', sid);
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(path.join(ROOT, 'testdata', 'formats', 'short2s.wav'), path.join(dir, 'audio.wav'));
    const s = { id: sid, title: 'Sbobina di studio ' + (i + 1), created_at: `2026-12-1${9 - i}T10:00:00+01:00`,
      duration: 1200 + i * 600, language: 'it', model: 'base', word_count: 10, subject: 'Anatomia', tags: [],
      source: { kind: 'file', name: 'lezione.wav', ext: 'wav' },
      segments: [{ start: 0, end: 2, text: 'Contenuto di prova.', words: [] }] };
    if (i === 0) s.unclear_points = [{ id: 'u-seed', seg: 0, start: 0, end: 2, text: 'Contenuto di prova.', note: '', resolved: false, created_at: '2026-12-19T10:00:00+01:00' }];
    fs.writeFileSync(path.join(dir, 'session.json'), JSON.stringify(s), 'utf8');
  }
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

  console.log('1. Pagina senza data');
  await page.goto(BASE + '/#/study', { waitUntil: 'networkidle' });
  await page.waitForSelector('#studyExamDate');
  assert((await page.locator('h1').innerText()).includes('Piano di ripasso'), 'titolo pagina');
  assert((await page.locator('.nav-item[data-nav="study"]').getAttribute('aria-current')) === 'page', 'voce sidebar attiva');
  assert((await page.locator('.study-empty').count()) === 1 && (await page.locator('.study-task').count()) === 0, 'nessuna attività senza data');
  assert((await page.locator('#studyExamDate').getAttribute('min')) === plusDays(0), 'data minima = oggi');

  console.log('2. Imposta data fra 20 giorni → 9 attività');
  await page.fill('#studyExamDate', plusDays(20));
  await page.click('#btnStudyExam');
  await page.waitForSelector('.study-summary');
  assert((await page.locator('.study-task').count()) === 9, '9 attività per 3 sbobine su 3 giri');
  const txt = await page.locator('.study-page').innerText();
  assert(txt.includes('0 / 9 attività completate'), 'progresso 0 / 9');
  assert(txt.toLowerCase().includes('primo ripasso') && txt.toLowerCase().includes('ripasso finale'), 'tipi di ripasso visibili');
  assert((await page.locator('.study-unclear').count()) >= 1, 'punto ? segnalato nelle attività');
  await page.screenshot({ path: path.join(SHOTS, '38-piano-di-ripasso.png') });

  console.log('3. Segna fatta la prima attività e ricarica');
  await page.locator('[data-study-done]').first().click();
  await page.waitForFunction(() => document.querySelector('.study-progress-text')?.innerText.includes('1 / 9'));
  assert((await page.locator('.study-task.is-done').count()) === 1, 'attività visualizzata come completata');
  let plan = (await apiGet('/api/study/plan')).plan;
  assert(plan.progress.done === 1 && plan.progress.total === 9, 'progresso salvato sul server');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.study-summary');
  assert((await page.locator('.study-task.is-done').count()) === 1, 'completamento persistente dopo reload');

  console.log('4. Cambia data a fra 5 giorni → 6 attività e progresso azzerato');
  await page.fill('#studyExamDate', plusDays(5));
  await page.click('#btnStudyExam');
  await page.waitForFunction(() => document.querySelectorAll('.study-task').length === 6);
  assert((await page.locator('.study-progress-text').innerText()).includes('0 / 6'), '6 attività e progresso azzerato dopo cambio data');
  const kinds = (await page.locator('.study-kind').allInnerTexts()).map((x) => x.toLowerCase());
  assert(kinds.includes('primo ripasso') && kinds.includes('ripasso attivo') && !kinds.includes('ripasso finale'), 'con 5 giorni due giri');
  await page.locator('[data-study-done]').first().click();
  await page.waitForFunction(() => document.querySelector('.study-progress-text')?.innerText.includes('1 / 6'));
  await page.locator('[data-study-done]').first().click();
  await page.waitForFunction(() => document.querySelector('.study-progress-text')?.innerText.includes('0 / 6'));

  console.log('5. Rimuovi data (con conferma)');
  page.once('dialog', (d) => d.accept());
  await page.click('#btnStudyClear');
  await page.waitForSelector('.study-empty');
  assert((await page.locator('.study-task').count()) === 0, 'piano rimosso');
  assert((await apiGet('/api/study/plan')).plan.exam_date === null, 'data rimossa sul server');
  assert(errors.length === 0, 'nessun errore console/page');
  console.log('UI STUDY FLOW: OK');
  await page.close();
  await browser.close();
  process.exit(0);
})().catch((e) => { console.error('FATAL', e.stack || e); process.exit(1); });
