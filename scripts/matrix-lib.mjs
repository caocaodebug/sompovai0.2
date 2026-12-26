// Screenshot matrix helper, used through the preview Playwright tool.
// Captures every page in one language/theme/viewport combination.
import fs from 'node:fs/promises';
import path from 'node:path';

const OUT_DIR = '/workspace/chats/52ecb69d43e6fee9a6fee229/screenshots/matrix';
const BK = 'sanctuary.v2';
const EXAM_FIXTURE = await fs.readFile('/workspace/chats/52ecb69d43e6fee9a6fee229/scripts/exam-fixture.json', 'utf8');

function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function seedState(lang, theme) {
  const today = dayKey();
  const now = Date.now();
  return {
    prefs: { lang, theme, fontSize: 'md', mist: 70, wind: 1, chimes: false, motion: 'reduced', glass: true },
    profile: { name: 'Sophea', school: 'Bak Touk High School', stream: 'science', targetGrade: 'B', goal: 120, avatar: 0 },
    studied: ['math-1', 'math-2', 'math-3', 'math-4', 'phys-1', 'phys-9', 'chem-4', 'chem-6', 'bio-1', 'bio-2', 'khmer-1', 'english-1'],
    personalFormulas: [{
      id: 'pf-seed-1', subject: 'physics', lessonId: 'phys-4',
      title: { en: 'Wave speed relation', km: 'ទំនាក់ទំនងល្បឿនរលក' },
      plain: 'v = f λ', latex: 'v = f\\lambda',
      meaning: { en: 'Wave speed equals frequency times wavelength.', km: 'ល្បឿនរលកស្មើនឹងប្រេកង់គុណនឹងប្រវែងរលក។' },
      how: 'Use SI units: m/s, Hz and m.', vars: [['v', 'Wave speed', 'm/s'], ['f', 'Frequency', 'Hz'], ['λ', 'Wavelength', 'm']],
      source: 'Personal notes. Not verified by the curriculum desk.', createdAt: now - 86400000,
    }],
    examResults: [
      { id: 'ex-seed-1', subject: 'math', score: 97.5, total: 125, percent: 78, grade: 'C', minutes: 140, at: now - 2 * 86400000, essay: null, feedback: 'Above target. Review the missed stages before the next paper.' },
      { id: 'ex-seed-2', subject: 'chem', score: 60, total: 75, percent: 80, grade: 'B', minutes: 90, at: now - 86400000, essay: null, feedback: 'You met your target grade. Review the missed stages before the next paper.' },
    ],
    history: [{
      id: 'h-seed-1', problem: 'Find the complex roots of z² − 6z + 13 = 0.', subject: 'math',
      topic: { en: 'Quadratic equation with complex roots', km: 'សមីការដឺក្រេទី២ មានឫសកុំផ្លិច' },
      steps: [{ title: { en: 'Identify the coefficients', km: 'កំណត់មេគុណ' }, detail: { en: 'a = 1, b = −6, c = 13.', km: 'a = 1, b = −6, c = 13។' } }],
      answer: 'z = 3 ± 2i', answerLatex: 'z = 3 \\pm 2i', note: { en: 'Solved by the built-in exact solver. Check the steps before you trust the result.', km: 'ដោះស្រាយដោយម៉ាស៊ីនគណនាជាក់លាក់ក្នុងប្រព័ន្ធ។ សូមពិនិត្យជំហានមុនពេលទុកចិត្ត។' },
      engineLabel: 'Built-in exact solver', at: now - 3600000,
    }],
    bookmarks: [{ subject: 'math', lessonId: 'math-1', slide: 0, slideTitle: 'Complex numbers', at: now - 86400000 }, null, null, null],
    focusNote: 'Finish the complex numbers practice set before dinner.',
    streak: { activeSeconds: 5400, focusSeconds: 2700, lastDay: today, records: { [today]: { seconds: 1800, present: true, scheduled: true } }, streak: 6, best: 9, awardedDay: today },
    mottoIndex: 0,
    waitlist: [],
  };
}

export async function captureCombo(page, { lang, theme, viewport }) {
  const started = Date.now();
  const width = viewport === 'desktop' ? 1440 : 390;
  const height = viewport === 'desktop' ? 1000 : 844;
  const suffix = `${lang}-${theme}-${viewport}`;
  const files = [];
  const consoleErrors = [];
  const pageErrors = [];
  const notes = {};
  const progress = async (msg) => { await fs.appendFile('/workspace/chats/52ecb69d43e6fee9a6fee229/screenshots/matrix/progress.log', `${new Date().toISOString()} [${suffix}] ${msg}\n`).catch(() => {}); };
  const onConsole = (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200)); };
  const onPageError = (e) => pageErrors.push(String(e.message || e).slice(0, 200));
  page.on('console', onConsole);
  page.on('pageerror', onPageError);
  try {
    await fs.mkdir(OUT_DIR, { recursive: true });
    await progress('start');
    await page.unroute('**/api/exam').catch(() => {});
    await page.route('**/api/exam', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: EXAM_FIXTURE }));
    await page.setViewportSize({ width, height });

    const hideToast = async () => {
      await page.waitForSelector('.toast', { state: 'detached', timeout: 3200 }).catch(() => {});
    };
    const shot = async (view, fullPage = true) => {
      await hideToast();
      await page.waitForTimeout(180);
      const file = path.join(OUT_DIR, `${view}__${suffix}.png`);
      await progress(`shooting ${view}`);
      await page.screenshot({ path: file, fullPage, timeout: 25000 });
      const st = await fs.stat(file);
      files.push({ view, bytes: st.size });
      await progress(`shot ${view}`);
    };
    const dock = async (i) => {
      await page.locator('.dock-item').nth(i).click();
      await page.waitForTimeout(280);
    };
    const loadSeeded = async () => {
      const seed = seedState(lang, theme);
      await progress('seeding');
      await page.evaluate(([k, s]) => {
        localStorage.clear();
        localStorage.setItem(k, JSON.stringify(s));
      }, [BK, seed]);
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 20000 });
      await progress('reloaded');
      await page.waitForSelector('.boot, .titlemenu, .recovery', { timeout: 15000 });
      await progress('first selector');
      if (await page.locator('.boot').count()) {
        await page.locator('.boot').click({ position: { x: 6, y: 6 }, timeout: 5000 });
      }
      await page.waitForSelector('.titlemenu', { timeout: 15000 });
      await page.waitForTimeout(420);
      await progress('seeded ready');
    };

    // 1. Title menu
    await loadSeeded();
    await shot('titlemenu', false);
    await page.locator('.titlemenu-strip .btn-icon').click();
    await page.waitForSelector('.titlemenu', { state: 'detached', timeout: 5000 });

    // 2. Dashboard
    await page.waitForSelector('.dash-grid', { timeout: 10000 });
    await shot('dashboard');

    // 3. Schedule
    await dock(1);
    await page.waitForSelector('.week-grid', { timeout: 10000 });
    await shot('schedule');

    // 4-6. Study: subjects -> lessons -> reader
    await dock(2);
    await page.waitForSelector('.subject-grid', { timeout: 10000 });
    await shot('study-subjects');
    await page.locator('.subject-grid .subject-card').first().click();
    await page.waitForSelector('.lesson-grid', { timeout: 10000 });
    await page.waitForTimeout(260);
    await shot('study-lessons');
    await page.locator('.lesson-grid .lesson-card button').first().click();
    await page.waitForSelector('.fcard', { timeout: 10000 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot('study-reader');

    // 7. Video classroom (subject selected)
    await dock(3);
    await page.waitForSelector('.subject-grid', { timeout: 10000 });
    await page.locator('.subject-grid .subject-card').first().click();
    await page.waitForSelector('.player-frame', { timeout: 10000 });
    await page.waitForSelector('.empty-state, .player-frame iframe', { timeout: 12000 }).catch(() => {});
    await page.waitForTimeout(350);
    notes.videoSource = await page.evaluate(() => (document.querySelector('.empty-state')?.innerText || '').slice(0, 120));
    await shot('video');

    // 8. Exercise helper (solved sample)
    await dock(4);
    await page.waitForSelector('textarea', { timeout: 10000 });
    await page.locator('.preset-row .chip').first().click();
    await page.locator('.ex-grid section').first().locator('.btn-accent').click();
    await page.waitForSelector('.step-card', { timeout: 12000 });
    await shot('exercise');

    // 9-11. Exam: setup -> lessons -> paper
    await dock(5);
    await page.waitForSelector('.subject-tiles', { timeout: 10000 });
    await shot('exam-setup');
    await page.locator('.tile-btn').first().click();
    await page.locator('.page-head .btn-primary').click();
    await page.waitForSelector('.prog-grid', { timeout: 10000 });
    await shot('exam-lessons');
    const tGen = Date.now();
    await page.locator('.page-head .btn-accent').click();
    await page.waitForSelector('.paper', { timeout: 85000 });
    notes.examGenerateMs = Date.now() - tGen;
    notes.examEngine = await page.evaluate(() => Array.from(document.querySelectorAll('.paper-toolbar .chip')).map((c) => c.innerText.trim()).slice(0, 5).join(' | '));
    await page.waitForTimeout(350);
    await shot('exam-paper');

    // 12. Progress
    await dock(6);
    await page.waitForSelector('.mastery-hero', { timeout: 10000 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot('progress');

    // 13-17. Scholarship tabs
    await page.locator('.footer .link-btn').nth(2).click();
    await page.waitForSelector('.tabstrip', { timeout: 10000 });
    await shot('scholarship-overview');
    const tabs = ['programs', 'roadmap', 'prep', 'tracker'];
    for (let i = 0; i < tabs.length; i++) {
      await page.locator('.tabstrip [role="tab"]').nth(i + 1).click();
      await page.waitForTimeout(280);
      await page.evaluate(() => window.scrollTo(0, 0));
      await shot(`scholarship-${tabs[i]}`);
    }

    await progress('scholarship done');
    // 18-19. Focus room + formula compass via title menu -> features
    const openFeatures = async () => {
      await page.locator('.brand').click();
      await page.waitForTimeout(250);
      if (!(await page.locator('.titlemenu').count())) {
        await page.locator('.brand').click();
        await page.waitForSelector('.titlemenu', { timeout: 5000 });
      }
      await page.locator('.titlemenu .menu-btn').nth(2).click();
      await page.waitForSelector('.feature-list', { timeout: 5000 });
    };
    await progress('overlays start');
    await openFeatures();
    await page.locator('.feature-ribbon').nth(4).click();
    await page.waitForSelector('.drawer', { timeout: 5000 });
    await page.waitForTimeout(320);
    await shot('overlay-focus', false);
    await page.keyboard.press('Escape');
    await page.waitForSelector('.drawer', { state: 'detached', timeout: 5000 });
    await openFeatures();
    await page.locator('.feature-ribbon').nth(5).click();
    await page.waitForSelector('.drawer', { timeout: 5000 });
    await page.waitForTimeout(320);
    await shot('overlay-compass', false);
    await page.keyboard.press('Escape');
    await page.waitForSelector('.drawer', { state: 'detached', timeout: 5000 });

    // 20. Settings
    await page.locator('.footer .link-btn').nth(5).click();
    await page.waitForSelector('.modal.sheet', { timeout: 5000 });
    await page.waitForTimeout(320);
    await shot('overlay-settings', false);
    await page.keyboard.press('Escape');
    await page.waitForSelector('.modal.sheet', { state: 'detached', timeout: 5000 });

    // 21. Sign in
    await page.locator('button.avatar-wrap').click();
    await page.waitForSelector('.overlay .modal', { timeout: 5000 });
    await page.waitForTimeout(280);
    await shot('overlay-signin', false);
    await page.locator('.overlay .modal .btn-icon').first().click();
    await page.waitForSelector('.overlay', { state: 'detached', timeout: 5000 });

    // 22. Waitlist
    await page.locator('.footer .link-btn').nth(4).click();
    await page.waitForSelector('#waitlist-title', { timeout: 5000 });
    await page.waitForTimeout(280);
    await shot('overlay-waitlist', false);
    await page.keyboard.press('Escape');
    await page.waitForSelector('#waitlist-title', { state: 'detached', timeout: 5000 });

    await progress('overlays done, recovery start');
    // 23. Recovery: unreadable saved data (backup + recovery screen)
    // Use an init script so the streak ticker cannot overwrite the corrupt value before the reload reads it.
    await page.evaluate(() => sessionStorage.setItem('__forceBroken', '1'));
    await page.addInitScript((k) => {
      if (sessionStorage.getItem('__forceBroken') === '1') {
        sessionStorage.removeItem('__forceBroken');
        localStorage.setItem(k, '{broken json');
      }
    }, BK);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.recovery', { timeout: 10000 });
    notes.storageRecoveryText = (await page.locator('.recovery').innerText()).slice(0, 180);
    await page.waitForTimeout(250);
    await shot('recovery', false);
    const backupKeys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('sanctuary.v2.backup.')));
    notes.backupCreated = backupKeys.length;
    await page.locator('.recovery .btn-primary').click();
    await page.waitForSelector('.boot, .titlemenu, .dash-grid', { timeout: 10000 });
    notes.storageRecoveryContinued = await page.evaluate(() => !document.querySelector('.recovery'));

    await progress('storage recovery done, crash recovery start');
    // 24. Recovery: simulated render crash caught by the error boundary
    const crashUrl = '**/src/content/Dashboard.jsx*';
    const crashRoute = async (route) => {
      const resp = await route.fetch();
      let body = await resp.text();
      body = body.replace(/export default function Dashboard\(([^)]*)\)\s*\{/, 'export default function Dashboard($1) {\n  throw new Error("Verification crash: simulated render failure");');
      await route.fulfill({ response: resp, body, headers: { ...resp.headers(), 'content-type': 'text/javascript', 'cache-control': 'no-store' } });
    };
    await page.route(crashUrl, crashRoute);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.recovery', { timeout: 10000 });
    notes.crashRecoveryText = (await page.locator('.recovery').innerText()).slice(0, 220);
    await page.waitForTimeout(250);
    await shot('recovery-crash', false);
    await page.unroute(crashUrl);
    await page.unroute('**/api/exam');

    // Restore a clean default state after the crash test.
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.boot, .titlemenu', { timeout: 10000 });

    return { combo: suffix, seconds: Math.round((Date.now() - started) / 1000), shots: files.length, bytes: files.reduce((n, f) => n + f.bytes, 0), notes, consoleErrors: [...new Set(consoleErrors)].slice(0, 10), pageErrors: pageErrors.slice(0, 5), views: files.map((f) => f.view) };
  } finally {
    page.off('console', onConsole);
    page.off('pageerror', onPageError);
  }
}
