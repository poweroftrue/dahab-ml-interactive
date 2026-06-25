/* Pull real computed design tokens from live sites via headless Chromium. */
const { chromium } = require('playwright');

async function grab(page, url) {
  await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 }).catch(()=>{});
  await page.waitForTimeout(2500);
  return await page.evaluate(() => {
    const out = { url: location.href, fonts: {}, samples: {}, palette: {} };
    const cs = el => getComputedStyle(el);
    const body = cs(document.body);
    out.samples.body = { font: body.fontFamily, bg: body.backgroundColor, color: body.color, size: body.fontSize };
    const pick = (sel, n=3) => Array.from(document.querySelectorAll(sel)).slice(0, n).map(el => {
      const c = cs(el);
      return { font: c.fontFamily, weight: c.fontWeight, ls: c.letterSpacing, color: c.color, bg: c.backgroundColor, size: c.fontSize, radius: c.borderRadius, border: c.borderColor };
    });
    out.samples.h1 = pick('h1', 2);
    out.samples.h2 = pick('h2', 2);
    out.samples.button = pick('button, a[class*="button"], [class*="btn"]', 5);
    out.samples.p = pick('p', 2);
    // frequency of colors across the page
    const bgFreq = {}, colFreq = {}, fontFreq = {}, radFreq = {};
    document.querySelectorAll('*').forEach(el => {
      const c = cs(el);
      const add = (m, k) => { if (k && k !== 'rgba(0, 0, 0, 0)' && k !== 'rgb(0, 0, 0)') m[k] = (m[k]||0)+1; };
      add(bgFreq, c.backgroundColor); add(colFreq, c.color);
      if (c.fontFamily) fontFreq[c.fontFamily] = (fontFreq[c.fontFamily]||0)+1;
      if (c.borderRadius && c.borderRadius !== '0px') radFreq[c.borderRadius] = (radFreq[c.borderRadius]||0)+1;
    });
    const top = (m, n=10) => Object.entries(m).sort((a,b)=>b[1]-a[1]).slice(0,n);
    out.palette.backgrounds = top(bgFreq);
    out.palette.textColors = top(colFreq);
    out.palette.fonts = top(fontFreq, 6);
    out.palette.radii = top(radFreq, 6);
    return out;
  });
}

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  for (const url of ['https://linear.app', 'https://brilliant.org']) {
    try {
      const d = await grab(p, url);
      console.log('\n================= ' + url + ' =================');
      console.log(JSON.stringify(d, null, 1));
    } catch (e) { console.log(url, 'ERROR', e.message); }
  }
  await b.close();
})();
