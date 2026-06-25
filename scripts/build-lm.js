#!/usr/bin/env node
// Builds a tiny bilingual n-gram language model for Course 2 ("How AI Writes").
// Output: public/assets/lm.js  -> window.LM_DATA = { en:{uni,bi,tri}, ar:{uni,bi,tri} }
// Word-level trigram with backoff. Stores top-K next tokens + counts per context so the
// runtime can apply temperature. No dependencies. This is a TOY — it only shows the core
// game (predict next, pick one, repeat), not a real LLM.
const fs = require('fs');
const path = require('path');

// ---- Curated corpus, written in short friendly sentences with heavy shared prefixes
//      so the next-word demo feels alive on the prompts the lessons use. ----
const EN = [
  'the cat sat on the mat and closed its eyes',
  'the cat sat on the warm windowsill in the sun',
  'the cat sat on the soft blanket by the fire',
  'the cat chased the little red ball across the room',
  'the cat drank the warm milk and fell asleep',
  'my cat loves to sleep all day long',
  'my cat loves to play with a ball of yarn',
  'the little dog ran across the green field',
  'the little dog wagged its tail and barked',
  'the happy dog ran to fetch the stick',
  'once upon a time there was a little girl',
  'once upon a time there was a brave knight',
  'once upon a time in a small quiet village',
  'once upon a time a clever fox lived in the forest',
  'once upon a time a kind old woman baked bread',
  'i love to read a good book before bed',
  'i love to drink hot tea in the morning',
  'i love to walk in the rain with my friend',
  'i love to listen to music when i work',
  'i love to watch the stars at night',
  'she opened the door and smiled at me',
  'she opened the window to feel the cool breeze',
  'she opened the old book and began to read',
  'he opened the box and found a small gift',
  'he opened his eyes and saw the morning light',
  'the weather today is sunny and warm and clear',
  'the weather today is cold and grey and rainy',
  'the sky is blue and the sun is bright',
  'the sky is dark and full of bright stars',
  'the rain fell softly on the quiet street',
  'we walked along the beach as the sun set',
  'we sat by the river and shared a meal',
  'they built a small house at the edge of the wood',
  'the children played in the park until dark',
  'the old man told a story about the sea',
  'machine learning is just learning from many examples',
  'a model learns by guessing and slowly improving',
  'the model predicts the next word again and again',
  'a neural network turns everything into numbers first',
  'training is a loop of guess and check and fix',
  'the sun rises in the east every single morning',
  'the moon goes around the earth once a month',
  'water is made of hydrogen and oxygen',
  'honey never really goes bad if you keep it sealed',
  'a year on earth is about three hundred days',
  'tea tastes better when the water is truly hot',
  'a good friend will always tell you the truth',
  'practice a little every day and you will improve',
  'the best way to learn is to play and try',
  'every long journey starts with one small step',
];
const AR = [
  'القطة قعدت على الحصيرة وغمّضت عينيها',
  'القطة قعدت على حافة النافذة الدافئة في الشمس',
  'القطة قعدت على البطانية الناعمة جنب النار',
  'القطة جرت ورا الكرة الحمراء الصغيرة في الغرفة',
  'القطة شربت الحليب الدافئ ونامت بهدوء',
  'قطتي تحب تنام طول اليوم',
  'قطتي تحب تلعب بكرة الصوف',
  'الكلب الصغير جرى في الحقل الأخضر',
  'الكلب الصغير حرّك ذيله ونبح بفرح',
  'الكلب المبسوط جرى يجيب العصا',
  'كان يا ما كان في قديم الزمان بنت صغيرة',
  'كان يا ما كان في قديم الزمان فارس شجاع',
  'كان يا ما كان في قرية صغيرة هادئة',
  'كان يا ما كان ثعلب ذكي عايش في الغابة',
  'كان يا ما كان عجوز طيبة تخبز الخبز',
  'أنا أحب أقرأ كتاب حلو قبل النوم',
  'أنا أحب أشرب الشاي الحار في الصبح',
  'أنا أحب أمشي تحت المطر مع صاحبي',
  'أنا أحب أسمع الموسيقى وأنا أشتغل',
  'أنا أحب أشوف النجوم في الليل',
  'فتحت الباب وابتسمت لي بلطف',
  'فتحت الشباك عشان تحس بالهواء البارد',
  'فتحت الكتاب القديم وبدأت تقرأ',
  'فتح الصندوق ولقى هدية صغيرة',
  'فتح عينيه وشاف نور الصبح',
  'الجو اليوم مشمس ودافئ وصافي',
  'الجو اليوم بارد ورمادي وممطر',
  'السماء زرقاء والشمس ساطعة',
  'السماء مظلمة ومليانة نجوم لامعة',
  'المطر ينزل بهدوء على الشارع الساكن',
  'مشينا على الشاطئ والشمس تغرب',
  'قعدنا جنب النهر وتشاركنا أكلة',
  'بنوا بيت صغير عند طرف الغابة',
  'الأطفال لعبوا في الحديقة لين ما ظلمت الدنيا',
  'الرجّال العجوز حكى قصة عن البحر',
  'تعلّم الآلة ببساطة هو التعلم من أمثلة كثيرة',
  'النموذج يتعلم بالتخمين ويتحسن بالتدريج',
  'النموذج يخمّن الكلمة اللي جاية مرة ورا مرة',
  'الشبكة العصبية تحوّل كل شي لأرقام الأول',
  'التدريب حلقة من التخمين والمراجعة والتصحيح',
  'الشمس تشرق من الشرق كل صبح',
  'القمر يلف حول الأرض مرة كل شهر',
  'الماء يتكوّن من الهيدروجين والأكسجين',
  'العسل عمره ما يخرب لو حفظته مقفول',
  'السنة على الأرض حوالي ثلاثمئة يوم',
  'الشاي يصير ألذ لما الماء يصير حار جدًا',
  'الصاحب الحقيقي يقول لك الحقيقة دايمًا',
  'تدرّب شوي كل يوم وبتتحسن',
  'أحسن طريقة للتعلم إنك تلعب وتجرّب',
  'كل رحلة طويلة تبدأ بخطوة صغيرة واحدة',
];

const TOPK = 12;       // keep top-K next tokens per context
const MIN_CTX = 1;     // keep a context if it appears at least this many times

function tokenize(text) {
  // keep words; treat . , ؟ ! as their own tokens; lowercase latin
  return text
    .replace(/([.,!?؛،؟])/g, ' $1 ')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

// Weighted "hero" sentences create deliberate skew on the prompts the lessons use,
// so the temperature lesson visibly sharpens/flattens (equal counts would not).
const EN_HERO = [
  ['the cat sat on the mat and purred softly', 3],
  ['i love to read a good book by the window', 3],
  ['the sky is blue and bright and clear today', 3],
  ['the sky is grey just before the rain', 1],
  ['the sky is full of bright stars at night', 1],
];
const AR_HERO = [
  ['القطة قعدت على الحصيرة الناعمة وغمّضت عينيها', 3],
  ['أنا أحب أقرأ كتاب حلو جنب الشباك', 3],
  ['السماء زرقاء وصافية ومشرقة اليوم', 3],
  ['السماء رمادية قبل ما المطر ينزل', 1],
  ['السماء مليانة نجوم في الليل', 1],
];

function build(pairs) {
  const uni = {}, bi = {}, tri = {};
  for (const [s, w] of pairs) for (let rep = 0; rep < w; rep++) {
    const toks = ['<s>', '<s>', ...tokenize(s), '</s>'];
    for (let i = 0; i < toks.length; i++) {
      const w = toks[i];
      if (w === '<s>') continue;
      uni[w] = (uni[w] || 0) + 1;
      if (i >= 1 && toks[i - 1] !== '<s>') {
        const c1 = toks[i - 1];
        (bi[c1] = bi[c1] || {})[w] = (bi[c1][w] || 0) + 1;
      }
      if (i >= 2) {
        const c2 = toks[i - 2] + ' ' + toks[i - 1];
        (tri[c2] = tri[c2] || {})[w] = (tri[c2][w] || 0) + 1;
      }
    }
  }
  // prune to top-K per context, drop </s> as a visible word only at lookup time (keep here)
  const pack = (m) => {
    const out = {};
    for (const ctx in m) {
      const entries = Object.entries(m[ctx]).sort((a, b) => b[1] - a[1]).slice(0, TOPK);
      const total = entries.reduce((s, e) => s + e[1], 0);
      if (total >= MIN_CTX) out[ctx] = entries;     // [[word,count],...]
    }
    return out;
  };
  const uniTop = Object.entries(uni).sort((a, b) => b[1] - a[1]).slice(0, 60);
  return { uni: uniTop, bi: pack(bi), tri: pack(tri) };
}

const data = {
  en: build([...EN.map(s => [s, 1]), ...EN_HERO]),
  ar: build([...AR.map(s => [s, 1]), ...AR_HERO]),
};
const out = 'window.LM_DATA = ' + JSON.stringify(data) + ';\n';
const dest = path.join(__dirname, '..', 'public', 'assets', 'lm.js');
fs.writeFileSync(dest, out);
const kb = (Buffer.byteLength(out) / 1024).toFixed(1);
console.log(`wrote ${dest}  (${kb} KB)`);
console.log(`en: ${Object.keys(data.en.tri).length} trigram ctx, ${Object.keys(data.en.bi).length} bigram ctx`);
console.log(`ar: ${Object.keys(data.ar.tri).length} trigram ctx, ${Object.keys(data.ar.bi).length} bigram ctx`);
