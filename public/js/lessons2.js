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
        s.title(L('You’ve seen this move before', 'شفت الحركة هذي من قبل'));
        s.lede(L('Score every option, then pick — it’s the <b>exact same move</b> your handwriting-reader made in Course 1, just with words instead of numbers.',
          'يعطي درجة لكل خيار، وبعدين يختار، <b>نفس الحركة بالضبط</b> اللي سوّاها قارئ خط اليد في المسار الأول، بس بكلمات بدل أرقام.'));
        s.quiz({
          question: L('To choose the next word, what does it do?', 'عشان يختار الكلمة اللي بعدها، وش يسوّي؟'),
          unlock: { term: L('language model', 'النموذج اللغوي'), def: L('a machine that predicts the next word, over and over. A big one is what powers ChatGPT — pros call it an <b>“LLM.”</b>', 'آلة تتوقّع الكلمة اللي بعدها، مرة ورا مرة. والكبير منها هو اللي يشغّل ChatGPT، ويسمّونه <b>«LLM».</b>') },
          options: [
            { t: L('Scores all the possible next words, then picks a likely one', 'يعطي درجة لكل الكلمات الممكنة، وبعدين يختار الأرجح'), ok: true, why: L('Exactly — score, then pick. Same machine as your digit reader, brand-new job.', 'بالضبط، يعطي درجة ثم يختار. نفس آلة قارئ الأرقام، بشغلة جديدة.') },
            { t: L('Always picks the single rarest word', 'يختار دايمًا أندر كلمة'), why: L('The opposite — it leans toward <em>likely</em> words, not rare ones.', 'بالعكس، يميل للكلمات <em>المرجّحة</em>، مو النادرة.') },
            { t: L('Asks a person which word to use', 'يسأل واحد أي كلمة يستخدم'), why: L('Nobody’s in the loop — these are the machine’s own scores.', 'ما فيه أحد في الموضوع، هذي درجات الآلة نفسها.') },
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
    done: L('Text became numbered cards — exactly like a picture became a row of numbers.', 'النص صار كروت مرقّمة، بالضبط زي ما الصورة صارت صف أرقام.'),
    steps: [
      (s) => {
        s.kicker(L('First step, always', 'الخطوة الأولى، دايمًا'));
        s.title(L('A machine can’t read letters — only numbers', 'الآلة ما تقرا الحروف، تقرا الأرقام بس'));
        s.lede(L('Just like a picture became a row of numbers, a sentence becomes a row of <b>numbered pieces</b> — one per word.',
          'زي ما الصورة صارت صف أرقام، الجملة تصير صف من <b>القطع المرقّمة</b>، وحدة لكل كلمة.'));
        s.p(L('Each word gets its own number — its seat number in the machine’s vocabulary.',
          'كل كلمة تاخذ رقمها، يعني رقم كرسيها في قاموس الآلة.'));
        const phrase = t(L('the cat sat on the mat', 'القطة قعدت على الحصيرة'));
        const toks = LM.tokenize(phrase);
        const ids = {};
        const grid = h('div', { class: 'tok-row', dir: 'auto' });
        toks.forEach((w) => {
          if (ids[w] == null) ids[w] = 100 + Object.keys(ids).length; // stable demo IDs
          grid.appendChild(h('div', { class: 'tok' }, h('div', { class: 'tok-w' }, w), h('div', { class: 'tok-id' }, '#' + ids[w])));
        });
        s.widget(h('div', {}, h('div', { class: 'lm-sentence', dir: 'auto' }, phrase),
          h('div', { class: 'lm-cap' }, t(L('↓ split into numbered pieces, each with its number', '↓ تتقسّم لقطع مرقّمة، كل وحدة لها رقمها'))), grid));
        s.note(L('Notice the two “the”s share one number — same word, same number. The machine only ever sees the <b>numbers</b>.',
          'شوف الكلمة المتكرّرة تاخذ نفس الرقم، نفس الكلمة نفس الرقم. والآلة ما تشوف غير <b>الأرقام</b>.'));
      },
      (s) => {
        s.kicker(L('Why bother', 'ليش نسوّي كذا'));
        s.title(L('Numbers in, numbers out', 'أرقام داخلة، أرقام طالعة'));
        s.lede(L('Numbers let the machine do math on language — add, weigh, score — the only thing it knows how to do.',
          'الأرقام تخلّي الآلة تسوّي حساب على اللغة، من جمع ووزن ودرجات، وهذا كل اللي تعرف تسوّيه.'));
        s.quiz({
          question: L('Before a machine can use a sentence, it must first…', 'قبل ما الآلة تقدر تستخدم الجملة، لازم الأول…'),
          unlock: { term: L('token', 'التوكن'), def: L('a word turned into a numbered piece. Machines only do numbers, so text gets chopped into <b>tokens</b> first.', 'كلمة تحوّلت لقطعة مرقّمة. الآلة ما تعرف غير الأرقام، فالنص يتقطّع لـ<b>توكنات</b> الأول.') },
          options: [
            { t: L('Turn each word into a number', 'يحوّل كل كلمة لرقم'), ok: true, why: L('Always step one — pictures or words, you turn the thing into numbers first.', 'هذي الخطوة الأولى دايمًا، صور أو كلمات، تحوّل الشي لأرقام الأول.') },
            { t: L('Check the spelling against a dictionary', 'يراجع الإملاء في القاموس'), why: L('No spell-check — it just needs numbers to compute on.', 'ما فيه مراجعة إملاء، بس محتاجة أرقام تحسب عليها.') },
            { t: L('Translate it into English first', 'يترجمها للإنجليزي الأول'), why: L('No translation — numbering words works in any language.', 'ما فيه ترجمة، ترقيم الكلمات يشتغل بأي لغة.') },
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
        s.lede(L('Give it almost nothing and its guess is broad. Add a word or two before it, and the guess snaps into focus.',
          'اعطها شي قليل يصير تخمينها واسع. ضيف كلمة أو كلمتين قبلها، يتركّز التخمين على طول.'));
        s.p(L('Toggle the words before the blank and watch the bars change.',
          'بدّل الكلمات اللي قبل الفراغ وشوف الأشرطة تتغيّر.'));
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
        function syncLabel() { toggle.textContent = t(on ? L('remove a word', 'شيل كلمة') : L('add a word', 'ضيف كلمة')); }
        toggle.addEventListener('click', () => { on = !on; syncLabel(); refresh(); });
        syncLabel(); refresh();
        s.widget(h('div', {}, promptEl, bars, h('div', { class: 'lm-controls' }, toggle)));
        s.note(L('More to go on = fewer, sharper guesses. Same as Course 1: <b>change what goes in, change what comes out.</b>',
          'كلام أكثر = تخمينات أقل وأدقّ. نفس حكاية المسار الأول: <b>غيّر اللي يدخل، يتغيّر اللي يطلع.</b>'));
      },
      (s) => {
        s.kicker(L('The big idea', 'الفكرة الكبيرة'));
        s.title(L('Same word, different next', 'نفس الكلمة، اللي بعدها مختلف'));
        s.lede(L('“is” alone could go anywhere. “today is” leans hard toward weather words.',
          '«أنا أحب» ممكن تكمّل بأي شي. بس «أنا أحب أقرأ» تروح على طول ناحية «كتاب».'));
        s.quiz({
          question: L('Why does it guess differently after you add a word?', 'ليش تخمّن بشكل مختلف بعد ما تضيف كلمة؟'),
          unlock: { term: L('context', 'السياق'), def: L('the words so far. They steer the next guess — more context, sharper guess.', 'الكلام اللي انكتب لين الحين. يوجّه التخمين الجاي، وكل ما زاد السياق صار التخمين أدقّ.') },
          options: [
            { t: L('The words before it change the guess', 'الكلام اللي قبلها يغيّر التخمين'), ok: true, why: L('Yes — it always reads what came before first. New words before, new scores.', 'إي، تقرا اللي قبل أول دايمًا. كلام جديد قبل، درجات جديدة.') },
            { t: L('It forgets the old word', 'تنسى الكلمة القديمة'), why: L('Opposite — it <em>uses</em> every word it can see.', 'بالعكس، <em>تستخدم</em> كل كلمة شايفتها.') },
            { t: L('It picks at random each time', 'تختار بالعشوائي كل مرة'), why: L('Not random — the words before tilt the odds.', 'مو عشوائي، الكلام اللي قبل يميل الاحتمالات.') },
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
    title: L('It learns by reading', 'يتعلّم بالقراءة'),
    done: L('You watched reading become counts. The text is its own answer key — no teacher needed.', 'شفت القراءة تتحوّل لعدّ. النص نفسه هو مفتاح إجاباته، من غير مدرّس.'),
    steps: [
      (s) => {
        s.kicker(L('Where the skill comes from', 'المهارة هذي جاية من وين'));
        s.title(L('It learns by reading — and counting', 'يتعلّم بالقراءة والعدّ'));
        s.lede(L('To learn what word comes next, it reads piles of text and <b>tallies</b> what actually followed what.',
          'عشان تتعلّم الكلمة اللي بعدها، تقرا كومة نصوص و<b>تعدّ</b> وش اللي جا بعد وش فعلًا.'));
        s.p(L('Press <b>read</b> and watch it count what comes after “<span dir="ltr">on the</span>”.',
          'دوس <b>اقرأ</b> وشوفه وهو يعدّ اللي يجي بعد «على».'));
        const corpus = [
          t(L('the cat sat on the mat', 'القطة قعدت على الحصيرة')),
          t(L('the dog sat on the mat', 'الكلب قعد على الحصيرة')),
          t(L('a cat sat on the rug', 'قطة قعدت على السجادة')),
          t(L('the cat slept on the mat', 'القطة نامت على الحصيرة')),
        ];
        const ctx = t(L('on the', 'على'));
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
        s.lede(L('Every sentence already holds its own answers: the next word <b>is</b> the answer. Guess, check, fix — the loop from Course 1.',
          'كل جملة فيها إجاباتها أصلًا: الكلمة اللي بعدها <b>هي</b> الجواب. خمّن، تأكّد، عدّل، نفس حلقة المسار الأول.'));
        s.quiz({
          question: L('How does it learn which word comes next?', 'كيف تتعلّم أي كلمة تجي بعدين؟'),
          unlock: { term: L('training data', 'بيانات التدريب'), def: L('the mountains of text it learns from. Each sentence quietly grades itself — the next word is the answer.', 'جبال النصوص اللي تتعلّم منها. كل جملة تصحّح نفسها بهدوء، والكلمة اللي بعدها هي الجواب.') },
          options: [
            { t: L('By reading lots of text, where the next word is already there', 'بإنها تقرا نصوص كثير، واللي بعدها موجودة فيها أصلًا'), ok: true, why: L('Right — the text grades itself. That’s why it can learn from the whole internet without people labeling it.', 'صح، النص يصحّح نفسه. عشان كذا تقدر تتعلّم من الإنترنت كله من غير ما حد يوسمه.') },
            { t: L('People hand-write every answer for it', 'ناس تكتب له كل إجابة بيدها'), why: L('Far too slow — the trick is the text answers itself.', 'هذا بطيء جدًا، الحيلة إن النص يجاوب نفسه.') },
            { t: L('It guesses once and never changes', 'تخمّن مرة وما تتغيّر أبد'), why: L('It adjusts over and over — guess, check, nudge.', 'تعدّل مرة ورا مرة، خمّن، تأكّد، ظبّط.') },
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
    done: L('You turned the risk dial: low is safe and repetitive, high is wild and surprising.', 'لفّيت مقبض المجازفة: المنخفض آمن ومكرّر، والعالي جامح ومفاجئ.'),
    steps: [
      (s) => {
        s.kicker(L('One knob, big effect', 'مقبض واحد، أثر كبير'));
        s.title(L('Safe… or wild?', 'آمن… ولّا جامح؟'));
        s.lede(L('One dial decides how <b>risky</b> it plays. Low = always the safest word. High = it gambles.',
          'فيه مقبض يحدّد قد وش <b>تجازف</b>. منخفض = أأمن كلمة دايمًا. مرتفع = تقامر.'));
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
            h('label', {}, t(L('risk', 'المجازفة'))), slider, valLab),
          bars, h('div', { class: 'lm-controls' }, write)));
        s.note(L('Low plays it safe and can sound repetitive. High gets creative — but can wander into nonsense. It’s a behavior dial, like the step-size dial back in Course 1.',
          'المنخفض يلعب بأمان وممكن يطلع مكرّر. والعالي يصير مبدِع، بس ممكن يشرد لكلام ما له معنى. هذا مقبض سلوك، زي مقبض حجم الخطوة في المسار الأول.'));
      },
      (s) => {
        s.kicker(L('Mind the dial', 'خلّي بالك من المقبض'));
        s.title(L('Risk vs. reliability', 'مجازفة مقابل أمان'));
        s.lede(L('Same model, same prompt — the knob alone changes the personality of the writing.',
          'نفس النموذج، ونفس المدخل، المقبض لوحده يغيّر شخصية الكتابة.'));
        s.quiz({
          question: L('You crank the creativity dial way up. What happens?', 'ترفع مقبض الإبداع لأقصاه. وش يصير؟'),
          unlock: { term: L('temperature', 'الحرارة'), def: L('the real name for that risk dial. Low = safe and predictable; high = wild and creative.', 'الاسم الحقيقي لمقبض المجازفة. منخفض = آمن ومتوقّع، مرتفع = جامح ومبدِع.') },
          options: [
            { t: L('It takes more risks — surprising, sometimes nonsense', 'تجازف أكثر، مفاجئ وأحيانًا ما له معنى'), ok: true, why: L('Right — turning it up flattens the odds, so rare words sneak in. Great for ideas, risky for facts.', 'صح، رفعه يسطّح الاحتمالات، فالكلمات النادرة تتسلّل. ممتاز للأفكار، خطير للحقائق.') },
            { t: L('It becomes more accurate and factual', 'تصير أدقّ وأقرب للحقيقة'), why: L('Usually the opposite — more risk means more mistakes.', 'بالعكس غالبًا، مجازفة أكثر معناها غلط أكثر.') },
            { t: L('Nothing changes at all', 'ما فيه شي يتغيّر أبد'), why: L('Watch the bars flatten as you raise it — the choices spread out.', 'شوف الأشرطة تتسطّح كل ما ترفعه، الخيارات تتوزّع.') },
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
        const seeds = [
          t(L('the cat sat on the', 'القطة قعدت على')),
          t(L('once upon a', 'كان يا ما كان')),
          t(L('i love to', 'أنا أحب')),
          t(L('the weather today is', 'الجو اليوم')),
        ];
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
          question: L('Your tiny writer sounds fluent but says something false. Why?', 'كاتبك الصغير كلامه فصيح بس يقول شي غلط. ليش؟'),
          unlock: { term: L('hallucination', 'الهلوسة'), def: L('when AI says something false but fluent. It picks <b>likely</b> words, not <b>true</b> ones — so it can be confidently wrong.', 'لما الذكاء الاصطناعي يقول شي غلط بس بطلاقة. يختار الكلمات <b>المرجّحة</b>، مو <b>الصحيحة</b>، فيغلط وهو واثق.') },
          options: [
            { t: L('It picks likely-sounding words, not checked facts', 'يختار كلمات شكلها مرجّح، مو حقائق متأكّد منها'), ok: true, why: L('That’s the big one: it predicts the next word from patterns — fluent ≠ true. So always double-check it. You now get the heart of ChatGPT.', 'هذا الأكبر: تتوقّع الكلمة الجاية من الأنماط، والطلاقة مو معناها صح. فتأكّد دايمًا. إنت الحين فاهم قلب ChatGPT.') },
            { t: L('Someone typed the wrong answer into it', 'حد كتب له الإجابة الغلط داخله'), why: L('No one types answers in — it builds them from patterns.', 'ما فيه حد يكتب الإجابات، تبنيها من الأنماط.') },
            { t: L('Its risk dial is broken', 'مقبض المجازفة خربان'), why: L('Even at the safest setting it can be fluent and wrong — likely isn’t true.', 'حتى على أأمن ضبط ممكن يطلع فصيح وغلط، المرجّح مو صحيح.') },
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
