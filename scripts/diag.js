const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  const errs = [];
  p.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  p.on('pageerror', e => errs.push('PAGEERROR: ' + e.stack));
  await p.goto('http://localhost:8420', { waitUntil: 'networkidle' });
  await p.waitForTimeout(800);
  console.log('view innerHTML length:', await p.$eval('#view', e => e.innerHTML.length).catch(()=> 'NO #view'));
  console.log('has hero:', !!(await p.$('.hero')));
  console.log('NN ready:', await p.evaluate(()=> window.NN && window.NN.ready));
  console.log('App exists:', await p.evaluate(()=> !!window.App));
  console.log('LESSONS len:', await p.evaluate(()=> window.App && window.App.LESSONS.length));
  console.log('--- errors ---');
  errs.forEach(e => console.log(e));
  await b.close();
})();
