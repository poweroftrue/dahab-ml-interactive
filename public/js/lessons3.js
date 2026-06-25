/* ============================================================================
 * COURSE 3 — "How AI answers from your notes" (RAG: embeddings + retrieval)
 * Bilingual EN/AR. Powered by tiny authored embeddings (window.EMBED_DATA / window.RAG).
 * Finishes Course 2's story: tame hallucination by grounding answers in retrieved notes.
 * ========================================================================== */
(function () {
  const App = window.App;
  if (!App) return;
  const h = App.h, t = App.t, L = App.L;
  const lang = () => App.lang;
  const RAG = window.RAG;

  const PAL = { pets: '#f78166', food: '#e3b341', drink: '#6cb6ff', plants: '#56d364', health: '#db61a2', sleep: '#a371f7', money: '#3fb950', study: '#ff7b72', tech: '#79c0ff', weather: '#d29922', home: '#ec8e2c', sport: '#2ea043', art: '#bc8cff', history: '#8b949e' };
  const txt = (c) => lang() === 'ar' ? c.ar : c.en;
  function topicColor(vec) { let mi = 0; for (let i = 1; i < vec.length; i++) if (vec[i] > vec[mi]) mi = i; return PAL[RAG.topics[mi]] || '#79c0ff'; }

  // ---- the 2D "meaning map": every note is a dot; closer = more similar ----
  function buildMap() {
    const W = 600, H = 360, R0 = 7;
    const cv = h('canvas', { width: W, height: H, class: 'emap', dir: 'ltr' });
    const cap = h('div', { class: 'lm-cap' }, t(L('every note is a dot — closer means more similar', 'كل ملاحظة نقطة، والأقرب يصير أشبه')));
    const ctx = cv.getContext('2d');
    const pts = RAG.cards.map((c) => ({ x: c.xy[0] * W, y: c.xy[1] * H, c, col: topicColor(c.vec) }));
    let active = null, hi = [];
    function draw() {
      ctx.clearRect(0, 0, W, H);
      pts.forEach((p, i) => {
        const on = !active || hi.includes(i);
        ctx.globalAlpha = on ? 1 : 0.18;
        if (on && active) { ctx.beginPath(); ctx.arc(p.x, p.y, R0 + 7, 0, 7); ctx.fillStyle = p.col + '33'; ctx.fill(); }
        ctx.beginPath(); ctx.arc(p.x, p.y, R0, 0, 7); ctx.fillStyle = p.col; ctx.fill();
      });
      ctx.globalAlpha = 1;
      if (active) {
        const qx = active.xy[0] * W, qy = active.xy[1] * H;
        hi.forEach((i) => { ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(pts[i].x, pts[i].y); ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 1.5; ctx.stroke(); });
        ctx.beginPath(); ctx.arc(qx, qy, 9, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
        ctx.beginPath(); ctx.arc(qx, qy, 9, 0, 7); ctx.strokeStyle = '#1f6feb'; ctx.lineWidth = 3; ctx.stroke();
      }
    }
    draw();
    cv.addEventListener('mousemove', (ev) => {
      const r = cv.getBoundingClientRect(); const mx = (ev.clientX - r.left) / r.width * W, my = (ev.clientY - r.top) / r.height * H;
      let best = -1, bd = 1e9; pts.forEach((p, i) => { const d = (p.x - mx) ** 2 + (p.y - my) ** 2; if (d < bd) { bd = d; best = i; } });
      if (bd < 1100) cap.textContent = txt(pts[best].c);
    });
    function show(q, k) {
      if (!q) { active = null; hi = []; draw(); return []; }
      const res = RAG.retrieve(q.vec, k || 3); active = q; hi = res.map((r) => r.i); draw(); return RAG.retrieve(q.vec);
    }
    return { wrap: h('div', {}, h('div', { class: 'emap-wrap' }, cv), cap), show };
  }

  // ranked notes with similarity
  function noteList(results, k) {
    const wrap = h('div', { class: 'note-list' });
    results.slice(0, k || 3).forEach((r) => {
      const pct = Math.round(r.sim * 100);
      wrap.appendChild(h('div', { class: 'note-row' + (r.sim < RAG.WEAK ? ' weak' : '') },
        h('div', { class: 'note-sim' }, pct + '%'),
        h('div', { class: 'note-bar' }, h('div', { class: 'note-bar-fill', style: { width: Math.max(3, pct) + '%' } })),
        h('div', { class: 'note-txt', dir: 'auto' }, txt(r.card))));
    });
    return wrap;
  }
  // query chips
  function chips(items, onPick, active) {
    const row = h('div', { class: 'seed-chips' });
    items.forEach((q) => { const c = h('button', { class: 'seed-chip' + (q === active ? ' on' : '') }, txt(q)); c.addEventListener('click', () => onPick(q, c, row)); row.appendChild(c); });
    return row;
  }
  const normalQs = () => RAG.queries.filter((q) => !q.oos);

  // human-readable, bilingual labels for the embedding axes
  const TLABEL = (tp) => ({
    pets: L('Pets', 'حيوانات'), food: L('Food', 'طعام'), drink: L('Drinks', 'مشروبات'), plants: L('Plants', 'نباتات'),
    health: L('Health', 'صحة'), sleep: L('Sleep', 'نوم'), money: L('Money', 'مال'), study: L('Study', 'دراسة'),
    tech: L('Tech', 'تقنية'), weather: L('Weather', 'طقس'), home: L('Home', 'منزل'), sport: L('Exercise', 'رياضة'),
    art: L('Art', 'فنّ'), history: L('History', 'تاريخ'),
  }[tp] || L(tp, tp));
  // a note's "meaning fingerprint" — its top concept scores as bars
  function conceptBars(item, k) {
    const wrap = h('div', { class: 'wbars' });
    RAG.topics.map((tp, i) => ({ tp, w: item.vec[i] })).filter((x) => x.w > 0.01).sort((a, b) => b.w - a.w).slice(0, k || 4)
      .forEach((x) => {
        const pct = Math.round(x.w * 100);
        wrap.appendChild(h('div', { class: 'wbar top' },
          h('div', { class: 'wbar-w' }, t(TLABEL(x.tp))),
          h('div', { class: 'wbar-track' }, h('div', { class: 'wbar-fill', style: { width: Math.max(6, pct) + '%' } })),
          h('div', { class: 'wbar-p' }, pct + '%')));
      });
    return wrap;
  }
  // two notes side by side + their concept overlap (this overlap IS the cosine, shown as a %)
  function compareProfiles(a, b) {
    const ov = Math.round(RAG.cosine(a.vec, b.vec) * 100);
    return h('div', {},
      h('div', { class: 'profile-compare' },
        h('div', { class: 'profile-col' }, h('div', { class: 'profile-sent', dir: 'auto' }, txt(a)), conceptBars(a, 4)),
        h('div', { class: 'profile-col' }, h('div', { class: 'profile-sent', dir: 'auto' }, txt(b)), conceptBars(b, 4))),
      h('div', { class: 'overlap-meter' }, h('div', { class: 'overlap-val' }, ov + '%'),
        h('div', { class: 'overlap-lab' }, t(L('concept overlap → closeness', 'تداخل المفاهيم ← تقارب في المعنى')))));
  }

  // =========================================================================
  //  L0 — Intro
  // =========================================================================
  const rIntro = {
    id: 'r-intro', icon: '📁',
    title: L('Answering from notes', 'الإجابة من الملاحظات'),
    done: L('You saw the fix for making things up: don’t recall — retrieve, then answer from real notes.', 'شفت حل مشكلة الاختلاق: لا تعتمد على الذاكرة، بل دوّر على الملاحظات أول، وبعدين جاوب منها.'),
    steps: [
      (s) => {
        s.kicker(L('Course 3 · Answering from notes', 'المسار 3 · الإجابة من الملاحظات'));
        s.title(L('“How does AI read my PDF?”', '«كيف الذكاء الاصطناعي يقرا ملفّي؟»'));
        s.lede(L('In Course 2 the writer was fluent — but it could <b>make things up</b>. Here’s the fix everyone uses now.',
          'في المسار الثاني كان الكاتب فصيحًا، بس كان ممكن <b>يختلق كلام</b>. وهذا الحل اللي الكل يستخدمه الحين.'));
        s.p(L('Don’t ask the model to remember. First <b>find the right notes</b>, then answer using only those.',
          'لا تطلب من النموذج إنه يتذكّر. أول شي <b>دوّر على الملاحظات المناسبة</b>، وبعدين جاوب منها هي بس.'));
        s.list([
          L('You give it a pile of notes', 'تعطيه كومة من الملاحظات'),
          L('It fetches the few that fit your question', 'يجلب القليل المناسب لسؤالك'),
          L('It answers from those — with sources', 'يجيب منها، مع ذكر المصادر'),
        ]);
        s.note(L('This is <b>RAG</b> — retrieval-augmented generation. It’s how chatbots read your files, and the honest fix for <b>confidence ≠ truth</b>.',
          'هذا اسمه <b>RAG</b> — التوليد المعزّز بالاسترجاع. كذا روبوتات الدردشة تقرا ملفّاتك، وهذا الحل الصادق لمشكلة <b>الثقة ≠ الحقيقة</b>.'));
      },
      (s) => {
        s.kicker(L('The plan', 'الخطة'));
        s.title(L('Find, then answer', 'دوّر، وبعدين جاوب'));
        s.lede(L('To find the right notes, a computer needs to measure <b>meaning</b>. That’s the whole course — and it starts with why plain word-search fails.',
          'عشان يلاقي الملاحظات المناسبة، الكمبيوتر محتاج يقيس <b>المعنى</b>. هذا المسار كله، ويبدأ بسبب فشل البحث بالكلمات.'));
        s.quiz({
          question: L('What’s the honest fix for a chatbot that confidently makes things up?', 'وش الحل الصادق لروبوت دردشة يختلق كلام بثقة؟'),
          xp: 12,
          options: [
            { t: L('Let it answer only from real notes you gave it', 'إنه يجاوب بس من ملاحظات حقيقية إنت أعطيته إياها'), ok: true, why: L('Yes — ground the answer in retrieved facts. No notes on the topic, no confident answer.', 'بالضبط — اربط الإجابة بحقائق من الملاحظات نفسها. ما فيه ملاحظات عن الموضوع، يصير ما فيه إجابة واثقة.') },
            { t: L('Tell it firmly to never be wrong', 'إنك تأمره بحزم إنه ما يغلط أبدًا'), why: L('It can’t obey that — it predicts likely words, it doesn’t know facts.', 'ما يقدر ينفّذها — هو يتوقّع الكلمات المرجّحة، وما يعرف الحقائق.') },
            { t: L('Raise the temperature', 'إنك ترفع درجة الحرارة'), why: L('That makes it wilder, not more truthful.', 'هذا يخلّيه أكثر جموحًا، مو أصدق.') },
          ],
        });
      },
    ],
  };

  // =========================================================================
  //  L1 — The keyword trap
  // =========================================================================
  const rKeyword = {
    id: 'r-keyword', icon: '🔎',
    title: L('The keyword trap', 'فخّ الكلمات'),
    done: L('You saw plain word-search match letters, not meaning — and return nonsense.', 'شفت البحث بالكلمات يطابق الحروف مو المعنى، فيرجّع كلام ما له علاقة.'),
    steps: [
      (s) => {
        s.kicker(L('Why search is hard', 'ليش البحث صعب'));
        s.title(L('Matching words ≠ matching meaning', 'مطابقة الكلمات ≠ مطابقة المعنى'));
        s.lede(L('Old-style search looks for <b>shared words</b>. Ask one way, and a note written another way is invisible.',
          'البحث القديم يدوّر على <b>الكلمات المشتركة</b>. اسأل بصيغة، فتختفي ملاحظة مكتوبة بصيغة ثانية.'));
        const q = RAG.queries[0]; // "What should I feed my cat?"
        const kw = RAG.keywordRank(txt(q), lang(), 2);
        s.p(L('Search your notes for: <b>“What should I feed my cat?”</b>', 'دوّر في ملاحظاتك عن: <b>«وش أطعّم قطتي؟»</b>'));
        const out = h('div', { class: 'kw-box' },
          h('div', { class: 'lm-cap' }, t(L('🔎 plain keyword search returns:', '🔎 البحث بالكلمات يرجّع:'))),
          ...kw.map((r) => h('div', { class: 'note-row weak' }, h('div', { class: 'note-txt', dir: 'auto' }, txt(r.card)))));
        s.widget(out);
        s.note(L('None of these are about cats! It matched a tiny shared word like “what”. <b>Letters matched; meaning didn’t.</b>',
          'ولا وحدة منهم عن القطط! طابق كلمة مشتركة صغيرة زي «وش». <b>الحروف تطابقت، والمعنى لا.</b>'));
      },
      (s) => {
        s.kicker(L('We need meaning', 'محتاجين المعنى'));
        s.title(L('So how do we measure meaning?', 'طيب كيف نقيس المعنى؟'));
        s.lede(L('We do what Courses 1 and 2 always did: <b>turn it into numbers</b> — but numbers that capture meaning.',
          'نسوّي اللي سوّاه المساران 1 و2 على طول: <b>نحوّله لأرقام</b>، بس أرقام تلتقط المعنى.'));
        s.quiz({
          question: L('Why did keyword search fail to find the cat note?', 'ليش البحث بالكلمات فشل يلاقي ملاحظة القطط؟'),
          xp: 12,
          options: [
            { t: L('It matches shared words, not the meaning behind them', 'يطابق الكلمات المشتركة، مو المعنى اللي وراها'), ok: true, why: L('Exactly — “feed my cat” and “cats need meat” barely share words, yet mean the same thing.', 'بالضبط — «أطعّم قطتي» و«القطط محتاجة لحم» تقريبًا ما فيه بينهم كلمة مشتركة، ومعناهم واحد.') },
            { t: L('The note was deleted', 'الملاحظة انمسحت'), why: L('It’s right there — search just couldn’t see its meaning.', 'هي موجودة قدامك، بس البحث ما شاف معناها.') },
            { t: L('Cats aren’t in the dictionary', 'القطط مو في القاموس'), why: L('Not a dictionary problem — a meaning problem.', 'مو مشكلة قاموس، هذي مشكلة معنى.') },
          ],
        });
      },
    ],
  };

  // =========================================================================
  //  L2 — Meaning becomes a place
  // =========================================================================
  const rMap = {
    id: 'r-map', icon: '🗺️',
    title: L('How meaning becomes numbers', 'كيف المعنى يتحوّل لأرقام'),
    done: L('Meaning is a list of concept-scores. Same concepts → overlapping fingerprints → close.', 'المعنى قائمة بدرجات المفاهيم. نفس المفاهيم ← بصمات متداخلة ← تقارب.'),
    steps: [
      (s) => {
        s.kicker(L('The big question', 'السؤال الكبير'));
        s.title(L('Meaning = a mix of concepts', 'المعنى = خليط من المفاهيم'));
        s.lede(L('A computer can’t compare meaning directly. So it scores each note on a few <b>concepts</b>: how much is this about pets? food? money?',
          'الكمبيوتر ما يقدر يقارن المعنى على طول. عشان كذا يعطي كل ملاحظة درجات على كم <b>مفهوم</b>: قدّ وش هذي الملاحظة عن الحيوانات؟ عن الطعام؟ عن المال؟'));
        s.p(L('That list of scores is the note’s <b>meaning fingerprint</b>. Tap a note to see its concepts.',
          'قائمة الدرجات هذي هي <b>بصمة معنى</b> الملاحظة. دوس على ملاحظة عشان تشوف مفاهيمها.'));
        const picks = [RAG.cards[0], RAG.cards[12], RAG.cards[20], RAG.cards[4]];
        const host = h('div');
        function show(card) { host.innerHTML = ''; host.appendChild(h('div', { class: 'lm-sentence', dir: 'auto' }, txt(card))); host.appendChild(conceptBars(card, 5)); }
        const row = chips(picks, (c) => show(c), picks[0]);
        show(picks[0]);
        s.widget(h('div', {}, row, host));
        s.note(L('Pixels → numbers, words → tokens, and now <b>meaning → a list of concept-scores</b>. Same trick, third time.',
          'البكسلات ← أرقام، الكلمات ← رموز، والحين <b>المعنى ← قائمة بدرجات المفاهيم</b>. نفس الحيلة، للمرة الثالثة.'));
      },
      (s) => {
        s.kicker(L('The key trick', 'الحيلة الأساسية'));
        s.title(L('Different words, same fingerprint', 'كلمات مختلفة، بصمة واحدة'));
        s.lede(L('Here’s how unrelated wording becomes <b>close</b>: two sentences can share <b>no words</b>, yet score the same on the concepts.',
          'كذا الصياغات المختلفة تصير <b>متقاربة</b>: ممكن جملتين ما يكون بينهم <b>ولا كلمة</b>، ومع ذلك ياخذون نفس الدرجات على المفاهيم.'));
        s.p(L('Pick a question. Watch its concepts line up with the answer’s — even with no shared words.',
          'اختار سؤال، وراقب مفاهيمه تتطابق مع مفاهيم الإجابة، حتى من غير كلمات مشتركة.'));
        const qHost = h('div');
        function show(q) { const top = RAG.retrieve(q.vec, 1)[0].card; qHost.innerHTML = ''; qHost.appendChild(compareProfiles(q, top)); }
        const row = chips(normalQs(), (q) => { show(q); s.gate(true); }, normalQs()[0]);
        show(normalQs()[0]);
        s.widget(h('div', {}, row, qHost));
        s.note(L('“Feed my cat” and “cats need meat” share no words — but the same concepts light up, so their fingerprints <b>overlap</b>. That overlap <b>is</b> closeness.',
          '«أطعّم قطتي» و«القطط محتاجة لحم» ما فيه بينهم كلمة مشتركة، بس نفس المفاهيم تضيء، فبصمتيهم <b>يتداخلون</b>. والتداخل هذا <b>هو</b> التقارب.'));
      },
      (s) => {
        s.kicker(L('Put it on a map', 'حطّها على خريطة'));
        s.title(L('Similar fingerprints sit near', 'البصمات المتشابهة تصير جنب بعض'));
        s.lede(L('Each note’s concept-scores give it a spot. We squash the many concepts down to 2 so you can see them — and similar fingerprints land close.',
          'درجات مفاهيم كل ملاحظة تعطيها مكان. ونضغط المفاهيم الكثيرة لبُعدين عشان تشوفها، والبصمات المتشابهة تقع جنب بعض.'));
        const map = buildMap();
        s.widget(map.wrap);
        s.p(L('But who picks the concepts? <b>No one.</b> The AI learns them by reading mountains of text: words kept in the same company (cat, kitten, meow) get similar scores — the very <b>prediction game</b> from Course 2.',
          'بس مين اللي يختار المفاهيم؟ <b>محّد.</b> الذكاء الاصطناعي يتعلّمها وهو يقرا جبال من النصوص: الكلمات اللي تجي مع بعض دايمًا (قطة، هرّة، مواء) تاخذ درجات متقاربة، وهي <b>لعبة التوقّع</b> نفسها من المسار الثاني.'));
        s.quiz({
          question: L('Two sentences share no words, yet the model places them close. How?', 'جملتين ما فيه بينهم كلمة مشتركة، ومع ذلك النموذج يحطّهم جنب بعض. كيف؟'),
          xp: 14,
          options: [
            { t: L('They score the same on the underlying concepts', 'ياخذون نفس الدرجات على المفاهيم الكامنة'), ok: true, why: L('Exactly — meaning is the concept-scores, not the words. Matching fingerprints → close points. And the AI <em>learns</em> those concepts from context, the Course 2 way.', 'بالضبط — المعنى هو درجات المفاهيم، مو الكلمات. بصمتين متطابقتين ← نقطتين متقاربتين. والذكاء الاصطناعي <em>يتعلّم</em> المفاهيم هذي من السياق، بطريقة المسار الثاني.') },
            { t: L('They must secretly share a hidden word', 'لازم يكون بينهم كلمة خفية مشتركة في السر'), why: L('No shared word needed — only shared concepts.', 'ما نحتاج كلمة مشتركة، بس مفاهيم مشتركة.') },
            { t: L('The computer rewrites them to be identical', 'الكمبيوتر يعيد كتابتهم عشان يخلّيهم متطابقين'), why: L('No rewriting — it just compares concept-scores.', 'ما فيه إعادة كتابة، هو بس يقارن درجات المفاهيم.') },
          ],
        });
      },
    ],
  };

  // =========================================================================
  //  L3 — Near means similar (retrieval)
  // =========================================================================
  const rNear = {
    id: 'r-near', icon: '📍',
    title: L('Find the nearest notes', 'دوّر على أقرب الملاحظات'),
    done: L('Your question became a point too — and the nearest notes were the right ones.', 'سؤالك صار نقطة هو بعد، وأقرب الملاحظات طلعت هي الصح.'),
    steps: [
      (s) => {
        s.kicker(L('Retrieval', 'الاسترجاع'));
        s.title(L('Drop your question on the map', 'حطّ سؤالك على الخريطة'));
        s.lede(L('Your question gets a point too. The answer is just its <b>nearest neighbors</b>.',
          'سؤالك ياخذ نقطة هو بعد. والإجابة هي ببساطة <b>أقرب جيرانه</b>.'));
        s.p(L('Pick a question and watch its nearest notes light up — no shared words needed.',
          'اختار سؤال وراقب أقرب ملاحظاته تضيء، من غير حاجة لكلمات مشتركة.'));
        const map = buildMap();
        const list = h('div');
        const row = chips(normalQs(), (q, c, r) => {
          r.querySelectorAll('.seed-chip').forEach((x) => x.classList.remove('on')); c.classList.add('on');
          const res = map.show(q, 3);
          list.innerHTML = ''; list.appendChild(noteList(res, 3));
          s.gate(true);
        });
        s.widget(h('div', {}, row, map.wrap, list));
        s.note(L('That’s <b>semantic search</b>: turn the question into a point, grab the closest notes. The match is by <b>meaning</b>, not spelling.',
          'هذا اسمه <b>البحث الدلالي</b>: حوّل السؤال لنقطة، والتقط أقرب الملاحظات. التطابق ب<b>المعنى</b>، مو بالإملا.'));
      },
      (s) => {
        s.kicker(L('No words in common', 'من غير كلمات مشتركة'));
        s.title(L('It still finds the note', 'ومع ذلك يلاقي الملاحظة'));
        s.lede(L('“Why does my plant look sick?” finds “yellow leaves mean too much water” — zero shared words.',
          '«ليش نبتتي شكلها تعبان؟» يلاقي «الورق الأصفر معناه ماء زيادة عن اللزوم»، من غير ولا كلمة مشتركة.'));
        s.quiz({
          question: L('How does the model find the right note with no matching words?', 'كيف النموذج يلاقي الملاحظة الصح من غير كلمات متطابقة؟'),
          xp: 12,
          options: [
            { t: L('It compares meaning-points and picks the closest', 'يقارن نقاط المعنى ويختار الأقرب'), ok: true, why: L('Yes — both turn into points that land near each other, so closeness finds them.', 'إي — كل وحدة تصير نقطة تقع جنب الثانية، فالتقارب يلاقيهم.') },
            { t: L('It guesses randomly', 'يخمّن عشوائي'), why: L('Not random — distance between meaning-points is exact.', 'مو عشوائي — المسافة بين نقاط المعنى دقيقة.') },
            { t: L('It reads your mind', 'يقرا أفكارك'), why: L('No magic — just points and distances.', 'ما فيه سحر، مجرد نقاط ومسافات.') },
          ],
        });
      },
    ],
  };

  // =========================================================================
  //  L4 — Answer from your notes (RAG)
  // =========================================================================
  const rAnswer = {
    id: 'r-answer', icon: '💡',
    title: L('Answer, with sources', 'جاوب، مع المصادر'),
    done: L('Retrieve first, then answer only from what you found — grounded, with a source.', 'دوّر أول، وبعدين جاوب من اللي لقيته بس — إجابة موثَّقة بمصدر.'),
    steps: [
      (s) => {
        s.kicker(L('Putting it together', 'نجمّعها مع بعض'));
        s.title(L('Fetch the note, then answer', 'هات الملاحظة، وبعدين جاوب'));
        s.lede(L('Now the full move: find the nearest note, then build the answer <b>from that note</b> — and show where it came from.',
          'الحين الحركة كاملة: دوّر على أقرب ملاحظة، وبعدين ابني الإجابة <b>من الملاحظة هذي</b>، وورّي جت منين.'));
        s.p(L('Ask a question and watch the answer appear with its source.', 'اسأل سؤال وراقب الإجابة تظهر مع مصدرها.'));
        const ansHost = h('div');
        const row = chips(normalQs(), (q, c, r) => {
          r.querySelectorAll('.seed-chip').forEach((x) => x.classList.remove('on')); c.classList.add('on');
          const top = RAG.retrieve(q.vec, 1)[0];
          ansHost.innerHTML = '';
          ansHost.appendChild(h('div', { class: 'rag-answer' },
            h('div', { class: 'rag-a-txt', dir: 'auto' }, RAG.answer(top.card, lang())),
            h('div', { class: 'rag-src' }, '📄 ' + t(L('from your notes', 'من ملاحظاتك')) + ' · ' + Math.round(top.sim * 100) + '%')));
          s.gate(true);
        });
        s.widget(h('div', {}, row, ansHost));
        s.note(L('The answer is built <b>only</b> from a real note — so it can show a source and can’t just invent. That’s the cure for making things up.',
          'الإجابة مبنيّة <b>بس</b> على ملاحظة حقيقية، عشان كذا تقدر تورّي مصدر وما تقدر تختلق. وهذا علاج الاختلاق.'));
      },
      (s) => {
        s.kicker(L('Grounded', 'موثَّقة'));
        s.title(L('Why a source changes everything', 'ليش المصدر يغيّر كل شي'));
        s.lede(L('A fluent answer you can’t check is just a guess. An answer with a source you can verify.',
          'الإجابة الفصيحة اللي ما تقدر تتأكد منها مجرد تخمين. لكن الإجابة اللي لها مصدر تقدر تتحقق منها.'));
        s.quiz({
          question: L('In RAG, where do the facts in the answer come from?', 'في RAG، الحقائق اللي في الإجابة تجي منين؟'),
          xp: 12,
          options: [
            { t: L('From the notes it retrieved for your question', 'من الملاحظات اللي استرجعها لسؤالك'), ok: true, why: L('Right — retrieve first, answer only from those. That’s why it can cite a source.', 'صح — دوّر أول، وجاوب منها بس. عشان كذا يقدر يذكر مصدر.') },
            { t: L('From the model’s imagination', 'من خيال النموذج'), why: L('That’s exactly what RAG avoids — no notes, no answer.', 'هذا بالضبط اللي RAG يتجنّبه — ما فيه ملاحظات، يصير ما فيه إجابة.') },
            { t: L('From a live web search every time', 'من بحث مباشر على الويب في كل مرة'), why: L('Here it’s your own notes — retrieval, not the open web.', 'هنا ملاحظاتك إنت — استرجاع، مو الويب المفتوح.') },
          ],
        });
      },
    ],
  };

  // =========================================================================
  //  L5 — When retrieval goes wrong
  // =========================================================================
  const rFail = {
    id: 'r-fail', icon: '⚠️',
    title: L('Garbage in, garbage out', 'مدخلات رديئة، مخرجات رديئة'),
    done: L('No relevant note, no good answer. AI is only as good as the notes you give it.', 'ما فيه ملاحظة لها علاقة، يصير ما فيه إجابة زينة. الذكاء الاصطناعي على قد الملاحظات اللي تعطيه إياها.'),
    steps: [
      (s) => {
        s.kicker(L('The limit', 'الحدّ'));
        s.title(L('Ask what isn’t in the notes', 'اسأل عن شي مو في الملاحظات'));
        s.lede(L('Retrieval only finds what’s there. Ask about something your notes never mention, and the nearest point is still <b>far</b>.',
          'الاسترجاع يلاقي اللي موجود بس. اسأل عن شي ملاحظاتك ما تذكره، فيظل أقرب نقطة <b>بعيدة</b>.'));
        const map = buildMap();
        const list = h('div');
        const oos = RAG.queries.find((q) => q.oos);
        const go = h('button', { class: 'btn btn-primary' }, t(L('ask “Who painted the Mona Lisa?”', 'اسأل «مين رسم الموناليزا؟»')));
        go.addEventListener('click', () => {
          const res = map.show(oos, 3);
          list.innerHTML = '';
          list.appendChild(noteList(res, 3));
          list.appendChild(h('div', { class: 'rag-answer warn' }, h('div', { class: 'rag-a-txt' }, t(L('⚠️ Nothing in your notes is close. A grounded model should say “I don’t know” — not invent one.', '⚠️ ما فيه شي في ملاحظاتك قريب. النموذج الموثَّق المفروض يقول «ما أدري»، مو يختلق.')))));
          s.gate(true);
        });
        s.widget(h('div', {}, h('div', { class: 'lm-controls' }, go), map.wrap, list));
        s.note(L('Far nearest point = <b>weak match</b>. The honest move is to admit it. A model that answers anyway is back to <b>making things up</b>.',
          'أقرب نقطة بعيدة = <b>تطابق ضعيف</b>. والتصرّف الصادق إنه يعترف بكذا. والنموذج اللي يجاوب على أي حال يرجع <b>للاختلاق</b>.'));
      },
      (s) => {
        s.kicker(L('The big lesson', 'الدرس الكبير'));
        s.title(L('Only as good as its notes', 'على قد ملاحظاته بس'));
        s.lede(L('Better notes → better answers. Missing or wrong notes → confident nonsense.',
          'ملاحظات أحسن ← إجابات أحسن. وملاحظات ناقصة أو غلط ← هراء بثقة.'));
        s.quiz({
          question: L('You ask something your notes don’t cover. The grounded model should…', 'تسأل عن شي ملاحظاتك ما تغطّيه. النموذج الموثَّق المفروض…'),
          xp: 12,
          options: [
            { t: L('admit it has no relevant note', 'يعترف إنه ما عنده ملاحظة لها علاقة'), ok: true, why: L('Right — a far nearest match means say “I don’t know,” not invent. Grounding ≠ omniscience.', 'صح — أقرب تطابق بعيد معناه يقول «ما أدري»، مو يختلق. التوثيق مو معناه إنه عارف كل شي.') },
            { t: L('confidently make up an answer', 'يختلق إجابة بثقة'), why: L('That’s the hallucination we’re trying to stop.', 'هذا الاختلاق اللي نحاول نوقّفه.') },
            { t: L('add the missing fact to your notes by itself', 'يضيف الحقيقة الناقصة لملاحظاتك من نفسه'), why: L('It can’t invent facts into your notes — that defeats the point.', 'ما يقدر يختلق حقائق ويحطّها في ملاحظاتك — هذا يناقض الغرض كله.') },
          ],
        });
      },
    ],
  };

  // =========================================================================
  //  L6 — Your notes, your answers (lab + badge)
  // =========================================================================
  const rLab = {
    id: 'r-lab', icon: '📒',
    title: L('Your notes, your answers', 'ملاحظاتك، إجاباتك'),
    done: L('🎓 Retrieve, then answer with sources — you now understand how AI reads your stuff.', '🎓 دوّر، وبعدين جاوب بالمصادر — إنت الحين فاهم كيف الذكاء الاصطناعي يقرا أشياءك.'),
    steps: [
      (s) => {
        s.kicker(L('The whole loop', 'الحلقة كاملة'));
        s.title(L('Ask your notes anything', 'اسأل ملاحظاتك أي شي'));
        s.lede(L('Pick a question. Watch the full loop: turn it into a point, grab the nearest notes, answer from them, cite the source.',
          'اختار سؤال، وراقب الحلقة كاملة: حوّله لنقطة، التقط أقرب الملاحظات، جاوب منها، واذكر المصدر.'));
        const map = buildMap();
        const list = h('div'), ansHost = h('div');
        const all = RAG.queries.slice();
        const row = chips(all, (q, c, r) => {
          r.querySelectorAll('.seed-chip').forEach((x) => x.classList.remove('on')); c.classList.add('on');
          const res = map.show(q, 3);
          list.innerHTML = ''; list.appendChild(noteList(res, 3));
          const top = res[0];
          ansHost.innerHTML = '';
          const weak = top.sim < RAG.WEAK;
          ansHost.appendChild(h('div', { class: 'rag-answer' + (weak ? ' warn' : '') },
            h('div', { class: 'rag-a-txt', dir: 'auto' }, weak ? t(L('⚠️ No relevant note — I shouldn’t answer this.', '⚠️ ما فيه ملاحظة لها علاقة — المفروض ما أجاوب على هذا.')) : RAG.answer(top.card, lang())),
            weak ? '' : h('div', { class: 'rag-src' }, '📄 ' + t(L('from your notes', 'من ملاحظاتك')) + ' · ' + Math.round(top.sim * 100) + '%')));
          s.gate(true); App.addXP && App.addXP(5);
        });
        s.widget(h('div', {}, row, map.wrap, list, ansHost));
        s.note(L('Notice the last chip (Mona Lisa) lands far away and refuses to answer — grounding, working as intended.',
          'لاحظ إن آخر شريحة (الموناليزا) تقع بعيد وترفض تجاوب — التوثيق شغّال زي ما المفروض.'));
      },
      (s) => {
        s.kicker(L('You did it', 'سوّيتها'));
        s.title(L('How AI reads your stuff', 'كيف الذكاء الاصطناعي يقرا أشياءك'));
        s.lede(L('Embeddings turn meaning into places; retrieval grabs the nearest; the answer stays grounded in real notes.',
          'التضمينات (البصمات) تحوّل المعنى لأماكن، والاسترجاع يلتقط الأقرب، والإجابة تظل موثَّقة بملاحظات حقيقية.'));
        s.quiz({
          question: L('In one line, what makes RAG trustworthy?', 'في سطر واحد، وش اللي يخلّي RAG جدير بالثقة؟'),
          xp: 20,
          options: [
            { t: L('It answers only from retrieved notes, so you can check the source', 'يجاوب بس من ملاحظات مُسترجَعة، فتقدر تتحقق من المصدر'), ok: true, why: L('That’s the whole arc: meaning→points→nearest→grounded answer. You now understand how AI reads your files — and why a source beats confidence.', 'هذي الرحلة كلها: معنى←نقاط←الأقرب←إجابة موثَّقة. إنت الحين فاهم كيف الذكاء الاصطناعي يقرا ملفّاتك، وليش المصدر أهمّ من الثقة.') },
            { t: L('It uses a much bigger model', 'يستخدم نموذج أكبر بكثير'), why: L('Size isn’t the point — grounding in sources is.', 'الحجم مو المقصد، المقصد التوثيق بالمصادر.') },
            { t: L('It never needs any notes', 'ما يحتاج أي ملاحظات أبدًا'), why: L('The opposite — notes are exactly what make it trustworthy.', 'العكس — الملاحظات هي بالضبط اللي تخلّيه جدير بالثقة.') },
          ],
        });
        s.note(L('🎓 From pixels, to words, to grounded answers — three courses, one idea: turn things into numbers, then compare. Finish to claim your badge.',
          '🎓 من البكسلات، للكلمات، للإجابات الموثَّقة — ثلاث مسارات، فكرة واحدة: حوّل الأشياء لأرقام، وبعدين قارن. خلّص عشان تاخذ وسامك.'));
      },
    ],
  };

  const C3 = [rIntro, rKeyword, rMap, rNear, rAnswer, rFail, rLab];
  C3.forEach((l) => l.course = 'rag');
  App.registerCourses([{ id: 'rag', n: 3, title: L('How AI answers from your notes', 'كيف الذكاء الاصطناعي يجاوب من ملاحظاتك'), sub: L('Find the right notes, then answer.', 'دوّر على الملاحظة المناسبة، وبعدين جاوب.') }]);
  App.registerLessons(C3);
})();
