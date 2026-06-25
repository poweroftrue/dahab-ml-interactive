const { chromium } = require('playwright');
const path = require('path');
const SHOTS = path.join(__dirname, '..', 'shots');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8420', { waitUntil: 'networkidle' });
  // unlock all lessons
  await p.evaluate(() => localStorage.setItem('hwml.v2', JSON.stringify({xp:230,streak:5,best:230,completed:['pixels','neuron','network','training','draw']})));
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(500);
  await p.screenshot({ path: path.join(SHOTS, 'm1-home.png'), fullPage: false });

  const overflow = async (label) => {
    const o = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    const bad = o.sw > o.cw + 1;
    console.log(`${label}: scrollW=${o.sw} clientW=${o.cw} ${bad ? 'OVERFLOW ✗' : 'ok ✓'}`);
    return bad;
  };
  await overflow('home');

  const nodes = await p.$$('.node.unlocked');
  // lesson 1 (pixels)
  await nodes[0].click(); await p.waitForTimeout(500);
  await p.screenshot({ path: path.join(SHOTS, 'm2-pixels.png') }); await overflow('pixels');
  // jump to network (lesson 3)
  await p.click('.lesson-back'); await p.waitForTimeout(300);
  let n = await p.$$('.node.unlocked'); await n[2].click(); await p.waitForTimeout(500);
  await p.click('.chip:has-text("3")'); await p.waitForTimeout(1600);
  await p.screenshot({ path: path.join(SHOTS, 'm3-network.png') }); await overflow('network');
  // draw lesson (5)
  await p.click('.lesson-back'); await p.waitForTimeout(300);
  n = await p.$$('.node.unlocked'); await n[4].click(); await p.waitForTimeout(500);
  const pad = await p.$('.draw-pad'); const box = await pad.boundingBox();
  const X=box.x,Y=box.y,W=box.width,H=box.height;
  await p.mouse.move(X+0.3*W,Y+0.25*H); await p.mouse.down();
  await p.mouse.move(X+0.65*W,Y+0.22*H,{steps:5}); await p.mouse.move(X+0.5*W,Y+0.5*H,{steps:5});
  await p.mouse.move(X+0.66*W,Y+0.6*H,{steps:5}); await p.mouse.move(X+0.32*W,Y+0.78*H,{steps:5}); await p.mouse.up();
  await p.waitForTimeout(600);
  await p.screenshot({ path: path.join(SHOTS, 'm4-draw.png') }); await overflow('draw');
  // training lesson (4)
  await p.click('.lesson-back'); await p.waitForTimeout(300);
  n = await p.$$('.node.unlocked'); await n[3].click(); await p.waitForTimeout(400);
  await p.click('.card-foot .btn:not(.btn-large)').catch(()=>{}); // continue to train step if needed
  await p.waitForTimeout(400);
  await p.screenshot({ path: path.join(SHOTS, 'm5-training.png') }); await overflow('training');

  console.log('errors:', errs.length); errs.forEach(e=>console.log('  '+e));
  await b.close();
})().catch(e=>{console.error('CRASH', e.message); process.exit(1)});
