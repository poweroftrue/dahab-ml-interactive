const { chromium } = require('playwright');
const path = require('path');
const SHOTS = path.join(__dirname, '..', 'shots');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1120, height: 940 }, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8420', { waitUntil: 'networkidle' });
  // mark all but the last lesson complete so every node is unlocked, then reload.
  await p.evaluate(() => { localStorage.setItem('hwml.v2', JSON.stringify({xp:200,streak:3,best:200,completed:['pixels','neuron','network','training','draw']})); });
  await p.reload({ waitUntil: 'networkidle' });
  await p.waitForTimeout(600);
  console.log('unlocked nodes:', (await p.$$('.node.unlocked')).length);

  // --- NETWORK lesson: open node 3, click a digit, capture lit state ---
  const nodes = await p.$$('.node.unlocked');
  await nodes[2].click(); await p.waitForTimeout(500);
  await p.click('.chip:has-text("3")'); await p.waitForTimeout(1700);
  await p.screenshot({ path: path.join(SHOTS, 'dyn-network-lit.png') });
  console.log('network lit captured');

  // --- TRAINING lesson: open node 4, go to step 2, run training ---
  await p.click('.lesson-back'); await p.waitForTimeout(400);
  const nodes2 = await p.$$('.node.unlocked');
  await nodes2[3].click(); await p.waitForTimeout(400);
  // advance to the train step
  await p.click('.card-foot .btn:not(.ghost)'); await p.waitForTimeout(500);
  const train = await p.$('button.btn:has-text("Train the network")');
  if (train) { await train.click(); await p.waitForTimeout(2000); await p.screenshot({ path: path.join(SHOTS, 'dyn-training-mid.png') }); await p.waitForTimeout(1600); await p.screenshot({ path: path.join(SHOTS, 'dyn-training-done.png') }); console.log('training captured'); }

  // --- DRAW lesson: open node 5, draw a clear 3, capture prediction ---
  await p.click('.lesson-back'); await p.waitForTimeout(400);
  const nodes3 = await p.$$('.node.unlocked');
  await nodes3[4].click(); await p.waitForTimeout(500);
  const pad = await p.$('.draw-pad'); const box = await pad.boundingBox();
  const X = box.x, Y = box.y, W = box.width, H = box.height;
  // draw a "3"
  const stroke = async (pts) => { await p.mouse.move(X+pts[0][0]*W, Y+pts[0][1]*H); await p.mouse.down(); for (let i=1;i<pts.length;i++){ await p.mouse.move(X+pts[i][0]*W, Y+pts[i][1]*H, {steps:6}); } await p.mouse.up(); await p.waitForTimeout(120); };
  await stroke([[0.32,0.24],[0.62,0.22],[0.66,0.36],[0.45,0.48],[0.66,0.6],[0.6,0.76],[0.3,0.76]]);
  await p.waitForTimeout(600);
  await p.screenshot({ path: path.join(SHOTS, 'dyn-draw-3.png') });
  const pred = await p.$eval('.verdict .big', e => e.textContent).catch(()=>'?');
  const sub = await p.$eval('.verdict .sub', e => e.textContent).catch(()=>'?');
  console.log('draw prediction:', pred, '|', sub);

  console.log('errors:', errs.length); errs.forEach(e=>console.log('  '+e));
  await b.close();
})();
