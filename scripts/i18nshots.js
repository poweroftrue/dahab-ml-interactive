const { chromium } = require('playwright');
const path = require('path');
const SHOTS = path.join(__dirname, '..', 'shots');
const AR = /[؀-ۿ]/;
(async () => {
  const b = await chromium.launch();
  const errs = [];
  // ---------- DESKTOP ----------
  const p = await b.newPage({ viewport: { width: 1120, height: 940 }, deviceScaleFactor: 2 });
  p.on('pageerror', e => errs.push('PAGEERROR: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE: ' + m.text()); });
  await p.goto('http://localhost:8420', { waitUntil: 'networkidle' });
  await p.waitForTimeout(500);

  console.log('initial dir:', await p.evaluate(() => document.documentElement.dir));
  console.log('EN hero is english:', !AR.test(await p.$eval('.hero h1', e => e.textContent)));
  await p.screenshot({ path: path.join(SHOTS, 'i18n-en-home.png') });

  // switch to Arabic
  await p.click('#lang-toggle'); await p.waitForTimeout(600);
  const dir = await p.evaluate(() => document.documentElement.dir);
  const lang = await p.evaluate(() => document.documentElement.lang);
  const heroAr = await p.$eval('.hero h1', e => e.textContent);
  console.log('after toggle -> dir:', dir, 'lang:', lang, 'hero arabic:', AR.test(heroAr));
  console.log('toggle label now:', await p.$eval('#lang-toggle', e => e.textContent));
  await p.screenshot({ path: path.join(SHOTS, 'i18n-ar-home.png') });

  // persistence across reload
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(400);
  console.log('after reload dir:', await p.evaluate(() => document.documentElement.dir), '(should be rtl)');

  // unlock all, open lessons in Arabic
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('hwml.v2')); s.completed = ['pixels','neuron','network','training','draw']; localStorage.setItem('hwml.v2', JSON.stringify(s)); });
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(400);

  const overflow = async (label) => {
    const o = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    console.log(`overflow ${label}: ${o.sw>o.cw+1?'OVERFLOW ✗ ('+o.sw+'>'+o.cw+')':'ok ✓'}`);
  };
  await overflow('ar-home');

  const nodes = await p.$$('.node.unlocked');
  // lesson 1 pixels (Arabic)
  await nodes[0].click(); await p.waitForTimeout(500);
  console.log('lesson1 title arabic:', AR.test(await p.$eval('.card h2', e => e.textContent)));
  await p.screenshot({ path: path.join(SHOTS, 'i18n-ar-pixels.png') }); await overflow('ar-pixels');

  // network lesson
  await p.click('.lesson-back'); await p.waitForTimeout(300);
  let n = await p.$$('.node.unlocked'); await n[2].click(); await p.waitForTimeout(400);
  await p.click('.chip:has-text("3")'); await p.waitForTimeout(1600);
  await p.screenshot({ path: path.join(SHOTS, 'i18n-ar-network.png') });
  console.log('network verdict arabic:', AR.test(await p.$eval('.net-stage ~ div, .widget', e => e.textContent).catch(()=>'')));

  // draw lesson — predict in Arabic
  await p.click('.lesson-back'); await p.waitForTimeout(300);
  n = await p.$$('.node.unlocked'); await n[4].click(); await p.waitForTimeout(500);
  const pad = await p.$('.draw-pad'); const box = await pad.boundingBox();
  const X=box.x,Y=box.y,W=box.width,H=box.height;
  await p.mouse.move(X+0.32*W,Y+0.24*H); await p.mouse.down();
  await p.mouse.move(X+0.62*W,Y+0.22*H,{steps:6}); await p.mouse.move(X+0.66*W,Y+0.4*H,{steps:6});
  await p.mouse.move(X+0.45*W,Y+0.5*H,{steps:6}); await p.mouse.move(X+0.66*W,Y+0.62*H,{steps:6});
  await p.mouse.move(X+0.6*W,Y+0.78*H,{steps:6}); await p.mouse.move(X+0.3*W,Y+0.78*H,{steps:6}); await p.mouse.up();
  await p.waitForTimeout(700);
  console.log('draw pred:', await p.$eval('.verdict .big', e => e.textContent), '| sub arabic:', AR.test(await p.$eval('.verdict .sub', e => e.textContent)));
  await p.screenshot({ path: path.join(SHOTS, 'i18n-ar-draw.png') }); await overflow('ar-draw');

  // switch back to English mid-lesson (smoothness)
  await p.click('#lang-toggle'); await p.waitForTimeout(500);
  console.log('switched back dir:', await p.evaluate(()=>document.documentElement.dir), '| draw title now english:', !AR.test(await p.$eval('.card h2', e=>e.textContent)));

  // ---------- MOBILE Arabic ----------
  const m = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  m.on('pageerror', e => errs.push('M-PAGEERROR: ' + e.message));
  await m.goto('http://localhost:8420', { waitUntil: 'networkidle' });
  await m.evaluate(() => { const s = JSON.parse(localStorage.getItem('hwml.v2')||'{}'); s.lang='ar'; s.completed=['pixels','neuron','network','training','draw']; localStorage.setItem('hwml.v2', JSON.stringify(s)); });
  await m.reload({ waitUntil: 'networkidle' }); await m.waitForTimeout(500);
  await m.screenshot({ path: path.join(SHOTS, 'i18n-ar-m-home.png') });
  const mo = await m.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  console.log('mobile ar-home overflow:', mo.sw>mo.cw+1?'OVERFLOW ✗':'ok ✓');
  const mn = await m.$$('.node.unlocked'); await mn[0].click(); await m.waitForTimeout(500);
  await m.screenshot({ path: path.join(SHOTS, 'i18n-ar-m-pixels.png') });
  const mo2 = await m.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  console.log('mobile ar-pixels overflow:', mo2.sw>mo2.cw+1?'OVERFLOW ✗':'ok ✓');

  console.log('\nerrors:', errs.length); errs.slice(0,20).forEach(e=>console.log('  '+e));
  await b.close();
  process.exit(errs.length ? 2 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(3); });
