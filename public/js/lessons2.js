/* ============================================================================
 * COURSE 2 — "How AI Writes" (next-token prediction)
 * Bilingual EN/AR. Powered by a tiny in-browser n-gram model (window.LM).
 * A TOY: it shows only the core game — predict the next word, pick one, repeat.
 * ========================================================================== */
(function () {
  const App = window.App;
  if (!App) return;
  const h = App.h, t = App.t, L = App.L;
  const lang = () => App.lang;
  const LM = window.LM;

  // ---- shared bits ---------------------------------------------------------
  // hero prompts per language (chosen to align with the corpus so it feels alive)
  const SEED = () => t(L('the cat sat on the', 'القطة قعدت على'));
  const LOVE = () => t(L('i love to', 'أنا أحب'));

  function distFor(prompt, temp) {
    return LM.dist(['<s>', '<s>', ...LM.tokenize(prompt)], lang(), temp);
  }
  // pick the next token; keepEnd lets a sentence finish
  function pick(prompt, temp, greedy) {
    const d = LM.dist(['<s>', '<s>', ...LM.tokenize(prompt)], lang(), temp, { keepEnd: true });
    if (!d.length) return null;
    return greedy ? d[0].w : LM.sample(d);
  }
  // horizontal probability bars for [{w,p}]
  function wordBars(dist, k) {
    const wrap = h('div', { class: 'wbars' });
    (dist || []).slice(0, k || 5).forEach((it, i) => {
      const pct = Math.round(it.p * 100);
      wrap.appendChild(h('div', { class: 'wbar' + (i === 0 ? ' top' : '') },
        h('div', { class: 'wbar-w', dir: 'auto' }, it.w),
        h('div', { class: 'wbar-track' }, h('div', { class: 'wbar-fill', style: { width: Math.max(4, pct) + '%' } })),
        h('div', { class: 'wbar-p' }, pct + '%')));
    });
    return wrap;
  }
  // type words into el one at a time; self-clears if el leaves the DOM
  function typeOut(el, base, words, speed, onDone) {
    el.textContent = base;
    let i = 0;
    const timer = setInterval(() => {
      if (!document.contains(el)) { clearInterval(timer); return; }
      if (i >= words.length) { clearInterval(timer); onDone && onDone(); return; }
      el.textContent += (el.textContent ? ' ' : '') + words[i++];
    }, speed || 320);
    return timer;
  }

  // =========================================================================
  //  L0 — Intro: the trick behind chatbots
  // =========================================================================
  const wIntro = {
    id: 'w-intro', icon: '💬',
    title: L('How AI writes', 'كيف يكتب الذكاء الاصطناعي'),
    done: L('You saw the whole trick: a chatbot just guesses the next word, over and over.', 'شفت الحيلة كلها: روبوت الدردشة بس يخمّن الكلمة اللي بعدها، مرة ورا مرة.'),
    steps: [
      (s) => {
        s.kicker(L('Course 2 · How AI writes', 'المسار 2 · كيف يكتب الذكاء الاصطناعي'));
        s.title(L('The trick behind chatbots', 'الحيلة وراء روبوتات الدردشة'));
        s.lede(L('ChatGPT and your phone keyboard do the same little thing: look at the words so far, and <b>guess the next one</b>.',
          'ChatGPT ولوحة مفاتيح جوالك يسوّون نفس الشي الصغير: يشوفون الكلام اللي انكتب لين الحين، و<b>يخمّنون اللي بعده</b>.'));
        s.p(L('Add that word, then guess again. Do it fast enough and a whole sentence appears.',
          'ضيف هذي الكلمة، وبعدين خمّن مرة ثانية. سوِّ كذا بسرعة كفاية، وبتلاقي جملة كاملة طلعت.'));
        // live auto-writing demo
        const out = h('div', { class: 'lm-sentence big', dir: 'auto' }, SEED());
        function run() {
          if (!document.contains(out)) return;
          const words = LM.generate(LM.tokenize(SEED()), 8, lang(), 0.6);
          typeOut(out, SEED(), words, 300, () => setTimeout(() => { if (document.contains(out)) run(); }, 1400));
        }
        run();
        s.widget(h('div', {}, out, h('div', { class: 'lm-cap' }, t(L('watch it write, one word at a time', 'شوفه وهو يكتب، كلمة كلمة')))));
        s.note(L('This is a <b>tiny toy</b>. Real chatbots add huge data and more tricks — but the heart is exactly this: <b>predict the next word, pick one, repeat.</b>',
          'هذا <b>نموذج صغير للّعب</b>. روبوتات الدردشة الحقيقية تضيف بيانات ضخمة وحيل أكثر، بس القلب هو هذا بالضبط: <b>توقّع الكلمة اللي بعدها، اختار واحدة، كرّر.</b>'));
      },
      (s) => {
        s.kicker(L('You already know this', 'إنت عارف هذا خلاص'));
        s.title(L('Reading → writing', 'من القراءة إلى الكتابة'));
        s.lede(L('In Course 1 you taught a machine to <b>read</b> a digit. Now it will <b>write</b> — and it’s the same idea pointed at words.',
          'في المسار الأول علّمت آلة <b>تقرا</b> رقم. الحين بتكتب، ونفس الفكرة بس موجّهة للكلمات.'));
        s.quiz({
          question: L('How does a chatbot write a whole sentence?', 'كيف روبوت الدردشة يكتب جملة كاملة؟'),
          xp: 12,
          options: [
            { t: L('By guessing the next word, over and over', 'بإنه يخمّن الكلمة اللي بعدها، مرة ورا مرة'), ok: true, why: L('That’s the whole engine. Everything in this course is a deeper look at that one loop.', 'هذا المحرّك كله. كل اللي في المسار هذا مجرد نظرة أعمق للحلقة الواحدة هذي.') },
            { t: L('It copies a sentence from a giant list', 'ينسخ جملة من قائمة عملاقة'), why: L('No list — it builds each sentence fresh, one predicted word at a time.', 'ما فيه قائمة، هو يبني كل جملة من الأول، كلمة متوقَّعة في كل مرة.') },
            { t: L('It plans the full sentence first, then writes', 'يخطّط الجملة كلها الأول وبعدين يكتب'), why: L('It mostly works left to right: the next word, then the next.', 'هو يشتغل غالبًا من الشمال لليمين: الكلمة اللي بعدها، وبعدها اللي بعدها.') },
          ],
        });
      },
    ],
  };

  // =========================================================================
  //  L1 — Predict the next word (the core game)
  // =========================================================================
  const wPredict = {
    id: 'w-predict', icon: '🎯',
    title: L('Predict the next word', 'توقّع الكلمة التالية'),
    done: L('You built a sentence the way a model does — one most-likely word at a time.', 'بنيت جملة زي ما النموذج يسوّي: كل مرة كلمة واحدة، هي الأرجح.'),
    steps: [
      (s) => {
        s.kicker(L('The core game', 'اللعبة الأساسية'));
        s.title(L('Score every word, pick a likely one', 'اعطِ درجة لكل كلمة، واختار الأرجح'));
        s.lede(L('Given the words so far, the model scores which word comes next. The bars show how sure it is.',
          'بناءً على الكلام لين الحين، النموذج يعطي درجة لكل كلمة ممكن تجي بعد كذا. والأشرطة توريك هو واثق قد وش.'));
        s.p(L('Tap <b>next word</b> a few times and watch it build a sentence.',
          'دوس على <b>الكلمة التالية</b> كذا مرة وشوفه وهو يبني جملة.'));
        let prompt = SEED();
        const sent = h('div', { class: 'lm-sentence', dir: 'auto' }, prompt);
        const bars = h('div');
        function refresh() { bars.innerHTML = ''; bars.appendChild(wordBars(distFor(prompt, 0.7), 5)); }
        const next = h('button', { class: 'btn btn-primary' }, t(L('next word →', 'الكلمة التالية ←')));
        const reset = h('button', { class: 'btn' }, t(L('reset', 'إعادة')));
        next.addEventListener('click', () => {
          const w = pick(prompt, 0.7, true);
          if (!w || w === '</s>') { next.disabled = true; s.setHint(L('A full sentence! Reset to try again.', 'جملة كاملة! ابدأ من الأول وجرّب مرة ثانية.')); return; }
          prompt += ' ' + w; sent.textContent = prompt; refresh();
          if (window.Effects && Effects.sound && Effects.sound.tick) Effects.sound.tick();
        });
        reset.addEventListener('click', () => { prompt = SEED(); sent.textContent = prompt; next.disabled = false; s.setHint(''); refresh(); });
        refresh();
        s.widget(h('div', {}, sent, bars, h('div', { class: 'lm-controls' }, next, reset)));
        s.note(L('Same move as your digit reader: it scored <b>10 digits</b> and picked the top. This scores <b>words</b> and picks the top — just many more options.',
          'نفس حركة قارئ الأرقام: عطى درجة لـ<b>10 أرقام</b> واختار الأعلى. هذا يعطي درجة <b>للكلمات</b> ويختار الأعلى، بس الخيارات أكثر بكثير.'));
      },
      (s) => {
        s.kicker(L('Sound familiar?', 'شكله مألوف؟'));
        s.title(L('Those bars are softmax', 'الأشرطة هذي هي softmax'));
        s.lede(L('Turning scores into a set of percentages that add up to 100% — that’s the exact same <b>softmax</b> that read your drawn digit.',
          'تحويل الدرجات لنسب مئوية مجموعها 100% هو نفسه <b>softmax</b> اللي قرا الرقم اللي رسمته.'));
        s.quiz({
          question: L('To choose the next word, the model…', 'عشان يختار الكلمة اللي بعدها، النموذج…'),
          xp: 12,
          options: [
            { t: L('scores all candidate words, then picks a likely one', 'يعطي درجة لكل الكلمات المرشّحة، وبعدين يختار الأرجح'), ok: true, why: L('Exactly — score → softmax → pick. The same machine as the digit classifier, new output.', 'بالضبط: درجة ← softmax ← اختيار. نفس آلة مصنّف الأرقام، بس بناتج جديد.') },
            { t: L('always picks the single rarest word', 'يختار دايمًا أندر كلمة'), why: L('The opposite — it leans toward <em>likely</em> words, not rare ones.', 'بالعكس، هو يميل للكلمات <em>المرجّحة</em>، مو النادرة.') },
            { t: L('asks a human which word to use', 'يسأل واحد بني آدم أي كلمة يستخدم'), why: L('No human in the loop — it’s the model’s own scores.', 'ما فيه أحد في الموضوع، هذي درجات النموذج هو نفسه.') },
          ],
        });
      },
    ],
  };

  // =========================================================================
  //  L2 — Words become numbers (tokens)
  // =========================================================================
  const wTokens = {
    id: 'w-tokens', icon: '🔤',
    title: L('Words become numbers', 'الكلمات تصير أرقام'),
    done: L('Text became tokens — numbered cards — exactly like pixels became 784 numbers.', 'النص صار توكنات، يعني كروت مرقّمة، بالضبط زي ما البكسلات صارت 784 رقم.'),
    steps: [
      (s) => {
        s.kicker(L('First step, always', 'الخطوة الأولى، دايمًا'));
        s.title(L('A machine can’t read letters — only numbers', 'الآلة ما تقرا الحروف، تقرا الأرقام بس'));
        s.lede(L('Just like a picture became 784 numbers, a sentence becomes a row of numbered pieces called <b>tokens</b>.',
          'زي ما الصورة صارت 784 رقم، الجملة تصير صفّ من القطع المرقّمة اسمها <b>التوكنات (tokens)</b>، يعني المقاطع أو الكلمات.'));
        s.p(L('Each word gets an ID — its seat number in the model’s vocabulary.',
          'كل كلمة تاخذ رقم تعريفي، يعني رقم كرسيها في قاموس النموذج.'));
        const phrase = t(L('the cat sat on the mat', 'القطة قعدت على الحصيرة'));
        const toks = LM.tokenize(phrase);
        const ids = {};
        const grid = h('div', { class: 'tok-row', dir: 'auto' });
        toks.forEach((w) => {
          if (ids[w] == null) ids[w] = 100 + Object.keys(ids).length; // stable demo IDs
          grid.appendChild(h('div', { class: 'tok' }, h('div', { class: 'tok-w' }, w), h('div', { class: 'tok-id' }, '#' + ids[w])));
        });
        s.widget(h('div', {}, h('div', { class: 'lm-sentence', dir: 'auto' }, phrase),
          h('div', { class: 'lm-cap' }, t(L('↓ split into tokens, each with an ID', '↓ تتقسّم لتوكنات، كل واحد له رقمه'))), grid));
        s.note(L('Notice the two “the”s share one ID — same word, same number. The model only ever sees the <b>numbers</b>.',
          'شوف بتلاقي الكلمة المتكرّرة تاخذ نفس الرقم: نفس الكلمة، نفس الرقم. والنموذج ما يشوف غير <b>الأرقام</b>.'));
      },
      (s) => {
        s.kicker(L('Why bother', 'ليش نسوّي كذا'));
        s.title(L('Numbers in, numbers out', 'أرقام داخلة، أرقام طالعة'));
        s.lede(L('Tokens let the model do math on language — add, weigh, score — the only thing it knows how to do.',
          'التوكنات تخلّي النموذج يسوّي حساب على اللغة، من جمع ووزن ودرجات، وهذا كل اللي يعرف يسوّيه.'));
        s.quiz({
          question: L('Before a model can use a sentence, it must first…', 'قبل ما النموذج يقدر يستخدم الجملة، لازم الأول…'),
          xp: 12,
          options: [
            { t: L('turn each word into a number (a token)', 'يحوّل كل كلمة لرقم (توكن)'), ok: true, why: L('Always step one — pixels or words, you turn the thing into numbers first.', 'هذي الخطوة الأولى دايمًا: بكسلات أو كلمات، تحوّل الشي لأرقام الأول.') },
            { t: L('check the spelling against a dictionary', 'يراجع الإملاء في القاموس'), why: L('It doesn’t spell-check — it just needs numbers to compute on.', 'هو ما يراجع الإملاء، هو بس محتاج أرقام يحسب عليها.') },
            { t: L('translate it into English first', 'يترجمها للإنجليزي الأول'), why: L('No translation needed — tokens work in any language.', 'ما فيه ترجمة، التوكنات تشتغل بأي لغة.') },
          ],
        });
      },
    ],
  };

  // =========================================================================
  //  L3 — Context changes the guess
  // =========================================================================
  const wContext = {
    id: 'w-context', icon: '🧩',
    title: L('Context changes the guess', 'السياق يغيّر التخمين'),
    done: L('You saw it: more context, a sharper guess. The words before steer what comes next.', 'شفتها: سياق أكثر، تخمين أدقّ. الكلام اللي قبل يوجّه اللي جاي.'),
    steps: [
      (s) => {
        s.kicker(L('Context is everything', 'السياق هو كل شي'));
        s.title(L('The words before steer the next one', 'الكلام اللي قبل يوجّه اللي بعده'));
        s.lede(L('Give the model almost nothing and its guess is broad. Add a word of context and the guess snaps into focus.',
          'اعطِ النموذج شي قليل مرة يصير تخمينه واسع. ضيف كلمة سياق، يتركّز التخمين على طول.'));
        s.p(L('Toggle the context word and watch the bars change.',
          'بدّل كلمة السياق وشوف على الأشرطة وهي تتغيّر.'));
        const broad = t(L('is', 'أنا أحب'));
        const rich = t(L('today is', 'أنا أحب أقرأ'));
        let on = true;
        const promptEl = h('div', { class: 'lm-sentence', dir: 'auto' });
        const bars = h('div');
        function refresh() {
          const p = on ? rich : broad;
          promptEl.innerHTML = '';
          promptEl.appendChild(h('span', { class: 'ctx-faint' }, on ? t(L('…', '…')) : ''));
          promptEl.appendChild(document.createTextNode(' ' + p + ' '));
          promptEl.appendChild(h('span', { class: 'ctx-blank' }, '___'));
          bars.innerHTML = ''; bars.appendChild(wordBars(distFor(p, 0.7), 6));
        }
        const toggle = h('button', { class: 'btn' }, '');
        function syncLabel() { toggle.textContent = t(on ? L('remove context', 'شيل السياق') : L('add context', 'ضيف السياق')); }
        toggle.addEventListener('click', () => { on = !on; syncLabel(); refresh(); });
        syncLabel(); refresh();
        s.widget(h('div', {}, promptEl, bars, h('div', { class: 'lm-controls' }, toggle)));
        s.note(L('More context = fewer, better guesses. It’s the same as Course 1: <b>change the inputs, change the output.</b>',
          'سياق أكثر = تخمينات أقل وأحسن. نفس حكاية المسار الأول: <b>غيّر المدخلات، يتغيّر الناتج.</b>'));
      },
      (s) => {
        s.kicker(L('The big idea', 'الفكرة الكبيرة'));
        s.title(L('Same word, different next', 'نفس الكلمة، اللي بعدها مختلف'));
        s.lede(L('“is” alone could go anywhere. “today is” leans hard toward weather words.',
          '«أنا أحب» ممكن تكمّل بأي شي. بس «أنا أحب أقرأ» تروح على طول ناحية «كتاب».'));
        s.quiz({
          question: L('Why does the model guess differently after adding a word?', 'ليش النموذج يخمّن بشكل مختلف بعد ما تضيف كلمة؟'),
          xp: 12,
          options: [
            { t: L('the words before it change the prediction', 'الكلام اللي قبلها يغيّر التخمين'), ok: true, why: L('Yes — the model always reads the context first. New context, new scores.', 'إي، النموذج يقرا السياق الأول دايمًا. سياق جديد، درجات جديدة.') },
            { t: L('it forgets the old word', 'ينسى الكلمة القديمة'), why: L('Opposite — it <em>uses</em> every word it can see.', 'بالعكس، هو <em>يستخدم</em> كل كلمة شايفها.') },
            { t: L('it picks at random each time', 'يختار بالعشوائي كل مرة'), why: L('Not random — the context tilts the odds.', 'مو عشوائي، السياق يميل بالاحتمالات.') },
          ],
        });
      },
    ],
  };

  // =========================================================================
  //  L4 — Reading is training
  // =========================================================================
  const wReading = {
    id: 'w-reading', icon: '📚',
    title: L('Reading is training', 'القراءة هي التدريب'),
    done: L('You watched reading become counts. The text is its own answer key — no teacher needed.', 'شفت القراءة تتحوّل لعدّ. النص نفسه هو مفتاح إجاباته، من غير مدرّس.'),
    steps: [
      (s) => {
        s.kicker(L('Where the skill comes from', 'المهارة هذي جاية من وين'));
        s.title(L('It learns by reading — and counting', 'يتعلّم بالقراءة والعدّ'));
        s.lede(L('To learn what word comes next, the model reads piles of text and <b>tallies</b> what actually followed what.',
          'عشان يتعلّم الكلمة اللي بعدها، النموذج يقرا كومة نصوص و<b>يعدّ</b> وش اللي جا بعد وش فعلًا.'));
        s.p(L('Press <b>read</b> and watch it count what comes after “<span dir="ltr">on the</span>”.',
          'دوس <b>اقرأ</b> وشوفه وهو يعدّ اللي يجي بعد «على».'));
        const corpus = lang() === 'ar'
          ? ['القطة قعدت على الحصيرة', 'الكلب قعد على الحصيرة', 'قطة قعدت على السجادة', 'القطة نامت على الحصيرة']
          : ['the cat sat on the mat', 'the dog sat on the mat', 'a cat sat on the rug', 'the cat slept on the mat'];
        const ctx = lang() === 'ar' ? 'على' : 'on the';
        const lines = h('div', { class: 'read-lines' });
        const counts = {};
        const tally = h('div');
        function nextAfter(sentence) {
          const toks = LM.tokenize(sentence); const c = LM.tokenize(ctx);
          for (let i = 0; i + c.length < toks.length; i++) {
            if (c.every((w, j) => toks[i + j] === w)) return toks[i + c.length];
          }
          return null;
        }
        const lineEls = corpus.map((sLine) => { const el = h('div', { class: 'read-line dim', dir: 'auto' }, sLine); lines.appendChild(el); return el; });
        function renderTally() {
          const arr = Object.entries(counts).sort((a, b) => b[1] - a[1]);
          const max = Math.max(1, ...arr.map(e => e[1]));
          tally.innerHTML = '';
          tally.appendChild(h('div', { class: 'lm-cap' }, t(L('after “on the” →', 'بعد «على» ←'))));
          arr.forEach(([w, c]) => tally.appendChild(h('div', { class: 'wbar' },
            h('div', { class: 'wbar-w', dir: 'auto' }, w),
            h('div', { class: 'wbar-track' }, h('div', { class: 'wbar-fill', style: { width: Math.round(c / max * 100) + '%' } })),
            h('div', { class: 'wbar-p' }, '×' + c))));
        }
        let i = 0;
        const read = h('button', { class: 'btn btn-primary' }, t(L('read →', 'اقرأ ←')));
        read.addEventListener('click', () => {
          if (i >= corpus.length) { read.disabled = true; s.setHint(L('Read it all — those tallies ARE the prediction.', 'قرأها كلها. العدّ هذا هو التخمين نفسه.')); return; }
          lineEls[i].classList.remove('dim'); lineEls[i].classList.add('lit');
          const w = nextAfter(corpus[i]); if (w) counts[w] = (counts[w] || 0) + 1;
          i++; renderTally();
        });
        renderTally();
        s.widget(h('div', {}, lines, h('div', { class: 'lm-controls' }, read), tally));
        s.note(L('That tally <b>is</b> the model’s guess — “mat” came up most, so “mat” wins. <b>Reading = counting what comes next.</b>',
          'العدّ هذا <b>هو</b> تخمين النموذج: «الحصيرة» تكرّرت أكثر، فتكسب «الحصيرة». <b>القراءة = عدّ اللي يجي بعده.</b>'));
      },
      (s) => {
        s.kicker(L('The training loop, again', 'حلقة التدريب، مرة ثانية'));
        s.title(L('No teacher required', 'ما فيه داعي لمدرّس'));
        s.lede(L('Every sentence already contains its own answers: the next word is the label. Guess it, check, adjust — the loop from Course 1.',
          'كل جملة فيها إجاباتها أصلًا: الكلمة اللي بعدها هي التسمية. خمّنها، تأكّد، عدّل، نفس حلقة المسار الأول.'));
        s.quiz({
          question: L('How does the model learn which word comes next?', 'كيف النموذج يتعلّم أي كلمة تجي بعدين؟'),
          xp: 12,
          options: [
            { t: L('by reading lots of text, where the next word is already there', 'بإنه يقرا نصوص كثير، واللي بعدها موجودة فيها أصلًا'), ok: true, why: L('Right — the text grades itself. That’s why models can train on the whole internet without humans labeling it.', 'صح، النص يصحّح نفسه. عشان كذا النماذج تقدر تتدرّب على الإنترنت كله من غير ما حد يوسمه.') },
            { t: L('people hand-write every answer for it', 'ناس تكتب له كل إجابة بيدها'), why: L('Far too slow — the trick is the text labels itself.', 'هذا بطيء جدًا، الحيلة إن النص يوسم نفسه.') },
            { t: L('it guesses once and never changes', 'يخمّن مرة وما يتغيّر أبد'), why: L('It adjusts over and over — guess, check, nudge.', 'هو يعدّل مرة ورا مرة: خمّن، تأكّد، ظبّط.') },
          ],
        });
      },
    ],
  };

  // =========================================================================
  //  L5 — The creativity knob (temperature)
  // =========================================================================
  const wTemp = {
    id: 'w-temp', icon: '🎛️',
    title: L('The creativity knob', 'مقبض الإبداع'),
    done: L('You turned the temperature: low is safe and repetitive, high is wild and surprising.', 'لفّيت الحرارة: المنخفضة آمنة ومكرّرة، والعالية جامحة ومفاجئة.'),
    steps: [
      (s) => {
        s.kicker(L('One knob, big effect', 'مقبض واحد، أثر كبير'));
        s.title(L('Safe… or wild?', 'آمن… ولّا جامح؟'));
        s.lede(L('A dial called <b>temperature</b> decides how risky the model plays. Low = always the safest word. High = it gambles.',
          'فيه مقبض اسمه <b>الحرارة</b> يحدّد النموذج يجازف قد وش. منخفض = أأمن كلمة دايمًا. مرتفع = يقامر.'));
        s.p(L('Slide it and watch the bars. Then hit <b>write</b> a few times at each end.',
          'حرّكه وشوف الأشرطة. وبعدين دوس <b>اكتب</b> كذا مرة عند كل طرف.'));
        let temp = 0.7;
        const seed = SEED();
        const bars = h('div');
        const out = h('div', { class: 'lm-sentence', dir: 'auto' }, seed);
        function refresh() { bars.innerHTML = ''; bars.appendChild(wordBars(distFor(seed, temp), 5)); }
        const slider = h('input', { type: 'range', min: 0.2, max: 1.6, step: 0.05, value: temp, style: { flex: '1' } });
        const valLab = h('span', { class: 'val' }, temp.toFixed(2));
        slider.addEventListener('input', () => { temp = +slider.value; valLab.textContent = temp.toFixed(2); refresh(); });
        const write = h('button', { class: 'btn btn-primary' }, t(L('write ✨', 'اكتب ✨')));
        write.addEventListener('click', () => { out.textContent = seed + ' ' + LM.generate(LM.tokenize(seed), 9, lang(), temp).join(' '); });
        refresh();
        s.widget(h('div', {}, out,
          h('div', { class: 'slider-row', style: { gridTemplateColumns: 'auto 1fr 46px', marginBlock: '10px' } },
            h('label', {}, t(L('temperature', 'الحرارة'))), slider, valLab),
          bars, h('div', { class: 'lm-controls' }, write)));
        s.note(L('Low temperature plays it safe and can sound repetitive. High temperature is creative — but can wander into nonsense. It’s a behavior knob, just like the <b>learning-rate</b> slider.',
          'الحرارة المنخفضة تلعب بأمان وممكن تطلع مكرّرة. والعالية مبدِعة، بس ممكن تشرد لكلام ما له معنى. هذا مقبض سلوك، بالضبط زي مقبض <b>معدّل التعلّم</b>.'));
      },
      (s) => {
        s.kicker(L('Mind the dial', 'خلّي بالك من المقبض'));
        s.title(L('Risk vs. reliability', 'مجازفة مقابل أمان'));
        s.lede(L('Same model, same prompt — the knob alone changes the personality of the writing.',
          'نفس النموذج، ونفس المدخل، المقبض لوحده يغيّر شخصية الكتابة.'));
        s.quiz({
          question: L('You crank the creativity knob way up. What happens?', 'ترفع مقبض الإبداع لأقصاه. وش يصير؟'),
          xp: 12,
          options: [
            { t: L('it takes more risks — surprising, sometimes nonsense', 'يجازف أكثر: مفاجئ، وأحيانًا ما له معنى'), ok: true, why: L('Right — high temperature flattens the odds, so rare words sneak in. Great for ideas, risky for facts.', 'صح، الحرارة العالية تسطّح الاحتمالات، فالكلمات النادرة تتسلّل. ممتازة للأفكار، خطيرة للحقائق.') },
            { t: L('it becomes more accurate and factual', 'يصير أدقّ وأقرب للحقيقة'), why: L('Usually the opposite — more risk means more mistakes.', 'بالعكس غالبًا، مجازفة أكثر معناها غلط أكثر.') },
            { t: L('nothing changes at all', 'ما فيه شي يتغيّر أبد'), why: L('Watch the bars flatten as you raise it — the choices spread out.', 'شوف الأشرطة وهي تتسطّح كل ما ترفعه، الخيارات تتوزّع.') },
          ],
        });
      },
    ],
  };

  // =========================================================================
  //  L6 — Your tiny writer (lab) + confidence ≠ truth + badge
  // =========================================================================
  const wLab = {
    id: 'w-lab', icon: '✍️',
    title: L('Your tiny writer', 'كاتبك الصغير'),
    done: L('🎓 You built a writer that predicts word by word — the beating heart of every chatbot.', '🎓 بنيت كاتب يتوقّع كلمة كلمة، القلب النابض لكل روبوت دردشة.'),
    steps: [
      (s) => {
        s.kicker(L('Put it together', 'لمّها مع بعض'));
        s.title(L('Press write. Watch it think.', 'دوس اكتب. وشوفه وهو يفكّر.'));
        s.lede(L('Pick a start, hit <b>write</b>, and watch your model generate word by word — predicting, picking, repeating.',
          'اختار بداية، دوس <b>اكتب</b>، وشوف نموذجك وهو يولّد كلمة كلمة: يتوقّع، يختار، يكرّر.'));
        const seeds = lang() === 'ar'
          ? ['القطة قعدت على', 'كان يا ما كان', 'أنا أحب', 'الجو اليوم']
          : ['the cat sat on the', 'once upon a', 'i love to', 'the weather today is'];
        let seed = seeds[0];
        const out = h('div', { class: 'lm-sentence big', dir: 'auto' }, seed);
        const bars = h('div');
        const chips = h('div', { class: 'seed-chips' });
        seeds.forEach((sd) => { const c = h('button', { class: 'seed-chip' + (sd === seed ? ' on' : '') }, sd); c.addEventListener('click', () => { seed = sd; out.textContent = sd; bars.innerHTML = ''; chips.querySelectorAll('.seed-chip').forEach(x => x.classList.remove('on')); c.classList.add('on'); }); chips.appendChild(c); });
        let timer = null;
        const write = h('button', { class: 'btn btn-primary' }, t(L('write ✨', 'اكتب ✨')));
        write.addEventListener('click', () => {
          if (timer) clearInterval(timer);
          let prompt = seed; out.textContent = seed; let n = 0;
          timer = setInterval(() => {
            if (!document.contains(out) || n++ >= 10) { clearInterval(timer); s.gate(true); return; }
            const d = distFor(prompt, 0.85);
            bars.innerHTML = ''; bars.appendChild(wordBars(d, 4));
            const w = pick(prompt, 0.85, false);
            if (!w || w === '</s>') { clearInterval(timer); s.gate(true); return; }
            prompt += ' ' + w; out.textContent = prompt;
          }, 520);
          App.addXP && App.addXP(10);
        });
        s.widget(h('div', {}, chips, out, bars, h('div', { class: 'lm-controls' }, write)));
        s.note(L('It sounds fluent — but it only picks <b>likely</b> words, never <b>true</b> ones. That gap is why chatbots can confidently make things up.',
          'كلامه يطلع فصيح، بس هو يختار الكلمات <b>المرجّحة</b> بس، مو <b>الصح</b>. الفجوة هذي هي سبب إن روبوتات الدردشة تختلق أشياء وهي واثقة.'));
      },
      (s) => {
        s.kicker(L('The honest truth', 'الحقيقة بصراحة'));
        s.title(L('Fluent is not the same as true', 'الفصاحة مو معناها الصح'));
        s.lede(L('Your writer always sounds sure of itself. Confidence comes from <b>likelihood</b>, not from knowing facts.',
          'كاتبك يبان واثق دايمًا. الثقة جاية من <b>الأرجحية</b>، مو من إنه عارف الحقائق.'));
        s.quiz({
          question: L('Your tiny writer sounds fluent but states something false. Why?', 'كاتبك الصغير كلامه فصيح بس يقول شي غلط. ليش؟'),
          xp: 20,
          options: [
            { t: L('it predicts likely-sounding words, not checked facts', 'يتوقّع كلمات شكلها مرجّح، مو حقائق متأكّد منها'), ok: true, why: L('That’s the big lesson: an LLM is a <b>next-word predictor</b>. Fluency comes from patterns, not truth — so always verify what it says. You now understand the heart of ChatGPT.', 'هذا الدرس الأكبر: النموذج اللغوي <b>متنبّئ بالكلمة اللي بعدها</b>. الفصاحة جاية من الأنماط، مو من الحقيقة، فتأكّد دايمًا من اللي يقوله. إنت الحين فاهم قلب ChatGPT.') },
            { t: L('someone typed the wrong answer into it', 'حد كتب له الإجابة الغلط داخله'), why: L('No one types answers in — it generates them from patterns.', 'ما فيه حد يكتب الإجابات، هو يولّدها من الأنماط.') },
            { t: L('its temperature is broken', 'حرارته خربانة'), why: L('Even at low temperature it can be fluent and wrong — likelihood isn’t truth.', 'حتى لو الحرارة منخفضة ممكن يطلع فصيح وغلط، الأرجحية مو حقيقة.') },
          ],
        });
        s.note(L('🎓 You just built the beating heart of a chatbot: <b>predict the next word, pick one, repeat.</b> Finish to claim your badge.',
          '🎓 إنت تو ما بنيت القلب النابض لروبوت الدردشة: <b>توقّع الكلمة اللي بعدها، اختار واحدة، كرّر.</b> كمّل عشان تاخذ وسامك.'));
      },
    ],
  };

  const C2 = [wIntro, wPredict, wTokens, wContext, wReading, wTemp, wLab];
  C2.forEach((l) => l.course = 'llm');
  App.registerCourses([{ id: 'llm', n: 2, title: L('How AI writes', 'كيف يكتب الذكاء الاصطناعي'), sub: L('The same trick — now on words.', 'نفس الحيلة، بس على الكلمات.') }]);
  App.registerLessons(C2);
})();
