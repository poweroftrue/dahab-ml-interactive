/* Headless walkthrough: drives the whole course, captures errors + screenshots. */
const { chromium } = require('playwright');
const path = require('path');
const SHOTS = path.join(__dirname, '..', 'shots');
require('fs').mkdirSync(SHOTS, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1120, height: 940 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));

  const shot = async (name) => { await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
  const wait = (ms) => page.waitForTimeout(ms);

  await page.goto('http://localhost:8420', { waitUntil: 'networkidle' });
  await wait(700);
  await shot('01-home');
  console.log('home rendered. title:', await page.title());

  // start
  await page.click('.hero-cta .btn');
  await wait(500);

  // advance through lessons generically
  async function advance(maxSteps) {
    for (let i = 0; i < maxSteps; i++) {
      await wait(350);
      if (await page.$('.complete')) return 'finished';   // reached the completion screen
      // is there a Train button? (lesson 4)
      const trainBtn = await page.$('button.btn:has-text("▶")');  // language-agnostic (▶ Train / ▶ درّب)
      if (trainBtn) {
        await trainBtn.click();
        // training animates ~3s — wait until Continue actually unlocks
        for (let w = 0; w < 30; w++) { await wait(300); const c = await page.$('.card-foot .btn'); if (c && !(await c.isDisabled())) break; }
      }
      // draw lesson? simulate a stroke on the pad
      const pad = await page.$('.draw-pad');
      if (pad) {
        const box = await pad.boundingBox();
        // draw a rough "7"
        await page.mouse.move(box.x + box.width*0.3, box.y + box.height*0.28);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width*0.72, box.y + box.height*0.28, { steps: 8 });
        await page.mouse.move(box.x + box.width*0.45, box.y + box.height*0.78, { steps: 12 });
        await page.mouse.up();
        await wait(500);
      }
      // network lesson: click a chip to run forward pass
      const chip = await page.$('.chip');
      if (chip && i === 0) { await chip.click(); await wait(1700); }

      // continue enabled?
      let cont = await page.$('.card-foot .btn:not(.ghost)');
      let disabled = cont ? await cont.isDisabled() : true;
      if (cont && !disabled) {
        const label = (await cont.innerText()).trim();
        await cont.click();
        await wait(450);
        if (/Finish/i.test(label)) return 'finished';
        continue;
      }
      // need to answer a quiz: click options until continue enables
      const opts = await page.$$('.opt:not(.locked)');
      if (opts.length) {
        for (const o of opts) {
          await o.click(); await wait(250);
          cont = await page.$('.card-foot .btn:not(.ghost)');
          if (cont && !(await cont.isDisabled())) break;
        }
        // click continue if now enabled
        cont = await page.$('.card-foot .btn:not(.ghost)');
        if (cont && !(await cont.isDisabled())) { const label=(await cont.innerText()).trim(); await cont.click(); await wait(450); if(/Finish/i.test(label)) return 'finished'; }
        continue;
      }
      // nothing actionable; try clicking continue anyway
      if (cont) { await cont.click().catch(()=>{}); await wait(300); }
    }
    return 'maxed';
  }

  const lessonShots = ['02-lesson0', '02-lesson1', '03-lesson2', '04-lesson3', '05-lesson4', '06-lesson5', '07-lesson6'];
  for (let L = 0; L < 7; L++) {
    await wait(400);
    await shot(lessonShots[L]);
    const xp = await page.$eval('#xp-val', e => e.textContent).catch(()=> '?');
    console.log(`lesson ${L+1} entered. XP=${xp}`);
    const res = await advance(14);
    await wait(500);
    if (res === 'finished') {
      await shot('08-complete-' + (L+1));
      console.log(`  lesson ${L+1} completed.`);
      // after completion, click "Next lesson" if present else we're on a complete screen
      const next = await page.$('.btn-row .btn:not(.ghost)');
      if (next && L < 6) { await next.click(); await wait(600); }
    } else {
      console.log(`  lesson ${L+1} advance result: ${res}`);
    }
  }
  await wait(500);
  await shot('09-final');

  // mobile view of home
  const mob = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await mob.goto('http://localhost:8420', { waitUntil: 'networkidle' });
  await mob.waitForTimeout(600);
  await mob.screenshot({ path: path.join(SHOTS, '10-mobile-home.png') });

  const finalXP = await page.$eval('#xp-val', e => e.textContent).catch(()=> '?');
  console.log('\nFinal XP:', finalXP);
  console.log('Console/page errors:', errors.length);
  errors.slice(0, 30).forEach(e => console.log('  ' + e));
  await browser.close();
  process.exit(errors.length ? 2 : 0);
})().catch(e => { console.error('WALKTHROUGH CRASHED:', e); process.exit(3); });
