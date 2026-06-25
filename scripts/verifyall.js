// Full-app Arabic verification: walks every lesson/step in all courses, dumps rendered
// Arabic hooks for quality review, exercises the Course-2 generator and Course-3 retrieval,
// and reports any console errors. Run after the rewrite + cache bump, with the server on 8420.
const { chromium } = require('playwright');

(async () => {
  const errors = [];
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1100, height: 1800 } });
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  await page.goto('http://127.0.0.1:8420/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.App && window.RAG && window.RAG.ready && window.LM && window.LM.ready);

  // unlock everything, Arabic
  const ids = await page.evaluate(() => window.App.LESSONS.map(l => l.id));
  await page.evaluate((d) => localStorage.setItem('hwml.v2', JSON.stringify({ xp: 999, completed: d, lang: 'ar', langSet: true })), ids);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.App && window.RAG && window.LM);
  await page.evaluate(() => window.App.setLang('ar'));

  // ---- landing copy ----
  await page.evaluate(() => window.App.renderHome());
  await page.waitForTimeout(300);
  const landing = await page.evaluate(() => ({
    title: (document.querySelector('.hero-title') || {}).innerText || '',
    sub: (document.querySelector('.hero-sub') || {}).textContent || '',
    cta: (document.querySelector('.cta-big') || {}).textContent || '',
    ease: (document.querySelector('.hero-ease') || {}).textContent || '',
    courses: [...document.querySelectorAll('.course-title')].map(e => e.textContent),
  }));
  await page.screenshot({ path: 'shots/ar-landing.png' });

  // ---- every lesson: title + first lede + first note (quality probe) ----
  const meta = await page.evaluate(() => window.App.LESSONS.map(l => ({ id: l.id, course: l.course, steps: l.steps.length })));
  const probe = [];
  for (let i = 0; i < meta.length; i++) {
    await page.evaluate(idx => window.App.openLesson(idx, 0), i);
    await page.waitForTimeout(280);
    const got = await page.evaluate(() => ({
      title: (document.querySelector('.card h2') || {}).textContent || '',
      lede: (document.querySelector('.card .lede') || {}).textContent || '',
      note: (document.querySelector('.card .note') || {}).textContent || '',
    }));
    probe.push({ i, course: meta[i].course, ...got });
    // walk remaining steps just to catch render errors
    for (let s = 1; s < meta[i].steps; s++) { await page.evaluate(([idx, st]) => window.App.openLesson(idx, st), [i, s]); await page.waitForTimeout(160); }
  }

  // representative screenshots
  for (const [idx, tag] of [[2, 'c1-neuron'], [9, 'c2'], [16, 'c3-map']]) {
    await page.evaluate(i => window.App.openLesson(i, 0), idx);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `shots/ar-${tag}.png` });
  }

  // ---- Course 2 generator: does it still produce Arabic? ----
  const gen = await page.evaluate(() => {
    const out = [];
    for (const seed of ['أنا', 'الذكاء', 'القطة']) {
      try { out.push(seed + ' → ' + window.LM.generate(seed, { lang: 'ar', temp: 0.7, max: 12 })); }
      catch (e) { out.push(seed + ' → ERR ' + e.message); }
    }
    return out;
  });

  // ---- Course 3 retrieval: query → top note ----
  const rag = await page.evaluate(() => {
    try {
      const qs = (window.RAG.queries || []).slice(0, 3).map(q => {
        const hit = window.RAG.retrieve(q.vec, 1)[0];
        return { q: q.ar || q.en, note: hit ? (hit.card.ar || hit.card.en) : '∅', score: hit ? +hit.score.toFixed(2) : 0 };
      });
      return qs;
    } catch (e) { return [{ q: 'ERR', note: e.message, score: 0 }]; }
  });

  console.log('=== LANDING ===');
  console.log(JSON.stringify(landing, null, 1));
  console.log('\n=== LESSON PROBE (title / lede / note) ===');
  for (const p of probe) console.log(`[${p.course}#${p.i}] ${p.title}\n   lede: ${p.lede}\n   note: ${p.note}`);
  console.log('\n=== COURSE 2 GENERATION ===');
  gen.forEach(g => console.log('  ' + g));
  console.log('\n=== COURSE 3 RETRIEVAL ===');
  rag.forEach(r => console.log(`  «${r.q}» → «${r.note}» (${r.score})`));
  console.log('\n=== CONSOLE ERRORS:', errors.length, '===');
  console.log(JSON.stringify(errors.slice(0, 8)));
  await browser.close();
})();
