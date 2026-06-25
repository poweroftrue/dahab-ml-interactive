const { chromium } = require('playwright');

function greenCentroid() {
  const cv = document.querySelector('canvas[width="560"][height="200"]');
  if (!cv) return { error: 'no canvas' };
  const ctx = cv.getContext('2d');
  const { data, width } = ctx.getImageData(0, 0, cv.width, cv.height);
  let sx = 0, sw = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    if (g > 120 && r < 120 && b < 120) { sx += (i / 4) % width; sw++; }
  }
  if (!sw) return { found: false };
  const px = sx / sw;
  return { found: true, px: Math.round(px), xdata: +(((px - 280) / 112).toFixed(2)), pixels: sw };
}

(async () => {
  const errors = [];
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1100, height: 1700 } });
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));

  await page.goto('http://127.0.0.1:8420/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.App && window.NN);

  // --- Task 26: pixels lesson bullets render ---
  await page.evaluate(() => window.App.openLesson(1, 0));
  await page.waitForTimeout(400);
  const bullets = await page.$$eval('.step-list li', els => els.map(e => e.textContent.trim()));
  const paras = await page.$$('.step-p');
  console.log('PIXELS step-list items:', bullets.length, JSON.stringify(bullets));
  console.log('PIXELS step-p count:', paras.length);
  await page.screenshot({ path: 'shots/verify-pixels.png' });

  // --- Gradient descent: lesson 4, step 3 ---
  await page.evaluate(() => window.App.openLesson(4, 3));
  await page.waitForTimeout(3000);
  await page.screenshot({ path: 'shots/verify-gd-default.png' });

  async function setLR(v) {
    await page.evaluate((val) => {
      const r = [...document.querySelectorAll('input[type=range]')].find(x => x.max === '0.55');
      r.value = val; r.dispatchEvent(new Event('input', { bubbles: true }));
    }, v);
  }
  // measure: settle (let transient pass), then sample over time → spread tells us if it ever stops
  async function probe(v) {
    await setLR(v);
    await page.waitForTimeout(2000);                 // let the transient play out
    const s = [];
    for (let i = 0; i < 6; i++) { await page.waitForTimeout(260); s.push((await page.evaluate(greenCentroid)).xdata); }
    const spread = Math.max(...s) - Math.min(...s);
    const settled = spread < 0.4;
    return { lr: v, last: s[s.length - 1], spread: +spread.toFixed(2), settled };
  }

  const sweep = [];
  for (const v of ['0.08', '0.20', '0.30', '0.40', '0.50', '0.55']) sweep.push(await probe(v));
  for (const r of sweep) console.log(`  lr=${r.lr}  spread=${r.spread}  ${r.settled ? 'SETTLES at ' + r.last : 'NEVER SETTLES (bouncing)'}`);
  // screenshot at lr=0.50 (the user's value) caught mid-overshoot — ball up the side of the bowl, not at center
  await setLR('0.50');
  for (let i = 0; i < 120; i++) { const x = (await page.evaluate(greenCentroid)).xdata; if (Math.abs(x) > 1.3) break; await page.waitForTimeout(20); }
  await page.screenshot({ path: 'shots/verify-gd-high.png' });

  const lowSettles = sweep.find(r => r.lr === '0.08').settled;
  const userValBounces = !sweep.find(r => r.lr === '0.50').settled;   // the value from the user's screenshot
  console.log('VERDICT low-lr-settles:', lowSettles, '| lr=0.50-never-settles:', userValBounces);

  console.log('CONSOLE ERRORS:', errors.length, JSON.stringify(errors.slice(0, 8)));
  await browser.close();
})();
