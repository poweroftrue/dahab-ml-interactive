const { chromium } = require('playwright');
const path=require('path');const SHOTS=path.join(__dirname,'..','shots');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:980,height:880},deviceScaleFactor:1});
  const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto('http://localhost:8420',{waitUntil:'networkidle'});await p.waitForTimeout(800);
  const a=await p.$eval('.demo-pred',e=>e.textContent);
  await p.waitForTimeout(2600);
  const c=await p.$eval('.demo-pred',e=>e.textContent);
  console.log(`demo cycling: "${a}" -> "${c}"  ${a!==c?'CYCLES ✓':'STATIC ✗'}`);
  // returning user shot
  await p.evaluate(()=>localStorage.setItem('hwml.v2',JSON.stringify({xp:90,streak:3,best:90,completed:['intro','pixels','neuron'],lang:'en',langSet:true})));
  await p.reload({waitUntil:'networkidle'});await p.waitForTimeout(1200);
  await p.screenshot({path:path.join(SHOTS,'land2-return.png')});
  console.log('errors:',errs.length);
  await b.close();
})();
