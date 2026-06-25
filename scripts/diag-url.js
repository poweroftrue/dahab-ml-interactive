const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport:{width:1120,height:900}, deviceScaleFactor:2 });
  const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text())}); p.on('pageerror',e=>errs.push('PAGEERROR: '+e.message));
  await p.goto(process.argv[2], { waitUntil:'networkidle', timeout:30000 });
  await p.waitForTimeout(900);
  console.log('has hero:', !!(await p.$('.hero')));
  console.log('NN ready:', await p.evaluate(()=>window.NN&&window.NN.ready));
  console.log('lessons:', await p.evaluate(()=>window.App&&window.App.LESSONS.length));
  // start + draw a digit through the public tunnel
  await p.click('.hero-cta .btn'); await p.waitForTimeout(400);
  // jump straight to draw lesson via storage for speed
  await p.evaluate(()=>localStorage.setItem('hwml.v2',JSON.stringify({xp:0,streak:0,best:0,completed:['pixels','neuron','network','training']})));
  await p.goto(process.argv[2], { waitUntil:'networkidle' }); await p.waitForTimeout(500);
  const nodes = await p.$$('.node.unlocked'); await nodes[4].click(); await p.waitForTimeout(500);
  const pad = await p.$('.draw-pad'); const box = await pad.boundingBox();
  const X=box.x,Y=box.y,W=box.width,H=box.height;
  await p.mouse.move(X+0.32*W,Y+0.24*H); await p.mouse.down();
  await p.mouse.move(X+0.62*W,Y+0.22*H,{steps:6}); await p.mouse.move(X+0.66*W,Y+0.4*H,{steps:6});
  await p.mouse.move(X+0.45*W,Y+0.5*H,{steps:6}); await p.mouse.move(X+0.66*W,Y+0.62*H,{steps:6});
  await p.mouse.move(X+0.6*W,Y+0.78*H,{steps:6}); await p.mouse.move(X+0.3*W,Y+0.78*H,{steps:6}); await p.mouse.up();
  await p.waitForTimeout(700);
  console.log('draw prediction:', await p.$eval('.verdict .big',e=>e.textContent).catch(()=>'?'), '|', await p.$eval('.verdict .sub',e=>e.textContent).catch(()=>'?'));
  console.log('errors:', errs.length); errs.forEach(e=>console.log('  '+e));
  await b.close();
})().catch(e=>{console.error('CRASH', e.message); process.exit(1)});
