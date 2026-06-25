const { chromium } = require('playwright');
const path = require('path'); const SHOTS = path.join(__dirname,'..','shots');
const AR=/[؀-ۿ]/;
(async () => {
  const b = await chromium.launch(); const errs=[];
  async function go(lang){
    const p = await b.newPage({ viewport:{width:1120,height:940}, deviceScaleFactor:2 });
    p.on('pageerror',e=>errs.push(`[${lang}] `+e.message));
    await p.goto('http://localhost:8420',{waitUntil:'networkidle'});
    await p.evaluate(l=>localStorage.setItem('hwml.v2',JSON.stringify({xp:60,completed:['intro','pixels','neuron','network','training'],lang:l,langSet:true})),lang);
    await p.reload({waitUntil:'networkidle'}); await p.waitForTimeout(500);
    const ov=async lbl=>{const o=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth}));if(o.sw>o.cw+1)console.log(`  OVERFLOW ${lbl} ${o.sw}>${o.cw}`);};
    let n=await p.$$('.node.unlocked');
    await n[1].click(); await p.waitForTimeout(500); // pixels step0
    console.log(`[${lang}] pixels step0:`, (await p.$eval('.card h2',e=>e.textContent)).slice(0,40));
    await p.screenshot({path:path.join(SHOTS,`orient2-${lang}-pixels.png`)}); await ov('pixels');
    await p.click('.lesson-back'); await p.waitForTimeout(300);
    n=await p.$$('.node.unlocked'); await n[4].click(); await p.waitForTimeout(500); // training step0
    console.log(`[${lang}] training step0:`, (await p.$eval('.card h2',e=>e.textContent)).slice(0,40));
    await p.screenshot({path:path.join(SHOTS,`orient2-${lang}-training.png`)}); await ov('training');
    await p.close();
  }
  await go('en'); await go('ar');
  console.log('errors:', errs.length); errs.forEach(e=>console.log(' ',e));
  await b.close();
})();
