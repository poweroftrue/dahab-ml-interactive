const { chromium } = require('playwright');
const path=require('path');const SHOTS=path.join(__dirname,'..','shots');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1120,height:940},deviceScaleFactor:2});
await p.goto('http://localhost:8420',{waitUntil:'networkidle'});
await p.evaluate(()=>localStorage.setItem('hwml.v2',JSON.stringify({xp:60,completed:['intro','pixels','neuron','network','training'],lang:'en',langSet:true})));
await p.reload({waitUntil:'networkidle'});await p.waitForTimeout(500);
let n=await p.$$('.node.unlocked');
// neuron lesson step 2 (bias gloss) — open neuron, advance past intuition to 'Now with numbers'
await n[2].click();await p.waitForTimeout(400);await p.click('.card-foot .btn:not([disabled])');await p.waitForTimeout(400);
await p.screenshot({path:path.join(SHOTS,'edit-neuron-bias.png')});
await b.close();})();
