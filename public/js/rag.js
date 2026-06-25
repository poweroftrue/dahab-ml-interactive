// Runtime for Course 3 ("How AI answers from your notes" — RAG).
// window.RAG: cosine similarity, top-k retrieval by MEANING, keyword overlap (for the contrast),
// and a grounded answer stitched only from a retrieved note. A TOY: meaning vectors are authored.
window.RAG = (function () {
  const D = window.EMBED_DATA || { topics: [], cards: [], queries: [] };
  const cards = D.cards, queries = D.queries, topics = D.topics;

  function cosine(a, b) {
    let dot = 0, na = 0, nb = 0;
    for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
    const den = Math.sqrt(na) * Math.sqrt(nb);
    return den ? dot / den : 0;
  }
  // rank notes by MEANING (cosine on embedding vectors)
  function retrieve(vec, k) {
    const out = cards.map((c, i) => ({ i, card: c, sim: cosine(vec, c.vec) })).sort((a, b) => b.sim - a.sim);
    return k ? out.slice(0, k) : out;
  }
  function tokenize(s) { return (s || '').toLowerCase().replace(/[.,!?؛،؟"'`’“”]/g, ' ').split(/\s+/).filter(w => w.length > 1); }
  // raw shared-word count between a query and a note (the naive "keyword search")
  function keywordScore(qText, cardText) {
    const q = new Set(tokenize(qText)), c = new Set(tokenize(cardText));
    let n = 0; q.forEach(w => { if (c.has(w)) n++; });
    return n;
  }
  function keywordRank(qText, lang, k) {
    const out = cards.map((c, i) => ({ i, card: c, score: keywordScore(qText, lang === 'ar' ? c.ar : c.en) }))
      .sort((a, b) => b.score - a.score);
    return k ? out.slice(0, k) : out;
  }
  // a grounded answer: lead-in + the retrieved note text (honest — it quotes, doesn't invent)
  function answer(card, lang) {
    return (lang === 'ar' ? 'تقول ملاحظاتك: ' : 'Your notes say: ') + (lang === 'ar' ? card.ar : card.en);
  }
  const WEAK = 0.25; // below this, retrieval found nothing relevant

  return { cosine, retrieve, keywordScore, keywordRank, answer, WEAK, cards, queries, topics, ready: !!window.EMBED_DATA };
})();
