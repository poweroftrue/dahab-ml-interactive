const { chromium } = require('playwright');
const AR = /[؀-ۿ]/;
(async () => {
  const b = await chromium.launch();
  const errs = [];
  // 1. Fresh visitor (clean storage)
  let p = await b.newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8420', { waitUntil: 'networkidle' }); await p.waitForTimeout(500);
  console.log('FRESH visitor   -> dir:', await p.evaluate(()=>document.documentElement.dir), '| hero arabic:', AR.test(await p.$eval('.hero h1', e=>e.textContent)), '| toggle:', await p.$eval('#lang-toggle', e=>e.textContent));
  // toggle to English, check persists
  await p.click('#lang-toggle'); await p.waitForTimeout(400);
  console.log('after toggle EN -> dir:', await p.evaluate(()=>document.documentElement.dir), '| langSet stored:', await p.evaluate(()=>{try{return JSON.parse(localStorage.getItem("hwml.v2")).langSet}catch(e){return null}}));
  await p.reload({ waitUntil:'networkidle' }); await p.waitForTimeout(400);
  console.log('EN persists     -> dir:', await p.evaluate(()=>document.documentElement.dir), '(should be ltr)');
  await p.close();

  // 2. Old save: lang=en but NO langSet (pre-change user) -> should default to Arabic
  p = await b.newPage();
  await p.goto('http://localhost:8420', { waitUntil: 'domcontentloaded' });
  await p.evaluate(()=>localStorage.setItem('hwml.v2', JSON.stringify({xp:50,completed:['pixels'],lang:'en'})));
  await p.reload({ waitUntil:'networkidle' }); await p.waitForTimeout(400);
  console.log('OLD en save     -> dir:', await p.evaluate(()=>document.documentElement.dir), '(should be rtl — no explicit choice)');
  await p.close();

  // 3. Explicit English save (langSet true) -> stays English
  p = await b.newPage();
  await p.goto('http://localhost:8420', { waitUntil: 'domcontentloaded' });
  await p.evaluate(()=>localStorage.setItem('hwml.v2', JSON.stringify({xp:0,completed:[],lang:'en',langSet:true})));
  await p.reload({ waitUntil:'networkidle' }); await p.waitForTimeout(400);
  console.log('EXPLICIT en     -> dir:', await p.evaluate(()=>document.documentElement.dir), '(should be ltr)');

  console.log('errors:', errs.length);
  await b.close();
})();
