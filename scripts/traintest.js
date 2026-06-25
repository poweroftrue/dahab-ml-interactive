const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport:{width:1120,height:940} });
  const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto('http://localhost:8420', { waitUntil:'networkidle' });
  await p.evaluate(()=>localStorage.setItem('hwml.v2', JSON.stringify({xp:0,completed:['intro','pixels','neuron','network'],lang:'en',langSet:true})));
  await p.reload({ waitUntil:'networkidle' }); await p.waitForTimeout(400);
  const nodes = await p.$$('.node.unlocked'); await nodes[4].click(); await p.waitForTimeout(400); // training lesson
  console.log('opened:', await p.$eval('.card h2', e=>e.textContent));
  await p.click('.card-foot .btn:not([disabled])'); await p.waitForTimeout(500); // step0 -> step1
  console.log('step1:', await p.$eval('.card h2', e=>e.textContent));
  const train = await p.$('button.btn:has-text("Train the network")');
  console.log('train button found:', !!train);
  await train.click();
  await p.waitForTimeout(4000);
  const contEnabled = await p.evaluate(()=>{const b=document.querySelector('.card-foot .btn'); return b && !b.disabled;});
  console.log('after training, continue enabled:', contEnabled, '| XP:', await p.$eval('#xp-val', e=>e.textContent));
  await p.click('.card-foot .btn:not([disabled])'); await p.waitForTimeout(500); // -> gradient quiz step
  console.log('step2:', await p.$eval('.card h2', e=>e.textContent));
  // answer gradient quiz
  for (const o of await p.$$('.opt:not(.locked)')) { await o.click(); await p.waitForTimeout(200); const c=await p.evaluate(()=>{const b=document.querySelector('.card-foot .btn'); return b&&!b.disabled;}); if(c) break; }
  await p.click('.card-foot .btn:not([disabled])'); await p.waitForTimeout(600); // finish
  console.log('completed screen:', !!(await p.$('.complete')), '| final XP:', await p.$eval('#xp-val', e=>e.textContent));
  console.log('errors:', errs.length); errs.forEach(e=>console.log(' ',e));
  await b.close();
})();
