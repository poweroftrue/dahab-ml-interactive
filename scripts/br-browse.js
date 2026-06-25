// Authenticated competitive-research crawl of Brilliant's AI course (user's own account/cookie).
// Usage: node scripts/br-browse.js <url> <screenshot-name> [scrollSteps]
const { chromium } = require('playwright');
const fs = require('fs');

const COOKIES = fs.readFileSync('/tmp/br-cookie.txt', 'utf8').trim().split('\n')
  .map(line => { const i = line.indexOf('='); return { name: line.slice(0, i).trim(), value: line.slice(i + 1).trim(), domain: '.brilliant.org', path: '/', secure: true }; });

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

(async () => {
  const url = process.argv[2] || 'https://brilliant.org/home/';
  const name = process.argv[3] || 'home';
  let browser;
  try { browser = await chromium.launch({ channel: 'chrome', headless: true }); }
  catch (e) { browser = await chromium.launch({ headless: true }); }
  const context = await browser.newContext({ userAgent: UA, viewport: { width: 1280, height: 1000 }, locale: 'en-US', deviceScaleFactor: 2 });
  await context.addCookies(COOKIES);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  } catch (e) { console.log('GOTO ERROR:', e.message); }
  await page.waitForTimeout(4500);

  const info = await page.evaluate(() => {
    const loggedOut = /log in|sign up|get started free/i.test(document.body.innerText) && !/streak|your courses|continue/i.test(document.body.innerText);
    const links = [...document.querySelectorAll('a[href]')].map(a => ({ t: (a.innerText || '').trim().slice(0, 40), href: a.getAttribute('href') }))
      .filter(l => /course|learn|ai|neural|llm|chatbot|data|lesson|practice/i.test(l.href + ' ' + l.t));
    const uniq = []; const seen = new Set();
    for (const l of links) { if (l.href && !seen.has(l.href)) { seen.add(l.href); uniq.push(l); } }
    return { title: document.title, url: location.href, loggedOut, h: [...document.querySelectorAll('h1,h2,h3')].map(e => e.innerText.trim()).filter(Boolean).slice(0, 20), links: uniq.slice(0, 60), text: document.body.innerText.replace(/\n{2,}/g, '\n').slice(0, 1800) };
  });

  fs.mkdirSync('brilliant', { recursive: true });
  await page.screenshot({ path: `brilliant/${name}.png`, fullPage: true });
  console.log('TITLE:', info.title);
  console.log('URL  :', info.url);
  console.log('LOGGED-OUT?:', info.loggedOut, '| pageerrors:', errors.length);
  console.log('HEADINGS:', JSON.stringify(info.h));
  console.log('\nLINKS:'); info.links.forEach(l => console.log(`  [${l.t}] ${l.href}`));
  console.log('\nTEXT:\n' + info.text);
  await browser.close();
})();
