/* Test UI v1.17: chat locale con fonti ed esame simulato. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'data-test', 'ui-chat-exam');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const pw = require('C:/Users/Giovanni/Desktop/Deepseek-harness/node_modules/.pnpm/playwright@1.61.1/node_modules/playwright');
const BASE = 'http://127.0.0.1:8765';
function assert(c, m) { if (!c) throw new Error('ASSERT FAILED: ' + m); console.log('  ok:', m); }
let S1, S2;

function seed() {
  fs.mkdirSync(DATA, { recursive: true });
  fs.rmSync(path.join(DATA, 'sessions'), { recursive: true, force: true });
  S1 = crypto.randomUUID(); S2 = crypto.randomUUID();
  const sessions = [
    [S1, 'La fotosintesi', 'biologia', [
      ['La fotosintesi avviene sempre nei cloroplasti delle piante.', 0],
      ['La clorofilla assorbe la luce rossa e blu.', 3],
      ['La fase luminosa produce 30 molecole di ATP in 20 secondi.', 6],
      ['La fotosintesi trasforma la luce solare in energia chimica.', 9],
    ], [
      { text: 'Che cos’è la fotosintesi?', seg: 0, kind_label: 'Definizione' },
      { text: 'Che ruolo ha la clorofilla?', seg: 1, kind_label: 'Ruolo' },
    ]],
    [S2, 'La memoria', 'psicologia', [
      ['La memoria a breve termine conserva poche informazioni per pochi secondi.', 0],
      ['La memoria a lungo termine può durare molti anni.', 3],
      ['Per esempio, ripetere ad alta voce aiuta a ricordare.', 6],
      ['Il sonno è importante per consolidare la memoria.', 9],
      ['La memoria di lavoro è un sistema limitato.', 12],
    ], [
      { text: 'Che differenza c’è tra memoria a breve e a lungo termine?', seg: 0, kind_label: 'Confronto' },
    ]],
  ];
  for (const [id, title, tag, segs, qs] of sessions) {
    const dir = path.join(DATA, 'sessions', id);
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(path.join(ROOT, 'testdata', 'formats', 'short2s.wav'), path.join(dir, 'audio.wav'));
    fs.writeFileSync(path.join(dir, 'session.json'), JSON.stringify({
      id, title, tags: [tag], created_at: id === S1 ? '2026-12-19T10:00:00+01:00' : '2026-12-19T11:00:00+01:00',
      duration: 16, language: 'it', model: 'base', word_count: 50,
      source: { kind: 'file', name: id + '.wav', ext: 'wav' },
      segments: segs.map(([text, start]) => ({ start, end: start + 3, text, words: [] })),
      study_questions: qs,
    }), 'utf8');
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

  console.log('1. Chat: domanda su tutte le sbobine, con fonti');
  await page.goto(BASE + '/#/ask', { waitUntil: 'networkidle' });
  await page.waitForSelector('#askForm');
  assert((await page.locator('.nav-item[data-nav="ask"]').getAttribute('aria-current')) === 'page', 'voce sidebar Chat ed esami attiva');
  assert((await page.locator('.study-tab.is-active').innerText()).includes('Chiedi'), 'scheda Chiedi attiva');
  assert((await page.locator('#askScope option').count()) === 3, 'filtro con Tutte + due sbobine');
  await page.fill('#askQuestion', 'fotosintesi cloroplasti');
  await page.click('#btnAsk');
  await page.waitForFunction(() => document.querySelectorAll('.chat-msg.chat-bot').length === 1);
  let bot = page.locator('.chat-msg.chat-bot').last();
  const firstText = await bot.innerText();
  console.log('   prima risposta:', firstText.slice(0, 200).replace(/\n/g, ' | '));
  assert((await bot.locator('.chat-result').count()) >= 1, 'passaggi pertinenti mostrati');
  assert(firstText.includes('La fotosintesi') && firstText.toLowerCase().includes('cloroplasti'), 'fonte e testo pertinenti');
  assert(firstText.includes('Ricerca locale'), 'nota che non è un modello generativo');
  await page.screenshot({ path: path.join(SHOTS, '53-chat-fonti.png') });
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  const darkChat = await page.evaluate(() => ({
    body: getComputedStyle(document.body).backgroundColor,
    bubble: getComputedStyle(document.querySelector('.chat-bot .chat-bubble')).backgroundColor,
    text: getComputedStyle(document.querySelector('.chat-result-text')).color,
  }));
  console.log('   tema scuro chat:', JSON.stringify(darkChat));
  assert(darkChat.body === 'rgb(21, 19, 15)' && darkChat.bubble === 'rgb(30, 28, 23)' && darkChat.text === 'rgb(240, 233, 218)', 'Chat leggibile anche in tema scuro');
  await page.screenshot({ path: path.join(SHOTS, '55-chat-tema-scuro.png') });
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });

  console.log('2. Filtro su una sola sbobina');
  await page.selectOption('#askScope', { value: S2 });
  await page.fill('#askQuestion', 'memoria breve termine');
  await page.click('#btnAsk');
  await page.waitForFunction(() => document.querySelectorAll('.chat-msg.chat-bot').length === 2);
  bot = page.locator('.chat-msg.chat-bot').last();
  const second = await bot.innerText();
  console.log('   seconda risposta:', second.slice(0, 180).replace(/\n/g, ' | '));
  assert(second.includes('La memoria') && !second.includes('La fotosintesi'), 'il filtro limita alla sbobina scelta');
  assert((await bot.locator('.chat-result').count()) >= 1, 'risultati filtrati presenti');

  console.log('3. Nessun risultato e cronologia mantenuta');
  await page.selectOption('#askScope', '');
  await page.fill('#askQuestion', 'astronomia quantistica');
  await page.click('#btnAsk');
  await page.waitForFunction(() => document.querySelectorAll('.chat-msg.chat-bot').length === 3);
  bot = page.locator('.chat-msg.chat-bot').last();
  assert((await bot.locator('.chat-result').count()) === 0, 'nessun risultato inventato');
  assert((await bot.innerText()).includes('Non ho trovato'), 'messaggio di nessun risultato');

  console.log('4. Esame simulato misto e consegna');
  await page.click('.study-tab:has-text("Esame simulato")');
  await page.waitForSelector('#examScope');
  assert((await page.locator('.study-tab.is-active').innerText()).includes('Esame simulato'), 'scheda Esame simulato attiva');
  await page.selectOption('#examScope', { value: S1 });
  await page.selectOption('#examCount', '5');
  await page.click('#btnExamStart');
  await page.waitForSelector('#examForm');
  const closed = await page.locator('.exam-q-multiple').count();
  const open = await page.locator('.exam-q-open').count();
  console.log('   domande:', closed, 'multiple +', open, 'aperte');
  assert((await page.locator('.exam-q').count()) === 5, 'cinque domande generate');
  assert(closed >= 1 && open >= 1, 'simulazione mista: scelta multipla e domande aperte');
  await page.screenshot({ path: path.join(SHOTS, '54-esame-simulato.png') });
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  const darkExam = await page.evaluate(() => ({ qBg: getComputedStyle(document.querySelector('.exam-q')).backgroundColor, text: getComputedStyle(document.querySelector('.exam-prompt')).color }));
  assert(darkExam.qBg === 'rgb(30, 28, 23)' && darkExam.text === 'rgb(240, 233, 218)', 'Esame leggibile anche in tema scuro');
  await page.screenshot({ path: path.join(SHOTS, '56-esame-tema-scuro.png') });
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
  for (let i = 0; i < closed; i++) await page.locator('.exam-q-multiple').nth(i).locator('input[type="radio"]').first().check();
  await page.click('#btnExamSubmit');
  await page.waitForSelector('#examResult:not([hidden])');
  const resultText = await page.locator('#examResult').innerText();
  console.log('   risultato:', resultText.slice(0, 170).replace(/\n/g, ' | '));
  assert(/\d+ \/ \d+/.test(resultText) && resultText.includes('scelta multipla'), 'punteggio automatico delle domande chiuse');
  assert((await page.locator('.exam-answer:not([hidden])').count()) === closed, 'soluzione spiegata per ogni chiusa');
  assert((await page.locator('.exam-reference:not([hidden])').count()) === open, 'riferimento mostrato per ogni aperta');
  assert((await page.locator('.exam-q textarea:enabled').count()) === 0, 'le risposte sono bloccate dopo la consegna');

  console.log('5. Nuova simulazione e ritorno alla chat');
  await page.click('#btnExamReset');
  assert((await page.locator('#examSetup').isVisible()) && (await page.locator('#examArea').innerText()).trim() === '', 'nuova simulazione riporta alla configurazione');
  await page.click('.study-tab:has-text("Chiedi")');
  await page.waitForSelector('#askForm');
  assert((await page.locator('.chat-msg.chat-bot').count()) === 3, 'la cronologia della chat resta nella sessione');
  assert(errors.length === 0, 'nessun errore console/page');
  console.log('UI CHAT EXAM FLOW: OK');
  await page.close();
  await browser.close();
  process.exit(0);
})().catch((e) => { console.error('FATAL', e.stack || e); process.exit(1); });
