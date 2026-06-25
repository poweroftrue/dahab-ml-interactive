const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport:{width:1120,height:900}, deviceScaleFactor:2 });
  await p.goto('http://localhost:8420', { waitUntil:'networkidle' }); await p.waitForTimeout(700);
  await p.screenshot({ path: 'shots/default-arabic-home.png' });
  await b.close();
})();
