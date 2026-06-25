# How to write text in this project

This app teaches AI to total beginners. **Every word a learner reads must be skimmable.**

Write for a restless brain that skips. Not a patient one that reads every line.

This applies to **all** user-facing copy — lessons, buttons, notes, the landing page — in **both** English and Arabic.

---

## The one rule

> Aim for **1–2 sentences per block.** Two lines is the sweet spot.
>
> Too long: a 4+ sentence wall. Too choppy: every sentence on its own line. Land in between.

---

## How to write

- **Short paragraphs, not fragments.** 1–2 sentences each (two lines is fine), then a break. Don't split every sentence onto its own line — that's as hard to read as a wall.
- **Bullets beat prose.** The moment you're listing 2+ things, make them bullets.
- **Front-load the point.** First line = the takeaway. Details after.
- **One bold phrase per block.** Gives the eye an anchor to land on.
- **Cut ruthlessly.** If a word can go, it goes. Half the length, twice the clarity.
- **Concrete beats abstract.** Lead with a real-life analogy (recipe → grams). Formula never.
- **A learner should "get it" from the bold + bullets alone** — without reading the rest.

---

## Before / after

**Before** — one wall of text (don't do this):

> A computer doesn't really "see" — it just does arithmetic. So step one is always the same: turn your thing into numbers, the way you'd convert a recipe into exact grams before a kitchen scale is any use. Happily, a picture is already numbers in disguise — zoom in far enough and every pixel is just a brightness value from 0 to 255.

**After** — skimmable (do this):

> A computer never really "sees." It just does math.
>
> So step one is always the same: **turn the thing into numbers** — like weighing a recipe in grams before the kitchen scale is any use.
>
> Good news — a picture is *already* numbers in disguise:
> - Zoom in far enough
> - Every pixel = one brightness value
> - `0` = black … `255` = white

---

## In code

Lesson text lives in `public/js/lessons.js`. Each step gets a builder `s`. Use:

- `s.lede(L(en, ar))` — the hook. 1–2 short sentences.
- `s.p(L(en, ar))` — a follow-up. 1–2 sentences (two lines is fine).
- `s.list([L(en, ar), …])` — bullets. Reach for these often.
- `s.note(L(en, ar))` — the "aha" takeaway box. 1–2 sentences.

Rules of thumb:

- Merge fragments that flow together — **two short sentences in one block** beats two one-line blocks.
- Any time you'd write "A, B, and C" in a sentence → `s.list()` instead.
- `L(en, ar)` must give **both** languages the same chunking. RTL Arabic needs the breathing room even more.

---

## Arabic voice — white Arabic, Saudi lean (عربية بيضاء بنكهة سعودية)

Our Arabic must read like **a Saudi wrote it** — not a translation engine, and **never Egyptian**. The base is **white Arabic** (the neutral, pan-Arab register), but the spoken flavor leans **Saudi/Gulf**. Lighter than classical فصحى, above any heavy local slang.

**The dial is hybrid:**

- **Hooks, notes, buttons, quiz prompts** → spoken & warm, **Saudi-leaning**. `s.lede`, `s.note`, CTAs. Saudi everyday words are welcome (`وش`، `كيف`، `الحين`، `زين`، `مرة`، `شوي`، `يسوّي`).
- **Explanations** → clean, simplified MSA. `s.p` and `s.list` bodies. Dialect-neutral, correct, but never stiff.
- **The test: say it out loud in a Saudi voice.** If a Saudi wouldn't say it that way, rewrite it.

**De-Egyptianize — swap on sight (✗ Egyptian → ✓ Saudi):**

| meaning | ✗ | ✓ |
|---|---|---|
| what / how / why | إيه / إزاي / ليه | وش / كيف / ليش |
| where / when / now | فين / إمتى / دلوقتي | وين / متى / الحين |
| this m / this f / these | ده / دي / دول | هذا / هذي / هذول |
| like this, so | كده | كذا |
| not / there isn't / nobody | مش / مفيش / محدش | مو / ما فيه / محّد |
| want | عايز / عاوز | أبي / يبي |
| do, make | يعمل / اعمل | يسوّي / سوِّ |
| look | بص / يبص | شوف / يشوف |
| became / so it becomes | بقى / يبقى | صار / يصير |
| thing | حاجة | شي |
| very / a lot / a little | قوي · كتير · شوية | مرة · كثير · شوي |
| really / also / at all | بجد · كمان · خالص | فعلاً · بعد · أبد |
| exactly (spelling) | بالظبط | بالضبط |
| room · today · bread | الأوضة · النهارده · العيش | الغرفة · اليوم · الخبز |
| water · sky · air | مي · السما · الهوا | ماء · السماء · الهواء |
| my/our X (بتاع) | الكمبيوتر بتاعي | كمبيوتري |

**Aspect:** drop the Egyptian present **بـ** (`بيكتب`→`يكتب`، `بنشوف`→`نشوف`، `بحب`→`أحب`). Turn the Egyptian future **هـ** into Gulf **بـ** or `راح` (`هتلاقي`→`بتلاقي`، `هنبني`→`بنبني`).

**KEEP — already Saudi, don't "fix":** `بس`، `زي`، `عشان`، `اللي`، `يلا`، `مين`، `خلاص`، `كفاية`، `فلوس`، `صاحبي`، `بكرة`، `يعني`، `حلو` (للطعم).

**Still kill the older slop tells:**

- `قم بـ + مصدر` → bare imperative. ✗ `قم بفتح` ✓ `افتح`
- `الخاص بك / الخاصة بك` → attached pronoun. ✗ `الملف الخاص بك` ✓ `ملفك`
- Over-possessing (“your/my” when it’s obvious) → just drop it.
- Comma-joined lists → repeat `و`. ✗ `مصر، قطر، والعراق` ✓ `مصر وقطر والعراق`
- Passive with a known doer → active. ✗ `يتم أخذ المدخلات` ✓ `تأخذ المدخلات`
- Connector spam (`وبالتالي`، `علاوة على ذلك`، `من قِبَل`) → cut, or fuse with a light `و / ثم`.
- `هذا الـ…` demonstrative spam (calqued from “this/that”) → `الـ` alone usually carries it.
- Heavy/long words → the short everyday one (`استخدم` not `قم باستعمال`).
- Gendered `أنتَ/أنتِ` pairs everywhere → stay neutral (مصدر / `يمكنك`).
- English em-dash inside Arabic → a comma or a rephrase; use Arabic punctuation `؟ ، ؛`.

**Glossary — keep these consistent everywhere:**
الكمبيوتر · الذكاء الاصطناعي · تعلّم الآلة · الخلية العصبية · الشبكة العصبية · بكسل · الوزن / الأوزان · التدريب · يتنبّأ / يخمّن · الأرقام · السطوع · المدخلات · الناتج · الطبقة

**Same chunking as English.** Never merge two English blocks into one Arabic wall — RTL needs the breathing room even more.

---

## Why

A wall of text reads as "this will be hard" and the learner bounces.

Short blocks + bullets read as "this is easy, I've got this" — and they keep going.

Make it feel easy.
