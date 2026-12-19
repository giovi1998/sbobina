/* Test UI v1.14: domande curate in testa a Domande suggerite. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'data-test', 'ui-curated');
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
  fs.writeFileSync(path.join(dir, 'session.json'), JSON.stringify({
    id: SID, title: 'Lezione con domande curate', created_at: '2026-12-19T12:45:00+01:00',
    duration: 6, language: 'it', model: 'base', word_count: 20, tags: [],
    source: { kind: 'file', name: 'lezione.wav', ext: 'wav' },
    segments: [
      { start: 0, end: 3, text: 'La fotosintesi avviene nelle piante verdi.', words: [] },
      { start: 3, end: 6, text: 'Per esempio, la clorofilla assorbe la luce rossa e blu.', words: [] },
    ],
    study_questions: [
      { text: 'Che cos’è la fotosintesi?', seg: 0, kind_label: 'Definizione', kind: 'definizione' },
      { text: 'Quali pigmenti assorbe la clorofilla?', seg: 1, kind_label: 'Meccanismo', kind: 'meccanismo' },
    ],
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
  await page.goto(BASE + '/#/session/' + SID + '/studio/domande', { waitUntil: 'networkidle' });
  await page.waitForSelector('#suggestions');
  const info = await page.evaluate(() => ({
    tag: document.querySelector('.sugg-tag')?.innerText || '',
    items: Array.from(document.querySelectorAll('#suggestions .suggestion')).map((x) => ({
      id: x.dataset.id, time: x.querySelector('.suggestion-time')?.innerText.trim(),
      kind: x.querySelector('.suggestion-kind')?.innerText.trim(), text: x.querySelector('.suggestion-text')?.innerText.trim(),
      save: !!x.querySelector('[data-suggestion-save]'),
    })),
  }));
  console.log('  suggerimenti:', JSON.stringify(info));
  assert(info.tag.toLowerCase().includes('domande curate'), 'badge domande curate + spunti locali');
  assert(info.items.length >= 2 && info.items[0].id.startsWith('curated-'), 'domande curate per prime');
  assert(info.items[0].kind.toLowerCase() === 'definizione' && info.items[0].time === '00:00', 'tipo e minuto della domanda curata');
  assert(info.items[1].time === '00:03' && info.items[1].text.includes('clorofilla'), 'seconda domanda collegata al segmento');
  assert(info.items[0].save === true, 'pulsante Aggiungi a ? disponibile anche per le curate');
  await page.locator('#suggestions').scrollIntoViewIfNeeded();
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOTS, '42-domande-curate.png') });
  assert(errors.length === 0, 'nessun errore console/page');
  console.log('UI CURATED QUESTIONS FLOW: OK');
  await page.close();
  await browser.close();
  process.exit(0);
})().catch((e) => { console.error('FATAL', e.stack || e); process.exit(1); });
