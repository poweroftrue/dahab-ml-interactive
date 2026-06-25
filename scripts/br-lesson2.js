// Deeper Brilliant lesson crawler: answers inline MC / number questions to get past gates.
// Usage: node scripts/br-lesson2.js <url> <tag> [maxSteps]
const { chromium } = require('playwright');
const fs = require('fs');
const COOKIES = fs.readFileSync('/tmp/br-cookie.txt', 'utf8').trim().split('\n')
  .map(l => { const i = l.indexOf('='); return { name: l.slice(0, i).trim(), value: l.slice(i + 1).trim(), domain: '.brilliant.org', path: '/', secure: true }; });
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

(async () => {
  const url = process.argv[2]; const tag = process.argv[3] || 'lesson';
  const maxSteps = parseInt(process.argv[4] || '18', 10);
  let browser;
  try { browser = await chromium.launch({ channel: 'chrome', headless: true }); }
  catch (e) { browser = await chromium.launch({ headless: true }); }
  const ctx = await browser.newContext({ userAgent: UA, viewport: { width: 1180, height: 940 }, locale: 'en-US', deviceScaleFactor: 2 });
  await ctx.addCookies(COOKIES);
  const page = await ctx.newPage();
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(4000);
  fs.mkdirSync('brilliant', { recursive: true });

  const steps = []; let prevText = ''; let sameCount = 0; let saved = 0;
  for (let i = 0; i < maxSteps; i++) {
    await page.waitForTimeout(1200);
    const text = await page.evaluate(() => { const m = document.querySelector('main') || document.body; return m.innerText.replace(/\n{2,}/g, '\n').trim().slice(0, 1000); });
    if (text === prevText) { sameCount++; } else { sameCount = 0; await page.screenshot({ path: `brilliant/${tag}-${String(saved).padStart(2, '0')}.png` }); steps.push(text); saved++; }
    prevText = text;

    const act = await page.evaluate((attempt) => {
      const vis = el => el && el.offsetParent !== null && getComputedStyle(el).visibility !== 'hidden';
      const all = [...document.querySelectorAll('button,[role="button"],[role="radio"],[role="checkbox"]')].filter(vis);
      const txt = el => (el.innerText || '').trim();
      const nav = /^(continue|next|got it|i'?m ready|start|tap to continue|finish|done|claim|reveal|show answer)$/i;
      // 1) advance if possible
      const go = all.find(b => nav.test(txt(b)) && !b.disabled);
      if (go) { go.click(); return 'go:' + txt(go).slice(0, 14); }
      // 2) is there a Check gate?
      const check = all.find(b => /^check$/i.test(txt(b)));
      if (check) {
        // answer options = clickable items that aren't nav/check, short-ish, in content area
        const opts = all.filter(b => !nav.test(txt(b)) && !/^check$/i.test(txt(b)) && b.getBoundingClientRect().top > 250);
        if (opts.length) { const pick = opts[attempt % opts.length]; pick.click(); return 'opt:' + txt(pick).slice(0, 22); }
      }
      // 3) free-text / number input
      const inp = [...document.querySelectorAll('input[type="text"],input[type="number"],input:not([type])')].find(vis);
      if (inp) { const t = (document.body.innerText.match(/dimension|pixel/i)) ? '784' : '2'; inp.focus(); inp.value = ''; return 'input:' + t; }
      // 4) anything at the bottom
      const bottom = all.filter(b => b.getBoundingClientRect().top > innerHeight * 0.6 && !b.disabled).pop();
      if (bottom) { bottom.click(); return 'bottom:' + txt(bottom).slice(0, 14); }
      return 'none';
    }, sameCount);

    if (act.startsWith('input:')) { await page.keyboard.type(act.slice(6)); await page.waitForTimeout(300);
      await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /^check$/i.test((x.innerText || '').trim())); if (b) b.click(); }); }
    if (act === 'none' && sameCount >= 3) break;
  }
  console.log(`=== ${tag}: ${steps.length} unique slides ===`);
  steps.forEach((t, i) => console.log(`\n--- ${i} ---\n${t}`));
  await browser.close();
})();
