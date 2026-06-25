const { chromium } = require('playwright');
(async () => {
  const errors = [];
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1100, height: 1400 }, deviceScaleFactor: 2 });
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  p.on('pageerror', e => errors.push('PE:' + e.message));
  await p.goto('http://127.0.0.1:8420/', { waitUntil: 'networkidle' });
  await p.waitForFunction(() => window.App && window.NN && window.NN.ready);
  for (const lng of ['en', 'ar']) {
    await p.evaluate(l => window.App.setLang(l), lng);
    await p.evaluate(() => window.App.openLesson(1, 0)); // pixels lesson, step 0
    await p.waitForTimeout(500);
    const box = await p.evaluate(() => { const s = document.querySelector('.loupe-stage'); if (!s) return null; const r = s.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    if (box) {
      await p.mouse.move(box.x + box.w * 0.5, box.y + box.h * 0.42, { steps: 4 });
      await p.waitForTimeout(220);
      await p.mouse.move(box.x + box.w * 0.45, box.y + box.h * 0.5, { steps: 6 });
      await p.waitForTimeout(280);
    }
    const info = await p.evaluate(() => {
      const g = document.querySelector('.loupe-glass'); const r = document.querySelector('.loupe-read');
      return { loupe: !!document.querySelector('.loupe-stage'), glass: g ? getComputedStyle(g).display : 'none', read: (r ? r.textContent : '').replace(/\s+/g, ' ').trim() };
    });
    console.log(`[${lng}] loupe:${info.loupe} glass:${info.glass} read:"${info.read}"`);
    await p.screenshot({ path: `shots/loupe-${lng}.png` });
  }
  console.log('CONSOLE ERRORS:', errors.length, JSON.stringify(errors.slice(0, 5)));
  await b.close();
})();
