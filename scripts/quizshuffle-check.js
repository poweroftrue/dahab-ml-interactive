const { chromium } = require('playwright');
const C1 = ['intro', 'pixels', 'neuron', 'network', 'training', 'draw', 'recap'];

(async () => {
  const errors = [];
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1000, height: 1400 } });
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  await page.goto('http://127.0.0.1:8420/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.App && window.LM);
  // unlock everything so we can open any lesson
  await page.evaluate((c1) => localStorage.setItem('hwml.v2', JSON.stringify({ xp: 9, completed: c1, lang: 'ar', langSet: true })), C1);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.App && window.LM);

  // find correct option's rendered index by clicking in order until one turns .correct
  async function correctIndex() {
    const opts = await page.$$('.quiz-opts .opt');
    for (let i = 0; i < opts.length; i++) {
      await opts[i].click(); await page.waitForTimeout(60);
      if (await opts[i].evaluate(e => e.classList.contains('correct'))) return { idx: i, n: opts.length };
    }
    return { idx: -1, n: opts.length };
  }

  // quiz steps: course1 recap (idx6,last step) + several course2 (each lesson step 1)
  const targets = [
    { idx: 7, step: 1, label: 'C2 intro' },
    { idx: 8, step: 1, label: 'C2 predict' },
    { idx: 12, step: 1, label: 'C2 temp' },
    { idx: 13, step: 1, label: 'C2 lab' },
  ];
  for (const tg of targets) {
    const hits = [];
    for (let r = 0; r < 12; r++) {
      await page.evaluate(a => window.App.openLesson(a.idx, a.step), tg);
      await page.waitForTimeout(140);
      const c = await correctIndex();
      hits.push(c.idx);
    }
    const dist = {}; hits.forEach(i => dist[i] = (dist[i] || 0) + 1);
    console.log(`${tg.label} (idx ${tg.idx}): correct-position over 12 renders → ${JSON.stringify(dist)}  raw=[${hits.join(',')}]`);
  }
  console.log('CONSOLE ERRORS:', errors.length, JSON.stringify(errors.slice(0, 6)));
  await browser.close();
})();
