// Runtime for the tiny n-gram language model (Course 2 "How AI Writes").
// window.LM: tokenize, dist (next-token distribution with backoff + temperature), sample, generate.
// A TOY: it only demonstrates predict -> pick -> repeat, plus context, temperature, confidence.
window.LM = (function () {
  const D = window.LM_DATA || { en: { uni: [], bi: {}, tri: {} }, ar: { uni: [], bi: {}, tri: {} } };

  function tokenize(text) {
    return (text || '')
      .replace(/([.,!?؛،؟])/g, ' $1 ')
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
  }

  // Best available context via backoff: trigram -> bigram -> unigram. Returns {entries:[[w,count]], level}.
  function rawDist(ctx, lang) {
    const m = D[lang] || D.en;
    const n = ctx.length;
    if (n >= 2) { const k = ctx[n - 2] + ' ' + ctx[n - 1]; if (m.tri && m.tri[k]) return { entries: m.tri[k], level: 'tri' }; }
    if (n >= 1) { const k = ctx[n - 1]; if (m.bi && m.bi[k]) return { entries: m.bi[k], level: 'bi' }; }
    return { entries: m.uni || [], level: 'uni' };
  }

  // Next-token distribution. temp<1 sharpens (safe), temp>1 flattens (wild). [{w,p}] sorted desc.
  function dist(ctx, lang, temp, opts) {
    opts = opts || {};
    temp = (temp == null) ? 0.8 : temp;
    let r = rawDist(ctx, lang);
    let entries = r.entries.filter(([w]) => w !== '<s>' && (opts.keepEnd || w !== '</s>'));
    let level = r.level;
    if (!entries.length) {
      entries = (D[lang] || D.en).uni.filter(([w]) => w !== '<s>' && w !== '</s>');
      level = 'uni';
    }
    const T = Math.max(0.05, temp);
    const weights = entries.map(([w, c]) => [w, Math.pow(c, 1 / T)]);
    const sum = weights.reduce((s, e) => s + e[1], 0) || 1;
    const out = weights.map(([w, x]) => ({ w, p: x / sum })).sort((a, b) => b.p - a.p);
    out.level = level;
    return out;
  }

  function sample(d, rng) {
    rng = rng || Math.random;
    let acc = 0; const r = rng();
    for (const it of d) { acc += it.p; if (r <= acc) return it.w; }
    return d.length ? d[d.length - 1].w : null;
  }

  // Generate up to n tokens after the prompt tokens. Stops at sentence end.
  function generate(promptTokens, n, lang, temp, rng) {
    const ctx = ['<s>', '<s>', ...promptTokens];
    const out = [];
    for (let i = 0; i < n; i++) {
      const d = dist(ctx, lang, temp, { keepEnd: true });
      const w = sample(d, rng);
      if (!w || w === '</s>') break;
      out.push(w); ctx.push(w);
    }
    return out;
  }

  // Convenience: top-k next words for the bars, given a plain prompt string.
  function topNext(promptStr, lang, temp, k) {
    const ctx = ['<s>', '<s>', ...tokenize(promptStr)];
    return dist(ctx, lang, temp).slice(0, k || 5);
  }

  return { tokenize, dist, sample, generate, topNext, ready: !!window.LM_DATA };
})();
