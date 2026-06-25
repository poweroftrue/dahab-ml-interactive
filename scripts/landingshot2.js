const { chromium } = require('playwright');
const path=require('path');const SHOTS=path.join(__dirname,'..','shots');
(async()=>{const b=await chromium.launch();
  async function shot(name,lang,completed){
    const p=await b.newPage({viewport:{width:980,height:880},deviceScaleFactor:1});
    await p.goto('http://localhost:8420',{waitUntil:'networkidle'});
    await p.evaluate(([l,c])=>localStorage.setItem('hwml.v2',JSON.stringify({xp:c.length*30,streak:c.length,best:c.length*30,completed:c,lang:l,langSet:true})),[lang,completed]);
    await p.reload({waitUntil:'networkidle'}); await p.waitForTimeout(1500);
    await p.screenshot({path:path.join(SHOTS,name+'.png')}); await p.close();
  }
  await shot('land2-en','en',[]);
  await shot('land2-ar','ar',[]);
  await shot('land2-return','en',['intro','pixels','neuron']);
  await b.close();
})();
