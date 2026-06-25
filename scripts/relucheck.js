const { chromium } = require('playwright');

(async () => {
  const errors = [];
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1100, height: 1500 } });
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));

  await page.goto('http://127.0.0.1:8420/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.App && window.NN);

  // lesson 2 (neuron), step #3 = "why nonlinearity"
  await page.evaluate(() => window.App.openLesson(2, 3));
  await page.waitForTimeout(500);

  const lede = await page.$eval('.lede', e => e.textContent.trim());
  const para = await page.$eval('.step-p', e => e.textContent.trim());
  const q = await page.$eval('.quiz-opts', () => document.querySelector('h2,.lede') && true).catch(() => null);
  const opts = await page.$$eval('.opt', els => els.map(e => e.textContent.replace(/\s+/g, ' ').trim()));
  console.log('LEDE:', lede);
  console.log('PARA:', para);
  console.log('OPTIONS:', JSON.stringify(opts, null, 0));

  await page.screenshot({ path: 'shots/verify-relu.png' });

  // click the correct option (Arabic: تمامًا بقدر طبقةٍ واحدة)
  const clicked = await page.evaluate(() => {
    const want = 'تمامًا بقدر';
    const el = [...document.querySelectorAll('.opt')].find(o => o.textContent.includes(want));
    if (!el) return false; el.click(); return true;
  });
  await page.waitForTimeout(500);
  const correctMarked = await page.$$eval('.opt.correct', els => els.map(e => e.textContent.replace(/\s+/g, ' ').trim()));
  console.log('clicked correct option:', clicked, '| marked .correct:', JSON.stringify(correctMarked));
  await page.screenshot({ path: 'shots/verify-relu-answered.png' });

  console.log('CONSOLE ERRORS:', errors.length, JSON.stringify(errors.slice(0, 6)));
  await browser.close();
})();
