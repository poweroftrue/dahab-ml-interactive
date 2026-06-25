const { chromium } = require('playwright');
const DONE = ['intro', 'pixels', 'neuron', 'network', 'training', 'draw', 'recap', 'w-intro', 'w-predict', 'w-tokens', 'w-context', 'w-reading', 'w-temp', 'w-lab'];

(async () => {
  const errors = [];
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1100, height: 1700 } });
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  await page.goto('http://127.0.0.1:8420/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.App && window.RAG && window.RAG.ready);
  await page.evaluate((d) => localStorage.setItem('hwml.v2', JSON.stringify({ xp: 600, completed: d, lang: 'ar', langSet: true })), DONE);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.App && window.RAG);

  // rMap is global lesson index 16. Walk its 3 steps.
  for (const [lng, tag] of [['ar', 'ar'], ['en', 'en']]) {
    await page.evaluate(l => window.App.setLang(l), lng);
    for (let step = 0; step < 3; step++) {
      await page.evaluate(st => window.App.openLesson(16, st), step);
      await page.waitForTimeout(350);
      if (step === 1) { const c = await page.$('.widget .seed-chip'); if (c) { await c.click(); await page.waitForTimeout(200); } }
      const p = await page.evaluate(() => ({
        title: (document.querySelector('.card h2') || {}).textContent || '',
        conceptBars: document.querySelectorAll('.wbars .wbar').length,
        overlap: (document.querySelector('.overlap-val') || {}).textContent || '',
        emap: !!document.querySelector('.emap'),
      }));
      console.log(`[${tag}] step${step} "${p.title}" → conceptBars:${p.conceptBars} overlap:${p.overlap || '-'} emap:${p.emap}`);
      await page.screenshot({ path: `shots/rmap-${tag}-s${step}.png` });
    }
  }
  console.log('CONSOLE ERRORS:', errors.length, JSON.stringify(errors.slice(0, 6)));
  await browser.close();
})();
