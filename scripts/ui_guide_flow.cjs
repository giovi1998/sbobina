/* Test UI v1.7: Guida passo passo accessibile dalla home e dalla sidebar. */
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const pw = require('C:/Users/Giovanni/Desktop/Deepseek-harness/node_modules/.pnpm/playwright@1.61.1/node_modules/playwright');
const BASE = 'http://127.0.0.1:8765';
function assert(cond, message) { if (!cond) throw new Error('ASSERT FAILED: ' + message); console.log('  ok:', message); }

(async () => {
  const browser = await pw.chromium.connectOverCDP('http://127.0.0.1:9222');
  const ctx = browser.contexts()[0];
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1440, height: 920 });
  const errors = [];
  page.on('pageerror', (e) => { errors.push('pageerror: ' + e.message); console.log('PAGEERROR', e.message); });
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.log('CONSOLE ERROR', m.text().slice(0, 300)); } });

  console.log('1. Dalla home si apre la guida con un clic');
  await page.goto(BASE + '/#/new', { waitUntil: 'networkidle' });
  await page.waitForSelector('.home-guide-callout');
  assert((await page.locator('.home-guide-callout').innerText()).includes('Prima volta?'), 'richiamo «Prima volta?» visibile nella home');
  await page.click('.home-guide-callout');
  await page.waitForSelector('.guide-view');
  assert(page.url().endsWith('#/guida'), 'la home apre #/guida');
  assert((await page.locator('.guide-view h1').innerText()).includes('spiegata semplice'), 'titolo della guida');

  console.log('2. Contenuti: 5 passi, dizionario pulsanti, FAQ');
  assert((await page.locator('.guide-step').count()) === 5, 'cinque passi');
  const stepTitles = await page.locator('.guide-step h2').allInnerTexts();
  console.log('   passi:', stepTitles.join(' | '));
  assert(stepTitles[0].includes('Carica una lezione') && stepTitles[1].includes('Ascolta e correggi') && stepTitles[3].includes('Esporta e condividi'), 'passi nell’ordine giusto');
  assert((await page.locator('.guide-button').count()) >= 20, 'dizionario con almeno 20 pulsanti spiegati');
  assert((await page.locator('.guide-faq').count()) >= 6, 'domande frequenti');
  assert((await page.locator('.nav-item[data-nav="guide"]').getAttribute('class')).includes('active'), 'voce Guida attiva nella sidebar');
  await page.screenshot({ path: path.join(SHOTS, '27-guida-passo-passo.png') });

  console.log('3. Link della guida funzionanti');
  await page.locator('.guide-footer-links a[href="#/new"]').click();
  await page.waitForSelector('.home-hero');
  assert(page.url().endsWith('#/new'), 'dal fondo della guida si torna a Nuova sbobina');
  await page.click('.nav-item[data-nav="guide"]');
  await page.waitForSelector('.guide-view');
  assert((await page.locator('.guide-step').count()) === 5, 'la sidebar riapre la guida');

  assert(errors.length === 0, 'nessun errore console/page');
  console.log('UI GUIDE FLOW: OK');
  await page.close();
  await browser.close();
  process.exit(0);
})().catch((e) => { console.error('FATAL', e.stack || e); process.exit(1); });
