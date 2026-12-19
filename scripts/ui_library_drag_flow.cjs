/* Test UI v1.9.1: trascina una sbobina su un gruppo (drag & drop). */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'data-test', 'ui-drag');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const pw = require('C:/Users/Giovanni/Desktop/Deepseek-harness/node_modules/.pnpm/playwright@1.61.1/node_modules/playwright');
const BASE = 'http://127.0.0.1:8765';
function assert(c, m) { if (!c) throw new Error('ASSERT FAILED: ' + m); console.log('  ok:', m); }
async function apiGet(p) { const r = await fetch(BASE + p); if (!r.ok) throw new Error('GET ' + p + ' ' + r.status); return r.json(); }
async function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

let IDS = [];
function seed() {
  fs.mkdirSync(DATA, { recursive: true });
  fs.rmSync(path.join(DATA, 'sessions'), { recursive: true, force: true });
  fs.rmSync(path.join(DATA, 'groups.json'), { force: true });
  IDS = [crypto.randomUUID(), crypto.randomUUID()];
  const titles = ['Lezione A da trascinare', 'Lezione B da trascinare'];
  IDS.forEach((sid, i) => {
    const dir = path.join(DATA, 'sessions', sid);
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(path.join(ROOT, 'testdata', 'formats', 'short2s.wav'), path.join(dir, 'audio.wav'));
    fs.writeFileSync(path.join(dir, 'session.json'), JSON.stringify({
      id: sid, title: titles[i], created_at: `2026-12-1${9 - i}T10:00:00+01:00`,
      duration: 2, language: 'it', model: 'base', word_count: 4, subject: i === 0 ? 'Cardiologia' : 'Storia', tags: [],
      source: { kind: 'file', name: 'lezione.wav', ext: 'wav' },
      segments: [{ start: 0, end: 2, text: 'Contenuto di prova per il trascinamento.', words: [] }],
    }), 'utf8');
  });
}

(async () => {
  seed();
  const gr = await fetch(BASE + '/api/groups', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Gruppo Cuore', color: '#3f7d63' }) });
  if (!gr.ok) throw new Error('creazione gruppo: ' + await gr.text());
  const gid = (await gr.json()).group.id;
  const browser = await pw.chromium.connectOverCDP('http://127.0.0.1:9222');
  const ctx = browser.contexts()[0];
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1440, height: 940 });
  const errors = [];
  page.on('pageerror', (e) => { errors.push('pageerror: ' + e.message); console.log('PAGEERROR', e.message); });
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.log('CONSOLE ERROR', m.text().slice(0, 300)); } });

  console.log('1. Zona di trascinamento e card trascinabili');
  await page.goto(BASE + '/#/library', { waitUntil: 'networkidle' });
  await page.waitForSelector('.lib-card');
  assert((await page.locator('.lib-card[draggable="true"]').count()) === 2, 'le card sono trascinabili');
  assert((await page.locator('#libDropGroups').count()) === 1 && (await page.locator('.lib-drop-target').count()) === 1, 'bersaglio del gruppo presente');
  assert((await page.locator('.lib-drop-target').innerText()).includes('Gruppo Cuore'), 'il bersaglio mostra il nome del gruppo');

  console.log('2. Trascina la prima sbobina su «Gruppo Cuore»');
  await page.locator('.lib-card').filter({ hasText: 'Lezione A da trascinare' }).dragTo(page.locator('.lib-drop-target'));
  let s = null;
  for (let i = 0; i < 80; i++) { s = await apiGet('/api/sessions/' + IDS[0]); if (s.group_ids && s.group_ids.includes(gid)) break; await sleep(100); }
  assert(s.group_ids.includes(gid), 'drag & drop ha aggiunto il gruppo alla sessione A');
  await page.waitForFunction(() => [...document.querySelectorAll('.lib-card')].find((c) => c.innerText.includes('Lezione A da trascinare'))?.innerText.includes('Gruppo Cuore'));
  assert((await page.locator('.lib-drop-target .lib-drop-count').innerText()).trim() === '1', 'il conteggio del gruppo è aggiornato a 1');
  assert((await page.locator('.lib-drop-target').count()) === 1, 'i bersagli restano disponibili dopo il rerender');
  const cardA = page.locator('.lib-card').filter({ hasText: 'Lezione A da trascinare' });
  const cardB = page.locator('.lib-card').filter({ hasText: 'Lezione B da trascinare' });
  const membershipA = (await cardA.locator('.lib-group-membership').innerText()).toLowerCase();
  assert(membershipA.includes('fa parte del gruppo') && membershipA.includes('gruppo cuore') && membershipA.includes('1 sbobina'), 'la card A dichiara esplicitamente il gruppo con 1 sbobina');
  assert((await cardB.locator('.lib-group-membership').count()) === 0, 'la card B non mostra un gruppo finché non viene aggiunta');

  console.log('3. Trascina anche la seconda; poi clic sul bersaglio per filtrare');
  await page.locator('.lib-card').filter({ hasText: 'Lezione B da trascinare' }).dragTo(page.locator('.lib-drop-target'));
  for (let i = 0; i < 80; i++) { s = await apiGet('/api/sessions/' + IDS[1]); if (Array.isArray(s.group_ids) && s.group_ids.includes(gid)) break; await sleep(100); }
  assert(Array.isArray(s.group_ids) && s.group_ids.includes(gid), 'drag & drop ha aggiunto il gruppo anche alla sessione B');
  await page.waitForFunction(() => (document.querySelector('.lib-drop-target .lib-drop-count')?.innerText || '').trim() === '2');
  assert((await apiGet('/api/groups')).groups[0].count === 2, 'API gruppi: conteggio 2');
  await page.waitForFunction(() => [...document.querySelectorAll('.lib-card .lib-group-membership-count')].length === 2
    && [...document.querySelectorAll('.lib-card .lib-group-membership-count')].every((el) => el.innerText.includes('2 sbobine')));
  const memberships = (await page.locator('.lib-card .lib-group-membership').allInnerTexts()).map((x) => x.toLowerCase());
  assert(memberships.length === 2 && memberships.every((x) => x.includes('fa parte del gruppo') && x.includes('gruppo cuore') && x.includes('2 sbobine')), 'entrambe le card dicono esplicitamente di far parte dello stesso gruppo con 2 sbobine');
  await page.click('.lib-drop-target');
  await page.waitForTimeout(200);
  assert((await page.locator('#libGroupFilter').inputValue()) === gid, 'clic sul bersaglio imposta il filtro Gruppo');
  assert((await page.locator('.lib-card').count()) === 2, 'filtro gruppo mostra le due sbobine');
  await page.selectOption('#libGroupFilter', '');
  await page.waitForTimeout(150);
  assert((await page.locator('.lib-card .lib-group-membership').count()) === 2, 'l’indicatore resta visibile anche senza filtro gruppo');
  await page.evaluate(() => document.querySelector('#main').scrollTop = 0);
  await page.screenshot({ path: path.join(SHOTS, '37-trascina-su-gruppo.png') });

  console.log('4. Reload e un drop ripetuto non duplica');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.lib-drop-target');
  assert((await page.locator('.lib-drop-target .lib-drop-count').innerText()).trim() === '2', 'conteggio persistente dopo reload');
  await page.locator('.lib-card').filter({ hasText: 'Lezione A da trascinare' }).dragTo(page.locator('.lib-drop-target'));
  await page.waitForTimeout(800);
  s = await apiGet('/api/sessions/' + IDS[0]);
  assert(s.group_ids.filter((x) => x === gid).length === 1, 'un drop ripetuto non duplica il gruppo nella sessione');
  assert((await apiGet('/api/groups')).groups[0].count === 2, 'il conteggio resta 2');
  assert(errors.length === 0, 'nessun errore console/page');
  console.log('UI LIBRARY DRAG FLOW: OK');
  await page.close();
  await browser.close();
  process.exit(0);
})().catch((e) => { console.error('FATAL', e.stack || e); process.exit(1); });
