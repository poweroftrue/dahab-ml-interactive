const { chromium } = require('playwright');
const path = require('path');
const SHOTS = path.join(__dirname, '..', 'shots');
(async () => {
  const b = await chromium.launch();
  const errs = [];
  async function setup(lang, vp) {
    const p = await b.newPage({ viewport: vp, deviceScaleFactor: 2 });
    p.on('pageerror', e => errs.push(`[${lang}] ` + e.message));
    p.on('console', m => { if (m.type()==='error') errs.push(`[${lang}] CONSOLE ` + m.text()); });
    await p.goto('http://localhost:8420', { waitUntil: 'networkidle' });
    await p.evaluate((lg) => localStorage.setItem('hwml.v2', JSON.stringify({ xp: 80, streak: 3, best: 80, completed: ['intro','pixels','neuron','network','training'], lang: lg, langSet: true })), lang);
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(500);
    return p;
  }
  const overflow = async (p, label) => {
    const o = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    if (o.sw > o.cw + 1) console.log(`  OVERFLOW ${label}: ${o.sw}>${o.cw} ✗`);
  };
  async function contNext(p) { const c = await p.$('.card-foot .btn:not([disabled])'); if (c) { await c.click(); await p.waitForTimeout(400); } }
  async function answerQuiz(p) {
    const opts = await p.$$('.opt:not(.locked)');
    for (const o of opts) { await o.click(); await p.waitForTimeout(200); const c = await p.$('.card-foot .btn:not([disabled])'); if (c) break; }
    await p.waitForTimeout(200);
  }

  // ---------- DESKTOP EN ----------
  let p = await setup('en', { width: 1120, height: 940 });
  console.log('LESSONS:', await p.evaluate(() => window.App.LESSONS.length), '(expect 7)');
  let nodes = await p.$$('.node.unlocked');
  // Lesson 0
  await nodes[0].click(); await p.waitForTimeout(500);
  await p.click('.btn:has-text("What are these?")').catch(()=>{}); await p.waitForTimeout(400);
  await p.screenshot({ path: path.join(SHOTS, 'orient-en-goal.png') }); await overflow(p, 'en-goal');
  await contNext(p);                       // -> learn quiz
  await answerQuiz(p);
  await p.screenshot({ path: path.join(SHOTS, 'orient-en-learn.png') });
  await contNext(p);                       // -> roadmap
  await p.screenshot({ path: path.join(SHOTS, 'orient-en-roadmap.png') }); await overflow(p, 'en-roadmap');
  // Neuron intuition
  await p.click('.lesson-back'); await p.waitForTimeout(300);
  nodes = await p.$$('.node.unlocked'); await nodes[2].click(); await p.waitForTimeout(500);
  await p.click('.opt:has-text("cold")').catch(()=>{}); await p.waitForTimeout(300);
  await p.screenshot({ path: path.join(SHOTS, 'orient-en-neuron.png') }); await overflow(p, 'en-neuron');
  // Network intuition
  await p.click('.lesson-back'); await p.waitForTimeout(300);
  nodes = await p.$$('.node.unlocked'); await nodes[3].click(); await p.waitForTimeout(500);
  await p.screenshot({ path: path.join(SHOTS, 'orient-en-network.png') }); await overflow(p, 'en-network');
  await p.close();

  // ---------- DESKTOP AR ----------
  p = await setup('ar', { width: 1120, height: 940 });
  nodes = await p.$$('.node.unlocked');
  await nodes[0].click(); await p.waitForTimeout(500);
  await p.screenshot({ path: path.join(SHOTS, 'orient-ar-goal.png') }); await overflow(p, 'ar-goal');
  await p.click('.lesson-back'); await p.waitForTimeout(300);
  nodes = await p.$$('.node.unlocked'); await nodes[2].click(); await p.waitForTimeout(500);
  await p.screenshot({ path: path.join(SHOTS, 'orient-ar-neuron.png') }); await overflow(p, 'ar-neuron');
  await p.click('.lesson-back'); await p.waitForTimeout(300);
  nodes = await p.$$('.node.unlocked'); await nodes[3].click(); await p.waitForTimeout(500);
  await p.screenshot({ path: path.join(SHOTS, 'orient-ar-network.png') }); await overflow(p, 'ar-network');
  await p.close();

  // ---------- MOBILE AR overflow on new content ----------
  p = await setup('ar', { width: 390, height: 844 });
  nodes = await p.$$('.node.unlocked'); await nodes[0].click(); await p.waitForTimeout(500);
  await overflow(p, 'ar-mobile-goal');
  await p.screenshot({ path: path.join(SHOTS, 'orient-ar-m-goal.png') });
  await p.click('.lesson-back'); await p.waitForTimeout(300);
  nodes = await p.$$('.node.unlocked'); await nodes[2].click(); await p.waitForTimeout(500);
  await overflow(p, 'ar-mobile-neuron');
  await p.close();

  console.log('\nerrors:', errs.length); errs.slice(0,20).forEach(e=>console.log('  '+e));
  await b.close();
  process.exit(errs.length ? 2 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(3); });
