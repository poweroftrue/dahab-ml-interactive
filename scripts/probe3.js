// Measure which prompts give good bars/generation against the REBUILT corpus, so the
// Course-2 context widget and lab seeds can be aligned to vocab the model actually knows.
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:8420/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LM && window.LM.ready);

  const out = await page.evaluate(() => {
    const top = (p) => window.LM.topNext(p, 'ar', 0.7, 6).map(e => `${e.w}:${e.p.toFixed(2)}`).join('  ');
    const gen = (p) => window.LM.generate(window.LM.tokenize(p), 14, 'ar', 0.55).join(' ');
    return {
      ctx: {
        'السماء': top('السماء'),
        'السماء صافية': top('السماء صافية'),
        'أنا بحب': top('أنا بحب'),
        'أنا بحب أقرأ': top('أنا بحب أقرأ'),
        'الجو': top('الجو'),
        'الجو النهارده': top('الجو النهارده'),
      },
      gen: {
        'القطة جلست على (old)': gen('القطة جلست على'),
        'القطة قعدت على (new)': gen('القطة قعدت على'),
        'كان يا ما': gen('كان يا ما'),
        'كان يا ما كان': gen('كان يا ما كان'),
        'أحبّ أن (old)': gen('أحبّ أن'),
        'أنا بحب (new)': gen('أنا بحب'),
        'الطقس اليوم (old)': gen('الطقس اليوم'),
        'الجو النهارده (new)': gen('الجو النهارده'),
      },
    };
  });
  console.log('=== CONTEXT-WIDGET CANDIDATES (top next-words) ===');
  for (const k in out.ctx) console.log(`  «${k}»\n     ${out.ctx[k]}`);
  console.log('\n=== LAB SEED GENERATION (old vs new) ===');
  for (const k in out.gen) console.log(`  ${k}\n     → ${out.gen[k]}`);
  await browser.close();
})();
