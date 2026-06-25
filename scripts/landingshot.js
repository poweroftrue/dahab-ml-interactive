const { chromium } = require('playwright');
const path=require('path');const SHOTS=path.join(__dirname,'..','shots');
const AR=/[؀-ۿ]/;
(async()=>{const b=await chromium.launch();const errs=[];
  async function shot(name, lang, completed, vp){
    const p=await b.newPage({viewport:vp||{width:1120,height:940},deviceScaleFactor:2,isMobile:!!(vp&&vp.width<500),hasTouch:!!(vp&&vp.width<500)});
    p.on('pageerror',e=>errs.push(`[${name}] `+e.message));
    await p.goto('http://localhost:8420',{waitUntil:'networkidle'});
    await p.evaluate(([l,c])=>localStorage.setItem('hwml.v2',JSON.stringify({xp:c.length*30,streak:c.length,best:c.length*30,completed:c,lang:l,langSet:true})),[lang,completed]);
    await p.reload({waitUntil:'networkidle'}); await p.waitForTimeout(1400); // let demo tick
    const o=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth}));
    console.log(`${name}: dir=${await p.evaluate(()=>document.documentElement.dir)} pred="${await p.$eval('.demo-pred',e=>e.textContent).catch(()=>'?')}" sure="${await p.$eval('.demo-sure',e=>e.textContent).catch(()=>'?')}" overflow=${o.sw>o.cw+1?'✗'+o.sw:'ok'}`);
    await p.screenshot({path:path.join(SHOTS,name+'.png')});
    await p.close();
  }
  await shot('land-en-fresh','en',[]);
  await shot('land-ar-fresh','ar',[]);
  await shot('land-en-return','en',['intro','pixels','neuron']);
  await shot('land-ar-m-fresh','ar',[],{width:390,height:844});
  console.log('errors:',errs.length); errs.forEach(e=>console.log(' ',e));
  await b.close();
})();
