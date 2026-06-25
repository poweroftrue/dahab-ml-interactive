// Focused probe: confirm the rebuilt Course-2 generator produces sensible Arabic and the
// Course-3 retriever picks the right note, using the real API signatures.
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:8420/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LM && window.LM.ready && window.RAG && window.RAG.ready);

  const gen = await page.evaluate(() => {
    const seeds = ['النموذج', 'القطة', 'الشبكة العصبية', 'أنا أحب'];
    return seeds.map(s => {
      const pt = window.LM.tokenize(s);
      const toks = window.LM.generate(pt, 16, 'ar', 0.55);
      return s + ' … ' + toks.join(' ');
    });
  });

  const rag = await page.evaluate(() => {
    return (window.RAG.queries || []).map(q => {
      const hit = window.RAG.retrieve(q.vec, 1)[0];
      return { q: q.ar, note: hit ? hit.card.ar : '∅', sim: hit ? +hit.sim.toFixed(2) : 0, oos: !!q.oos };
    });
  });

  console.log('=== COURSE 2 GENERATION (temp 0.55) ===');
  gen.forEach(g => console.log('  ' + g));
  console.log('\n=== COURSE 3 RETRIEVAL (query → nearest note · cosine) ===');
  rag.forEach(r => console.log(`  ${r.oos ? '[oos] ' : ''}«${r.q}» → «${r.note}»  (${r.sim})`));
  await browser.close();
})();
