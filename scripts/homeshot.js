const { chromium } = require('playwright');
(async () => {
  const errors = [];
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1100, height: 1400 } });
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  await page.goto('http://127.0.0.1:8420/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.App && window.NN);
  await page.waitForTimeout(800);
  const hasCap = await page.$('.demo-cap');
  const hasDemo = await page.$('.hero-demo');
  const capText = await page.evaluate(() => [...document.querySelectorAll('*')].some(e => /reading handwriting|يقرأ خطّ اليد/.test(e.textContent || '')));
  console.log('demo-cap present:', !!hasCap, '| hero-demo present:', !!hasDemo, '| caption text anywhere:', capText);
  await page.screenshot({ path: 'shots/verify-home.png' });
  console.log('CONSOLE ERRORS:', errors.length, JSON.stringify(errors.slice(0, 6)));
  await browser.close();
})();
