#!/usr/bin/env node
// Builds the tiny embedding "model" for Course 3 ("How AI answers from your notes" — RAG).
// Output: public/assets/embed.js -> window.EMBED_DATA = { topics, cards, queries }
// Embeddings are AUTHORED topic-weight vectors (honest toy): meaning = position along concept axes.
// We PCA-project to 2D so learners can SEE similar notes cluster. No dependencies, no real model.
const fs = require('fs');
const path = require('path');

// concept axes. Cards use the first 12; "art"/"history" exist only so an out-of-scope query lands nowhere.
const TOPICS = ['pets', 'food', 'drink', 'plants', 'health', 'sleep', 'money', 'study', 'tech', 'weather', 'home', 'sport', 'art', 'history'];

// note cards: short bilingual facts + weighted topics (clear clusters so the 2D map reads well)
const CARDS = [
  { en: 'Cats need taurine, found only in meat.', ar: 'القطط محتاجة التورين، وما تلقاه إلا في اللحم.', w: { pets: 1, food: 0.6, health: 0.4 } },
  { en: 'Dogs need a long walk every day.', ar: 'الكلب لازم ياخذ مشوار طويل كل يوم.', w: { pets: 1, sport: 0.5, health: 0.4 } },
  { en: 'Kittens drink warm milk, never cold.', ar: 'القطط الصغيرة تشرب الحليب دافي، وعمره ما يكون بارد.', w: { pets: 1, drink: 0.6, food: 0.4 } },
  { en: 'Clean a fish tank once a week.', ar: 'نظّف حوض السمك مرة في الأسبوع.', w: { pets: 1, home: 0.4 } },
  { en: 'Water your plants less in winter.', ar: 'في الشتاء اسقِ النباتات ماء أقل.', w: { plants: 1, weather: 0.5, home: 0.3 } },
  { en: 'Herbs need a few hours of sunlight.', ar: 'الأعشاب محتاجة كم ساعة شمس في اليوم.', w: { plants: 1, weather: 0.4, food: 0.2 } },
  { en: 'Yellow leaves usually mean too much water.', ar: 'لما الورق يصفرّ، غالبًا يكون الماء أكثر من اللازم.', w: { plants: 1, health: 0.2 } },
  { en: 'Drink a glass of water when you wake up.', ar: 'أول ما تصحى، اشرب كوب ماء.', w: { health: 1, drink: 0.6, sleep: 0.3 } },
  { en: 'Stretch your legs before you run.', ar: 'سخّن رجليك شوي قبل ما تجري.', w: { sport: 1, health: 0.6 } },
  { en: 'A short daily walk lifts your mood.', ar: 'مشوار قصير كل يوم يحسّن المزاج.', w: { health: 1, sport: 0.6 } },
  { en: 'Most adults need about eight hours of sleep.', ar: 'أغلب الناس محتاجين نوم حوالي ٨ ساعات.', w: { sleep: 1, health: 0.5 } },
  { en: 'Sleep helps your brain lock in what you learned.', ar: 'النوم يساعد المخ يثبّت اللي تعلمته.', w: { sleep: 1, study: 0.6, health: 0.3 } },
  { en: 'Save a little money every month.', ar: 'وفّر شوي فلوس كل شهر.', w: { money: 1 } },
  { en: 'Wait a day before any big purchase.', ar: 'قبل أي شراء كبير، انتظر يوم وفكّر.', w: { money: 1, study: 0.1 } },
  { en: 'Write down what you spend.', ar: 'سجّل اللي تصرفه من فلوس.', w: { money: 1, study: 0.2 } },
  { en: 'Practice a little every day to improve.', ar: 'تمرّن شوي كل يوم عشان تتحسّن.', w: { study: 1, sport: 0.2 } },
  { en: 'Teaching someone else helps you learn.', ar: 'لما تشرح لأحد، إنت بعد تتعلم.', w: { study: 1 } },
  { en: 'Add salt at the end of cooking.', ar: 'حط الملح في آخر الطبخ.', w: { food: 1, home: 0.3 } },
  { en: 'Let bread dough rest before baking.', ar: 'خلّ عجينة الخبز ترتاح قبل ما تخبزها.', w: { food: 1 } },
  { en: 'Tea needs truly hot water to taste right.', ar: 'الشاي يبي ماء حار فعلاً عشان طعمه يطلع حلو.', w: { drink: 1, food: 0.5 } },
  { en: 'Restarting often fixes a frozen device.', ar: 'لما الجهاز يعلّق، غالبًا تشغيله من جديد يحلها.', w: { tech: 1 } },
  { en: 'Back up your files in two places.', ar: 'خلّي نسخة من ملفاتك في مكانين مو مكان واحد.', w: { tech: 1 } },
  { en: 'Use a long, unique password.', ar: 'استخدم كلمة سر طويلة ومو مكررة.', w: { tech: 1, money: 0.2 } },
  { en: 'Open the windows each morning for fresh air.', ar: 'افتح الشبابيك كل صبح عشان يدخل هواء منعش.', w: { home: 1, weather: 0.5, health: 0.3 } },
];

// query chips: authored topic vectors. Most are phrased to DIFFER in words from the matching card
// (so keyword search fails but meaning search wins). Last one is out-of-scope on purpose.
const QUERIES = [
  { en: 'What should I feed my cat?', ar: 'وش أطعم قطتي؟', w: { pets: 1, food: 0.7 } },
  { en: 'Why does my plant look sick?', ar: 'ليش نبتتي شكلها تعبان؟', w: { plants: 1, health: 0.3 } },
  { en: 'A good way to start my morning?', ar: 'كيف أبدأ يومي الصبح صح؟', w: { health: 1, drink: 0.4, sleep: 0.3 } },
  { en: 'How can I remember what I study?', ar: 'كيف أتذكر اللي أذاكره؟', w: { study: 1, sleep: 0.6 } },
  { en: 'Tips to spend less.', ar: 'نصائح أصرف فلوس أقل.', w: { money: 1 } },
  { en: 'How do I keep my computer safe?', ar: 'كيف أحمي كمبيوتري؟', w: { tech: 1 } },
  { en: 'Who painted the Mona Lisa?', ar: 'مين اللي رسم الموناليزا؟', w: { art: 1, history: 0.6 }, oos: true },
];

// ---- vectors ----
const D = TOPICS.length;
const vecOf = (w) => { const v = TOPICS.map(t => w[t] || 0); const n = Math.hypot(...v) || 1; return v.map(x => x / n); };
const cardVecs = CARDS.map(c => vecOf(c.w));
const queryVecs = QUERIES.map(q => vecOf(q.w));

// ---- PCA to 2D (fit on cards), so similar notes sit near each other ----
const mean = Array(D).fill(0);
cardVecs.forEach(v => v.forEach((x, i) => mean[i] += x / cardVecs.length));
const centered = cardVecs.map(v => v.map((x, i) => x - mean[i]));
// covariance DxD
const cov = Array.from({ length: D }, () => Array(D).fill(0));
centered.forEach(v => { for (let i = 0; i < D; i++) for (let j = 0; j < D; j++) cov[i][j] += v[i] * v[j] / centered.length; });
const matVec = (M, x) => M.map(row => row.reduce((s, c, i) => s + c * x[i], 0));
const unit = (x) => { const n = Math.hypot(...x) || 1; return x.map(v => v / n); };
function topEigen(M) {
  let x = unit(M.map((_, i) => Math.sin(i + 1) + 1.3)); // deterministic seed
  for (let it = 0; it < 300; it++) x = unit(matVec(M, x));
  const lambda = x.reduce((s, xi, i) => s + xi * matVec(M, x)[i], 0);
  return { vec: x, lambda };
}
const e1 = topEigen(cov);
const cov2 = cov.map((row, i) => row.map((c, j) => c - e1.lambda * e1.vec[i] * e1.vec[j])); // deflate
const e2 = topEigen(cov2);
const project = (v) => { const c = v.map((x, i) => x - mean[i]); return [c.reduce((s, x, i) => s + x * e1.vec[i], 0), c.reduce((s, x, i) => s + x * e2.vec[i], 0)]; };
let pc = cardVecs.map(project);
const qpc = queryVecs.map(project);
// scale all card xy into [0.07, 0.93]; queries use the same transform (clamped)
const xs = pc.map(p => p[0]), ys = pc.map(p => p[1]);
const sc = (arr) => { const lo = Math.min(...arr), hi = Math.max(...arr); return (val) => 0.07 + 0.86 * (hi === lo ? 0.5 : (val - lo) / (hi - lo)); };
const sx = sc(xs), sy = sc(ys);
const clamp = (v) => Math.max(0.02, Math.min(0.98, v));
const cardXY = pc.map(p => [+sx(p[0]).toFixed(3), +sy(p[1]).toFixed(3)]);
const queryXY = qpc.map(p => [+clamp(sx(p[0])).toFixed(3), +clamp(sy(p[1])).toFixed(3)]);

const round = (v) => v.map(x => +x.toFixed(3));
const data = {
  topics: TOPICS,
  cards: CARDS.map((c, i) => ({ en: c.en, ar: c.ar, vec: round(cardVecs[i]), xy: cardXY[i] })),
  queries: QUERIES.map((q, i) => ({ en: q.en, ar: q.ar, vec: round(queryVecs[i]), xy: queryXY[i], oos: !!q.oos })),
};
const out = 'window.EMBED_DATA = ' + JSON.stringify(data) + ';\n';
const dest = path.join(__dirname, '..', 'public', 'assets', 'embed.js');
fs.writeFileSync(dest, out);
console.log(`wrote ${dest} (${(Buffer.byteLength(out) / 1024).toFixed(1)} KB) — ${data.cards.length} cards, ${data.queries.length} queries, ${D} topics`);
