const { chromium } = require('playwright');
const C1 = ['intro', 'pixels', 'neuron', 'network', 'training', 'draw', 'recap'];

(async () => {
  const errors = [];
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1100, height: 1700 } });
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  await page.goto('http://127.0.0.1:8420/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.App && window.LM && window.LM.ready);

  // sanity: 2 courses, 14 lessons, course2 at 7
  const meta = await page.evaluate(() => ({
    n: window.App.LESSONS.length,
    ids: window.App.LESSONS.map(l => l.id),
    courses: window.App.LESSONS.map(l => l.course),
  }));
  console.log('LESSONS:', meta.n, '| ids:', meta.ids.join(','));
  console.log('courses:', meta.courses.join(','));

  // --- HOME: fresh user → Course 2 should be locked ---
  const blocksFresh = await page.$$eval('.course-block', els => els.map(e => ({ locked: e.classList.contains('locked'), head: (e.querySelector('.course-title') || {}).textContent || '' })));
  console.log('HOME fresh course-blocks:', JSON.stringify(blocksFresh));
  await page.screenshot({ path: 'shots/c2-home-locked.png' });

  // --- unlock: mark Course 1 complete, reload ---
  await page.evaluate((c1) => {
    localStorage.setItem('hwml.v2', JSON.stringify({ xp: 240, streak: 3, best: 5, completed: c1, lang: 'ar', langSet: true }));
  }, C1);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.App && window.LM);
  const blocksUnlocked = await page.$$eval('.course-block', els => els.map(e => e.classList.contains('locked')));
  console.log('HOME after C1 done → course-block locked flags:', JSON.stringify(blocksUnlocked));
  await page.screenshot({ path: 'shots/c2-home-unlocked.png' });

  // --- walk each Course 2 lesson (global idx 7..13) in Arabic ---
  async function solveAndContinue() {
    const hasQuiz = await page.$('.quiz-opts');
    if (hasQuiz) {
      const opts = await page.$$('.quiz-opts .opt');
      for (const o of opts) { await o.click(); await page.waitForTimeout(120); if (await page.$('.opt.correct')) break; }
      await page.waitForTimeout(150);
    }
    const cont = await page.$('.card-foot .btn-primary:not([disabled])');
    if (cont) { await cont.click(); await page.waitForTimeout(300); return true; }
    return false;
  }

  for (let idx = 7; idx <= 13; idx++) {
    await page.evaluate(i => window.App.openLesson(i, 0), idx);
    await page.waitForTimeout(450);
    const title = await page.$eval('.card h2', e => e.textContent).catch(() => '(no title)');
    // widget sanity per lesson
    const probe = await page.evaluate(() => ({
      bars: document.querySelectorAll('.wbars .wbar').length,
      toks: document.querySelectorAll('.tok').length,
      sentence: (document.querySelector('.lm-sentence') || {}).textContent || '',
      slider: !!document.querySelector('.widget input[type=range]'),
      seeds: document.querySelectorAll('.seed-chip').length,
    }));
    console.log(`L${idx} "${title}" → bars:${probe.bars} toks:${probe.toks} slider:${probe.slider} seeds:${probe.seeds} sent:"${probe.sentence.slice(0,40)}"`);
    await page.screenshot({ path: `shots/c2-l${idx}.png` });
    // complete both steps
    let guard = 0;
    while (guard++ < 5) { if (!(await solveAndContinue())) break; if (await page.$('.landing, .lesson-complete, .complete')) break; }
  }

  // --- switch to English, spot-check intro + lab render ---
  await page.evaluate(() => window.App.setLang('en'));
  await page.waitForTimeout(300);
  for (const idx of [7, 8, 13]) {
    await page.evaluate(i => window.App.openLesson(i, 0), idx);
    await page.waitForTimeout(400);
    const en = await page.$eval('.card h2', e => e.textContent).catch(() => '');
    console.log(`EN L${idx} title: "${en}"`);
    await page.screenshot({ path: `shots/c2-en-l${idx}.png` });
  }

  console.log('CONSOLE ERRORS:', errors.length, JSON.stringify(errors.slice(0, 10)));
  await browser.close();
})();
