/* Test UI v1.9: organizzazione Libreria e nomi/colori interlocutori. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'data-test', 'ui-org');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const pw = require('C:/Users/Giovanni/Desktop/Deepseek-harness/node_modules/.pnpm/playwright@1.61.1/node_modules/playwright');
const BASE = 'http://127.0.0.1:8765';

function assert(cond, message) { if (!cond) throw new Error('ASSERT FAILED: ' + message); console.log('  ok:', message); }
async function apiGet(p) { const r = await fetch(BASE + p); if (!r.ok) throw new Error('GET ' + p + ' ' + r.status); return r.json(); }
async function setColor(page, selector, value) {
  await page.locator(selector).evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, value);
}

function seed() {
  fs.mkdirSync(DATA, { recursive: true });
  fs.rmSync(path.join(DATA, 'sessions'), { recursive: true, force: true });
  fs.rmSync(path.join(DATA, 'groups.json'), { force: true });
  const sessionsDir = path.join(DATA, 'sessions');
  fs.mkdirSync(sessionsDir, { recursive: true });
  const audioSrc = path.join(ROOT, 'testdata', 'formats', 'short2s.wav');
  const make = (id, title, created, speaker, tag, subject) => {
    const dir = path.join(sessionsDir, id);
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(audioSrc, path.join(dir, 'audio.wav'));
    const segs = speaker
      ? [
          { start: 0, end: 0.95, text: 'Buongiorno a tutti, iniziamo la lezione.', speaker: 0, words: [{ text: 'Buongiorno', start: 0.05, end: 0.4 }, { text: ' a tutti', start: 0.4, end: 0.7 }, { text: ' iniziamo la lezione.', start: 0.7, end: 0.95 }] },
          { start: 1.05, end: 1.9, text: 'Professoressa, può ripetere?', speaker: 1, words: [{ text: 'Professoressa', start: 1.05, end: 1.4 }, { text: ', può ripetere?', start: 1.4, end: 1.9 }] },
        ]
      : [{ start: 0, end: 1.7, text: 'Seconda lezione di prova per la libreria.', words: [] }];
    const session = {
      id, title, created_at: created, updated_at: created,
      duration: 2.0, language: 'it', language_probability: 0.99, model: 'base',
      source: { kind: 'file', name: 'lezione_prova.wav', ext: 'wav' },
      segments: segs, word_count: 12, subject, tags: [tag],
    };
    if (speaker) {
      session.diarization = { done: true, speaker_count: 2, segments: 2, model: 'test', speakers: [
        { speaker: 0, label: 'Interlocutore 1', segments: 1, seconds: 0.95 },
        { speaker: 1, label: 'Interlocutore 2', segments: 1, seconds: 0.85 },
      ] };
    }
    fs.writeFileSync(path.join(dir, 'session.json'), JSON.stringify(session), 'utf8');
    return session;
  };
  const a = crypto.randomUUID(), b = crypto.randomUUID();
  make(a, 'Lezione di prova — organizzazione', '2026-12-19T09:00:00+01:00', true, 'cuore', 'Cardiologia');
  make(b, 'Seconda lezione — stato e filtri', '2026-12-18T09:00:00+01:00', false, 'storia', 'Storia');
  return { a, b };
}

(async () => {
  const ids = seed();
  const browser = await pw.chromium.connectOverCDP('http://127.0.0.1:9222');
  const ctx = browser.contexts()[0];
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1440, height: 940 });
  const errors = [];
  page.on('pageerror', (e) => { errors.push('pageerror: ' + e.message); console.log('PAGEERROR', e.message); });
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.log('CONSOLE ERROR', m.text().slice(0, 300)); } });

  console.log('0. Libreria con filtri stato/gruppo');
  await page.goto(BASE + '/#/library', { waitUntil: 'networkidle' });
  await page.waitForSelector('.lib-card');
  assert((await page.locator('.lib-card').count()) === 2, 'due sbobine di prova in Libreria');
  assert(await page.locator('#libStatus').count() === 1, 'filtro Stato presente');
  assert(await page.locator('#libGroupFilter').count() === 1, 'filtro Gruppo presente');
  assert(await page.locator('#btnManageGroups').count() === 1, 'pulsante Gestisci gruppi presente');
  assert((await page.locator('.listen-pill').count()) === 2, 'ogni card ha lo stato di ascolto');
  assert((await page.locator('.listen-pill').allInnerTexts()).every((t) => t.trim() === 'Da ascoltare'), 'stato iniziale Da ascoltare');

  console.log('1. Crea un gruppo dalla Libreria');
  await page.click('#btnManageGroups');
  await page.waitForSelector('.modal-groups');
  await page.fill('#newGroupName', 'Gruppo Cuore');
  await setColor(page, '#newGroupColor', '#3f7d63');
  await page.screenshot({ path: path.join(SHOTS, '30-gruppi-libreria.png') });
  await page.click('#btnNewGroup');
  await page.waitForFunction(() => document.querySelector('.modal-groups .group-name-input')?.value === 'Gruppo Cuore');
  const groups = (await apiGet('/api/groups')).groups;
  assert(groups.length === 1 && groups[0].name === 'Gruppo Cuore' && groups[0].color === '#3f7d63', 'gruppo creato e salvato con nome/colore');
  const gid = groups[0].id;
  await page.click('#groupsClose');
  await page.waitForFunction(() => !document.querySelector('.modal-groups'));
  await page.waitForFunction((id) => document.querySelector('#libGroupFilter') && [...document.querySelectorAll('#libGroupFilter option')].some((o) => o.value === id), gid);

  console.log('2. Modale organizzazione: stato, colore, gruppo, materia/tag');
  await page.locator('.lib-card').filter({ hasText: 'Lezione di prova — organizzazione' }).click();
  await page.waitForSelector('#sessionTitle');
  await page.click('#btnEditOrg');
  await page.waitForSelector('.modal-org');
  await page.fill('#orgSubject', 'Cardiologia');
  await page.fill('#orgTags', 'cuore, esame, v1.9');
  await page.selectOption('#orgStatus', 'listened');
  await page.click('[data-org-color="#4b6cb7"]');
  await page.check('.org-group-checkbox');
  await page.screenshot({ path: path.join(SHOTS, '31-organizza-sbobina.png') });
  await page.click('#orgSave');
  await page.waitForFunction(() => !document.querySelector('.modal-org'));
  await page.waitForFunction(() => (document.querySelector('#sessionOrg')?.innerText || '').includes('Ascoltato'));
  const orgText = await page.locator('#sessionOrg').innerText();
  assert(orgText.includes('Ascoltato') && orgText.includes('Gruppo Cuore'), 'stato e gruppo visibili nella sessione');
  let sess = await apiGet('/api/sessions/' + ids.a);
  assert(sess.color === '#4b6cb7' && sess.listen_status === 'listened' && sess.group_ids.includes(gid), 'colore, stato e gruppo salvati sul server');
  assert(sess.subject === 'Cardiologia' && sess.tags.includes('esame'), 'materia e tag ancora salvati');

  console.log('3. Nomi e colori degli interlocutori');
  await page.waitForSelector('#btnEditSpeakers');
  await page.click('#btnEditSpeakers');
  await page.waitForSelector('.modal-speakers');
  const rows = page.locator('.speaker-edit-row');
  assert((await rows.count()) === 2, 'editor con due interlocutori');
  await rows.nth(0).locator('.speaker-name-input').fill('Docente');
  await rows.nth(1).locator('.speaker-name-input').fill('Studenti');
  await setColor(page, '.speaker-edit-row:nth-child(1) .speaker-color-input', '#a95b8b');
  await setColor(page, '.speaker-edit-row:nth-child(2) .speaker-color-input', '#3d8b9d');
  await page.screenshot({ path: path.join(SHOTS, '32-modifica-interlocutori.png') });
  await page.click('#speakersSave');
  await page.waitForFunction(() => !document.querySelector('.modal-speakers'));
  await page.waitForFunction(() => [...document.querySelectorAll('.speaker-chip')].some((e) => e.innerText === 'Docente'));
  const chips = await page.locator('.speaker-chip').allInnerTexts();
  assert(chips.includes('Docente') && chips.includes('Studenti'), 'chip rinominati Docente/Studenti');
  const chipStyle = await page.locator('.speaker-chip').first().getAttribute('style');
  assert(chipStyle.includes('#a95b8b') || chipStyle.includes('rgb(169, 91, 139)'), 'colore del chip applicato');
  sess = await apiGet('/api/sessions/' + ids.a);
  assert(sess.speaker_names['0'] === 'Docente' && sess.speaker_names['1'] === 'Studenti', 'nomi interlocutori salvati');
  assert(sess.speaker_colors['0'] === '#a95b8b' && sess.speaker_colors['1'] === '#3d8b9d', 'colori interlocutori salvati');

  console.log('4. Libreria: pallino colore, stato, filtri, raggruppa per gruppo');
  await page.goto(BASE + '/#/library', { waitUntil: 'networkidle' });
  await page.waitForSelector('.lib-card');
  const card = page.locator('.lib-card').filter({ hasText: 'Lezione di prova — organizzazione' });
  assert((await card.locator('.lib-color-dot').count()) === 1, 'pallino del colore colore nella card');
  assert((await card.innerText()).includes('Gruppo Cuore') && (await card.innerText()).includes('Ascoltato'), 'card con gruppo e stato');
  await page.selectOption('#libStatus', 'listened');
  await page.waitForTimeout(150);
  assert((await page.locator('.lib-card').count()) === 1 && (await page.locator('.lib-card').innerText()).includes('Lezione di prova'), 'filtro Stato filtrato');
  await page.selectOption('#libStatus', '');
  await page.selectOption('#libGroupFilter', gid);
  await page.waitForTimeout(150);
  assert((await page.locator('.lib-card').count()) === 1 && (await page.locator('.lib-card').innerText()).includes('Lezione di prova'), 'filtro Gruppo filtrato');
  await page.selectOption('#libGroupFilter', '');
  await page.click('#libGroupByGroup');
  await page.waitForSelector('.lib-group-by-group');
  const gh = await page.locator('.lib-group-by-group .lib-group-head h3').allInnerTexts();
  assert(gh.some((x) => x.includes('Gruppo Cuore')) && gh.some((x) => x.includes('Senza gruppo')), 'raggruppamento per gruppo con Gruppo Cuore e Senza gruppo');
  await page.evaluate(() => document.querySelector('#main').scrollTop = 0);
  await page.screenshot({ path: path.join(SHOTS, '33-libreria-gruppi-colori.png') });
  await page.click('#libGroupByGroup');
  await page.waitForTimeout(120);

  console.log('5. Toggle rapido stato di ascolto');
  await page.locator('.lib-card').filter({ hasText: 'Lezione di prova — organizzazione' }).locator('[data-listen-toggle]').click();
  await page.waitForFunction(() => {
    const c = Array.from(document.querySelectorAll('.lib-card')).find((x) => x.innerText.includes('Lezione di prova'));
    return !!(c && (c.querySelector('[data-listen-toggle]')?.innerText || '').includes('Da ascoltare'));
  });
  sess = await apiGet('/api/sessions/' + ids.a);
  assert(sess.listen_status === 'to_listen', 'toggle rapido porta lo stato a Da ascoltare');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.lib-card');
  assert((await apiGet('/api/sessions/' + ids.a)).speaker_names['0'] === 'Docente', 'nomi persistono dopo reload');
  assert(errors.length === 0, 'nessun errore console/page');
  console.log('UI ORGANIZATION FLOW: OK');
  await page.close();
  await browser.close();
  process.exit(0);
})().catch((e) => { console.error('FATAL', e.stack || e); process.exit(1); });
