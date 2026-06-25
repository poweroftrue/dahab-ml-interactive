const { chromium } = require('playwright');
const C1 = ['intro', 'pixels', 'neuron', 'network', 'training', 'draw', 'recap'];
const C2 = ['w-intro', 'w-predict', 'w-tokens', 'w-context', 'w-reading', 'w-temp', 'w-lab'];

(async () => {
  const errors = [];
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1100, height: 1800 } });
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  await page.goto('http://127.0.0.1:8420/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.App && window.RAG && window.RAG.ready && window.EMBED_DATA);

  const meta = await page.evaluate(() => ({ n: window.App.LESSONS.length, ids: window.App.LESSONS.map(l => l.id), courses: [...new Set(window.App.LESSONS.map(l => l.course))] }));
  console.log('LESSONS:', meta.n, '| courses:', meta.courses.join(','));
  console.log('C3 ids:', meta.ids.slice(14).join(','));

  // fresh: 3 course blocks, course 3 locked
  const fresh = await page.$$eval('.course-block', els => els.map(e => ({ locked: e.classList.contains('locked'), title: (e.querySelector('.course-title') || {}).textContent || '' })));
  console.log('HOME fresh blocks:', JSON.stringify(fresh));

  // unlock through course 2
  await page.evaluate((done) => localStorage.setItem('hwml.v2', JSON.stringify({ xp: 500, streak: 4, best: 7, completed: done, lang: 'ar', langSet: true })), [...C1, ...C2]);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.App && window.RAG);
  const unlocked = await page.$$eval('.course-block', els => els.map(e => e.classList.contains('locked')));
  console.log('HOME after C1+C2 done → locked flags:', JSON.stringify(unlocked));
  await page.screenshot({ path: 'shots/c3-home.png' });

  async function solveAndContinue() {
    if (await page.$('.quiz-opts')) {
      const opts = await page.$$('.quiz-opts .opt');
      for (const o of opts) { await o.click(); await page.waitForTimeout(70); if (await page.$('.opt.correct')) break; }
      await page.waitForTimeout(120);
    }
    const cont = await page.$('.card-foot .btn-primary:not([disabled])');
    if (cont) { await cont.click(); await page.waitForTimeout(260); return true; }
    return false;
  }

  for (let idx = 14; idx <= 20; idx++) {
    await page.evaluate(i => window.App.openLesson(i, 0), idx);
    await page.waitForTimeout(420);
    // interact: if chips present, click first; if a primary widget button (Mona Lisa) present, click it
    const chip = await page.$('.widget .seed-chip');
    if (chip) { await chip.click(); await page.waitForTimeout(250); }
    const wbtn = await page.$('.widget .lm-controls .btn-primary');
    if (wbtn) { await wbtn.click(); await page.waitForTimeout(250); }
    const probe = await page.evaluate(() => ({
      title: (document.querySelector('.card h2') || {}).textContent || '',
      emap: !!document.querySelector('.emap'),
      notes: document.querySelectorAll('.note-row').length,
      answer: !!document.querySelector('.rag-answer'),
      warn: !!document.querySelector('.rag-answer.warn'),
      list: document.querySelectorAll('.step-list li').length,
    }));
    console.log(`L${idx} "${probe.title}" → emap:${probe.emap} notes:${probe.notes} answer:${probe.answer} warn:${probe.warn} list:${probe.list}`);
    await page.screenshot({ path: `shots/c3-l${idx}.png` });
    let g = 0; while (g++ < 5) { if (!(await solveAndContinue())) break; if (await page.$('.landing')) break; }
  }

  // English spot-check
  await page.evaluate(() => window.App.setLang('en'));
  await page.waitForTimeout(250);
  for (const idx of [14, 16, 18]) {
    await page.evaluate(i => window.App.openLesson(i, 0), idx);
    await page.waitForTimeout(350);
    console.log(`EN L${idx}: "${await page.$eval('.card h2', e => e.textContent).catch(() => '')}"`);
    await page.screenshot({ path: `shots/c3-en-l${idx}.png` });
  }

  console.log('CONSOLE ERRORS:', errors.length, JSON.stringify(errors.slice(0, 10)));
  await browser.close();
})();
