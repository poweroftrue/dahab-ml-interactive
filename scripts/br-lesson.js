// Step through a Brilliant interactive lesson: screenshot + capture text per slide.
// Usage: node scripts/br-lesson.js <url> <tag> [maxSteps]
const { chromium } = require('playwright');
const fs = require('fs');
const COOKIES = fs.readFileSync('/tmp/br-cookie.txt', 'utf8').trim().split('\n')
  .map(l => { const i = l.indexOf('='); return { name: l.slice(0, i).trim(), value: l.slice(i + 1).trim(), domain: '.brilliant.org', path: '/', secure: true }; });
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

(async () => {
  const url = process.argv[2];
  const tag = process.argv[3] || 'lesson';
  const maxSteps = parseInt(process.argv[4] || '22', 10);
  let browser;
  try { browser = await chromium.launch({ channel: 'chrome', headless: true }); }
  catch (e) { browser = await chromium.launch({ headless: true }); }
  const context = await browser.newContext({ userAgent: UA, viewport: { width: 1180, height: 940 }, locale: 'en-US', deviceScaleFactor: 2 });
  await context.addCookies(COOKIES);
  const page = await context.newPage();
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(4000);
  fs.mkdirSync('brilliant', { recursive: true });

  const steps = [];
  let stuck = 0;
  for (let i = 0; i < maxSteps; i++) {
    await page.waitForTimeout(1300);
    const text = await page.evaluate(() => {
      const m = document.querySelector('main') || document.body;
      return m.innerText.replace(/\n{2,}/g, '\n').trim().slice(0, 1100);
    });
    await page.screenshot({ path: `brilliant/${tag}-${String(i).padStart(2, '0')}.png` });
    steps.push(text);

    const result = await page.evaluate(() => {
      const vis = el => el && el.offsetParent !== null && !el.disabled && getComputedStyle(el).visibility !== 'hidden';
      const cands = [...document.querySelectorAll('button,[role="button"],a')].filter(vis);
      const byText = re => cands.find(b => re.test((b.innerText || '').trim()));
      // primary advance
      let btn = byText(/^(continue|next|got it|i'?m ready|start|tap to continue|finish|done|claim)$/i) || byText(/\b(continue|next)\b/i);
      if (btn) { btn.click(); return 'go:' + (btn.innerText || '').trim().slice(0, 18); }
      // need an answer first? click a plausible answer choice, then we'll Continue next loop
      const opt = cands.find(b => /(option|choice|answer|mc-|select)/i.test(b.className + ' ' + (b.getAttribute('data-test') || '')));
      if (opt) { opt.click(); return 'pick'; }
      // last resort: any prominent bottom button (skip promo/notify/upgrade)
      const bottom = cands.filter(b => b.getBoundingClientRect().top > innerHeight * 0.6 && !/notify|tutor|upgrade|plan|maybe later|remind/i.test((b.innerText || ''))).pop();
      if (bottom) { bottom.click(); return 'bottom:' + (bottom.innerText || '').trim().slice(0, 18); }
      return 'none';
    });
    if (result === 'none') { stuck++; if (stuck >= 2) break; } else { stuck = 0; }
  }
  console.log(`=== ${tag}: ${steps.length} slides — ${url} ===`);
  steps.forEach((t, i) => console.log(`\n----- slide ${i} -----\n${t}`));
  await browser.close();
})();
