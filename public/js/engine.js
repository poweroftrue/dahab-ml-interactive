/* engine.js — app shell: state, progress, routing, lesson framework, i18n (en/ar). */
window.App = (function () {
  // ---------- tiny DOM helper ----------
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    if (props) for (const k in props) {
      if (k === 'class') e.className = props[k];
      else if (k === 'html') e.innerHTML = props[k];
      else if (k === 'style' && typeof props[k] === 'object') Object.assign(e.style, props[k]);
      else if (k.startsWith('on') && typeof props[k] === 'function') e.addEventListener(k.slice(2).toLowerCase(), props[k]);
      else if (props[k] != null && props[k] !== false) e.setAttribute(k, props[k]);
    }
    for (const kid of kids.flat()) { if (kid == null || kid === false) continue; e.appendChild(kid instanceof Node ? kid : document.createTextNode(String(kid))); }
    return e;
  }

  // ---------- i18n ----------
  // A localizable value is either a plain string (same in both languages) or
  // an object { en, ar }. t() resolves it for the active language.
  function contentId(en, ar) {
    const input = en + '\u0000' + ar;
    let hash = 0x811c9dc5;
    for (let i = 0; i < input.length; i++) { hash ^= input.charCodeAt(i); hash = Math.imul(hash, 0x01000193); }
    return 'copy_' + (hash >>> 0).toString(16).padStart(8, '0');
  }
  const L = (en, ar) => {
    const edited = (window.CONTENT_OVERRIDES || {})[contentId(en, ar)];
    return edited ? { en: edited.en, ar: edited.ar } : { en, ar };
  };
  function t(v) {
    if (v && typeof v === 'object' && !(v instanceof Node) && ('en' in v || 'ar' in v)) {
      return v[state.lang] != null ? v[state.lang] : (v.en != null ? v.en : v.ar);
    }
    return v;
  }

  // ---------- persistent state ----------
  const KEY = 'hwml.v2';
  const state = { completed: [], words: [], lang: 'ar', langSet: false };
  function load() {
    try { Object.assign(state, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
    if (!Array.isArray(state.completed)) state.completed = [];
    if (!Array.isArray(state.words)) state.words = [];
    if (!state.langSet) state.lang = 'ar';                         // Arabic is the default
    if (state.lang !== 'en' && state.lang !== 'ar') state.lang = 'ar';
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  let LESSONS = [];
  function registerLessons(arr) { LESSONS = LESSONS.concat(arr || []); }   // additive: each course file registers its own
  // Courses group lessons. A course unlocks once the previous course is fully completed.
  let COURSES = [];
  function registerCourses(arr) { COURSES = COURSES.concat(arr || []); }
  function courseDone(cid) { const ls = LESSONS.filter(l => l.course === cid); return ls.length > 0 && ls.every(l => state.completed.includes(l.id)); }
  function courseUnlocked(ci) { return ci === 0 || (COURSES[ci - 1] && courseDone(COURSES[ci - 1].id)); }
  function courseGroups() { return COURSES.length ? COURSES.map(c => ({ course: c, lessons: LESSONS.filter(l => l.course === c.id) })) : [{ course: null, lessons: LESSONS }]; }

  // remember how to re-render the current screen (for language switch)
  let rerender = renderHome;

  function applyLang() {
    const doc = document.documentElement;
    doc.lang = state.lang;
    doc.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
    document.title = t(L('The Hello World of ML — Learn by Doing', 'أهلًا بعالم تعلّم الآلة، تعلّم بالتجربة'));
    const description = document.querySelector('meta[name="description"]');
    if (description) description.content = t(L('Learn how AI really works by playing — no code, no math, no jargon.', 'تعلّم كيف يشتغل الذكاء الاصطناعي باللعب، بدون برمجة ولا رياضيات ولا مصطلحات.'));
    const brand = document.getElementById('brand');
    if (brand) brand.setAttribute('aria-label', t(L('Home', 'الرئيسية')));
    const brandCopy = [
      ['brand-hello', L('hello', 'hello')], ['brand-world', L('world', 'world')], ['brand-suffix', L('.ml', '.ml')],
      ['brand-by', L('by', 'من')], ['brand-author', L('Dahab', 'Dahab')],
    ];
    brandCopy.forEach(([id, copy]) => { const element = document.getElementById(id); if (element) element.textContent = t(copy); });
    const words = document.getElementById('stat-words');
    if (words) { const label = t(L("AI words you've collected", 'كلمات الذكاء الاصطناعي اللي جمعتها')); words.title = label; words.setAttribute('aria-label', label); }
    const tgl = document.getElementById('lang-toggle');
    if (tgl) { tgl.textContent = t(L('عربي', 'EN')); tgl.setAttribute('aria-label', t(L('Switch to Arabic', 'التبديل إلى الإنجليزية'))); }
  }
  function setLang(lang) {
    if (lang === state.lang) return;
    state.lang = lang; state.langSet = true; save();   // explicit choice sticks
    applyLang();
    Effects.sound.pop();
    rerender();
  }

  // ---------- progress UI ----------
  // No points. The collectible "AI words" are the only reward — the top-bar pill
  // mirrors the collection and links to the shelf on the home screen.
  function refreshStats() {
    const pill = document.getElementById('stat-words');
    const val = document.getElementById('words-val');
    if (val) val.textContent = state.words.length;
    if (pill) pill.style.display = state.words.length ? '' : 'none';
    updateCourseBar();
  }
  function bumpWords() {
    const pill = document.getElementById('stat-words');
    if (!pill) return;
    pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump');
  }
  function updateCourseBar() {
    const pct = LESSONS.length ? (state.completed.length / LESSONS.length) * 100 : 0;
    document.getElementById('course-progress-fill').style.width = pct + '%';
  }
  function toast(text, cls) {
    const layer = document.getElementById('toast-layer');
    const el = h('div', { class: 'toast ' + (cls || '') }, text);
    layer.appendChild(el); setTimeout(() => el.remove(), 2000);
  }

  // ---------- collectible "AI words" ----------
  // The learner plays with an idea first; only AFTER they get it do we reveal the
  // real name — handed over as a little prize that stacks into a growing collection.
  function wordKey(term) { return String(typeof term === 'object' ? (term.en || term.ar) : term).toLowerCase().trim(); }
  function hasWord(term) { return state.words.some(w => w.k === wordKey(term)); }
  function registerWord(term, def) {
    const k = wordKey(term);
    if (state.words.some(w => w.k === k)) return false;
    state.words.push({ k, term, def: def || null }); save(); refreshStats(); return true;
  }
  // The reward card shown inline the moment a concept clicks.
  function wordCard(term, def, isNew) {
    return h('div', { class: 'wordcard' + (isNew ? ' is-new' : ' is-dup') },
      h('div', { class: 'wc-top' },
        h('span', { class: 'wc-kicker' }, isNew ? t(L('＋ new word unlocked', '＋ كلمة جديدة فتحتها')) : t(L('✓ already collected', '✓ جمعتها من قبل'))),
        h('span', { class: 'wc-badge' }, '🎖️')),
      h('div', { class: 'wc-term', dir: 'auto' }, t(term)),
      def ? h('div', { class: 'wc-def', dir: 'auto', html: t(def) }) : null,
      h('div', { class: 'wc-foot' }, t(L('in your AI words', 'في كلماتك')) + ' · ' + state.words.length));
  }
  // Register + celebrate + append the card. Used by play steps and (via cfg.unlock) by quizzes.
  function unlockWord(host, term, def) {
    const isNew = registerWord(term, def);
    const card = wordCard(term, def, isNew);
    if (host) host.appendChild(card);
    if (isNew) { Effects.sound.unlock && Effects.sound.unlock(); toast('＋ ' + t(term), 'word'); bumpWords(); }
    return card;
  }

  // Home "trophy shelf": every word the learner has unlocked, tap to recall its meaning.
  function buildWordShelf() {
    const wrap = h('div', { class: 'word-shelf' });
    wrap.appendChild(h('div', { class: 'ws-head' },
      h('span', { class: 'ws-title' }, t(L('🎖️ AI words you now know', '🎖️ كلمات ذكاء اصطناعي تعرفها الحين'))),
      h('span', { class: 'ws-count', dir: 'ltr' }, state.words.length)));
    const def = h('div', { class: 'ws-def', dir: 'auto' });
    const chips = h('div', { class: 'ws-chips' });
    state.words.forEach((w) => {
      const chip = h('button', { class: 'ws-chip', dir: 'auto' }, t(w.term));
      chip.addEventListener('click', () => {
        chips.querySelectorAll('.ws-chip').forEach(c => c.classList.remove('on'));
        chip.classList.add('on');
        def.innerHTML = '<b>' + t(w.term) + '</b>' + (w.def ? ' — ' + t(w.def) : '');
        def.classList.add('show'); Effects.sound.pop();
      });
      chips.appendChild(chip);
    });
    wrap.appendChild(chips); wrap.appendChild(def);
    return wrap;
  }

  // ---------- view transitions ----------
  let homeDemoTimer = null;
  function clearHomeTimer() { if (homeDemoTimer) { clearInterval(homeDemoTimer); homeDemoTimer = null; } }
  const view = () => document.getElementById('view');
  function mount(node) {
    const v = view();
    v.classList.add('hidden');
    v.innerHTML = ''; v.appendChild(node);
    void v.offsetWidth; v.classList.remove('hidden');
    v.scrollTop = 0; window.scrollTo(0, 0);
  }

  // ============================================================
  //  HOME / PATH
  // ============================================================
  function drawVec(cv, vec) {
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(28, 28);
    for (let i = 0; i < 784; i++) { const g = Math.round(vec[i] * 255); img.data[i*4]=g; img.data[i*4+1]=g; img.data[i*4+2]=g; img.data[i*4+3]=255; }
    ctx.putImageData(img, 0, 0);
  }

  function buildDemo() {
    const cv = h('canvas', { width: 28, height: 28, class: 'demo-digit' });
    const big = h('div', { class: 'demo-pred' }, '7');
    const sure = h('div', { class: 'demo-sure' }, '');
    const stage = h('div', { class: 'demo-stage' },
      h('div', { class: 'demo-box' }, cv),
      h('div', { class: 'demo-arrow' }, state.lang === 'ar' ? '←' : '→'),
      h('div', { class: 'demo-out' }, h('span', { class: 'demo-bot' }, '🤖'), big, sure));
    const wrap = h('div', { class: 'hero-demo' }, stage);

    const samples = window.MNIST_SAMPLES || [];
    if (window.NN && NN.ready && samples.length) {
      const order = [3, 7, 2, 8, 5, 0, 9, 4, 1, 6];
      let k = 0;
      const tick = () => {
        const s = samples[order[k % order.length] % samples.length];
        const vec = NN.decodeSample(s.b64);
        drawVec(cv, vec);
        const res = NN.forward(vec);
        const pct = Math.round(res.probs[res.pred] * 100);
        big.textContent = res.pred;
        sure.textContent = t(L('{percent}% sure', 'متأكد ٪{percent}')).replace('{percent}', pct);
        stage.classList.remove('flash'); void stage.offsetWidth; stage.classList.add('flash');
        k++;
      };
      tick();
      homeDemoTimer = setInterval(tick, 2300);
    }
    return wrap;
  }

  function buildJourneyRow(lessons, locked) {
    const row = h('div', { class: 'journey-row' });
    lessons.forEach((les, j) => {
      const gi = LESSONS.indexOf(les);
      const isDone = state.completed.includes(les.id);
      const prevDone = gi === 0 || state.completed.includes(LESSONS[gi - 1].id);
      const unlocked = !locked && (isDone || prevDone);
      const isCurrent = unlocked && !isDone;
      const chip = h('button', { class: 'jchip ' + (isDone ? 'done ' : '') + (unlocked ? 'unlocked ' : 'locked ') + (isCurrent ? 'current' : ''), title: t(les.title) }, les.icon);
      if (isDone) chip.appendChild(h('span', { class: 'jcheck' }, '✓'));
      if (unlocked) chip.addEventListener('click', () => openLesson(gi));
      row.appendChild(chip);
      if (j < lessons.length - 1) row.appendChild(h('span', { class: 'jline' }));
    });
    return row;
  }

  // Render each course as its own section. With a single course, no header shows (unchanged landing).
  function buildCourses() {
    const groups = courseGroups();
    const multi = groups.length > 1;
    const wrap = h('div', { class: 'courses' });
    groups.forEach((g, ci) => {
      const locked = g.course ? !courseUnlocked(ci) : false;
      const block = h('div', { class: 'course-block' + (locked ? ' locked' : '') });
      if (g.course && multi) {
        block.appendChild(h('div', { class: 'course-head' },
          h('span', { class: 'course-n' }, t(L('Course ', 'المسار ')) + (g.course.n || (ci + 1))),
          h('h3', { class: 'course-title' }, t(g.course.title)),
          h('p', { class: 'course-sub' }, locked
            ? t(L('🔒 Finish the previous course to unlock', '🔒 خلّص المسار السابق عشان يفتح'))
            : t(g.course.sub || L('', '')))));
      }
      block.appendChild(h('div', { class: 'journey' }, buildJourneyRow(g.lessons, locked),
        h('div', { class: 'journey-cap' }, h('b', { dir: 'ltr' }, g.lessons.length), t(L(' tiny steps · about 10 minutes', ' خطوات صغيرة · حوالي 10 دقائق')))));
      wrap.appendChild(block);
    });
    return wrap;
  }

  function renderHome() {
    rerender = renderHome;
    clearHomeTimer();
    const done = state.completed.length;
    const startIdx = LESSONS.findIndex(l => !state.completed.includes(l.id));
    const target = startIdx < 0 ? 0 : startIdx;
    // a clean landing hides the empty 0/0 stats on a first visit
    refreshStats();   // sync the top-bar AI-words pill (shown only once you've collected one)

    const root = h('div', { class: 'fade-in landing' });
    const hero = h('div', { class: 'hero' },
      h('h1', { class: 'hero-title', html: t(L('Build real AI.<br><span class="g">Just by playing.</span>', 'اصنع ذكاءً اصطناعيًا حقيقيًا.<br><span class="g">باللعب بس.</span>')) }),
      h('p', { class: 'hero-sub' }, t(L('Teach a machine to read handwriting — no code, no math, no jargon. Just you, a few taps, and ten fun minutes.',
        'علِّم آلة تقرأ خطّ اليد — بدون برمجة ولا رياضيات ولا مصطلحات. أنت فقط، وكم نقرة، وعشر دقائق ممتعة.'))),
    );
    hero.appendChild(buildDemo());
    const ctaLabel = done === 0 ? L('Start — it’s free →', 'ابدأ — مجانًا ←')
      : (done >= LESSONS.length ? L('Play again →', 'العب من جديد ←') : L('Continue →', 'تابع ←'));
    hero.appendChild(h('div', { class: 'hero-cta' },
      h('button', { class: 'btn btn-primary btn-large cta-big', onclick: () => openLesson(target) }, t(ctaLabel))));
    hero.appendChild(h('div', { class: 'hero-ease' }, t(L('Free · works on your phone · no sign-up', 'مجانًا · يشتغل على جوالك · بدون تسجيل'))));
    root.appendChild(hero);
    root.appendChild(buildCourses());
    if (state.words.length) root.appendChild(buildWordShelf());
    root.appendChild(h('div', { class: 'credit' }, h('span', {}, t(L('Made by ', 'من صُنع ')), h('b', {}, t(L('Dahab', 'Dahab'))))));
    mount(root);
    updateCourseBar();
  }

  // ============================================================
  //  LESSON RUNNER
  // ============================================================
  function openLesson(idx, startStep) {
    const les = LESSONS[idx];
    if (!les) return renderHome();
    clearHomeTimer();
    refreshStats();   // keep the AI-words pill in sync while in a lesson
    const steps = les.steps;
    let cur = startStep || 0;

    const seg = h('div', { class: 'seg' }, steps.map(() => h('span')));
    const head = h('div', { class: 'lesson-head' },
      h('button', { class: 'lesson-back', title: t(L('Back to path', 'العودة إلى المسار')), onclick: () => { save(); renderHome(); } }, state.lang === 'ar' ? '→' : '←'),
      seg,
    );
    const card = h('div', { class: 'card' });
    const wrap = h('div', { class: 'fade-in' }, head, card);
    mount(wrap);

    function renderStep() {
      rerender = () => openLesson(idx, cur);
      seg.querySelectorAll('span').forEach((sp, i) => { sp.classList.toggle('done', i < cur); sp.classList.toggle('active', i === cur); });
      card.classList.remove('slide-in'); void card.offsetWidth; card.classList.add('slide-in');
      card.innerHTML = '';

      const host = h('div');
      const foot = h('div', { class: 'card-foot' });
      card.appendChild(host); card.appendChild(foot);

      let canContinue = true;
      let onNext = null;
      const continueBtn = h('button', { class: 'btn btn-primary', onclick: () => doNext() },
        t(cur === steps.length - 1 ? L('Finish ✓', 'أنهِ ✓') : L('Continue →', 'تابع ←')));
      const hint = h('div', { class: 'foot-hint' });
      foot.appendChild(hint); foot.appendChild(continueBtn);

      function setContinue(on) { canContinue = on; continueBtn.disabled = !on; }
      function doNext() {
        if (!canContinue) return;
        if (onNext) onNext();
        cur++;
        if (cur >= steps.length) return finishLesson(les);
        renderStep();
      }

      const api = {
        h, host, NN, Effects, t, L, samples: window.MNIST_SAMPLES || [],
        get lang() { return state.lang; },
        kicker: (x) => host.appendChild(h('div', { class: 'step-kicker' }, t(x))),
        title: (x) => host.appendChild(h('h2', { html: t(x) })),
        lede: (x) => host.appendChild(h('p', { class: 'lede', html: t(x) })),
        // Short follow-up paragraph + bullet list — keep lesson text skimmable (see AGENTS.md).
        p: (x) => host.appendChild(h('p', { class: 'step-p', html: t(x) })),
        list: (items, ordered) => { const el = h(ordered ? 'ol' : 'ul', { class: 'step-list' }); (items || []).forEach((it) => el.appendChild(h('li', { html: t(it) }))); host.appendChild(el); return el; },
        note: (x) => host.appendChild(h('div', { class: 'note', html: t(x) })),
        add: (el) => { host.appendChild(el); return el; },
        widget: (el) => { const w = h('div', { class: 'widget' }, el); host.appendChild(w); return el; },
        gate: (on) => setContinue(on),
        setHint: (x) => { hint.textContent = t(x) || ''; },
        setContinueLabel: (x) => { continueBtn.textContent = t(x); },
        hideContinue: () => { continueBtn.style.display = 'none'; },
        showContinue: () => { continueBtn.style.display = ''; },
        onContinue: (fn) => { onNext = fn; },
        next: doNext,
        // hand the learner a collectible word once a play-step idea lands (quizzes use cfg.unlock instead)
        unlock: (term, def) => unlockWord(host, term, def),
        hasWord,
        quiz: (cfg) => buildQuiz(api, cfg, setContinue),
        stepIndex: cur, stepCount: steps.length, lessonIndex: idx,
      };

      setContinue(true);
      les.steps[cur](api);
    }

    renderStep();
  }

  // ---------- quiz widget ----------
  function buildQuiz(api, cfg, setContinue) {
    setContinue(false);
    api.setHint(L('Pick an answer to continue', 'اختر إجابة عشان تكمّل'));
    const wrap = h('div', { class: 'widget' });
    if (cfg.question) wrap.appendChild(h('div', { class: 'lede', style: { marginBottom: '4px', color: 'var(--txt)', fontWeight: '600' }, html: t(cfg.question) }));
    const opts = h('div', { class: 'quiz-opts' });
    const fb = h('div', { class: 'feedback' });
    let answered = false;
    const keys = 'ABCD';
    // Shuffle option order so the correct answer isn't always first/second — applies to every quiz in both courses.
    const ordered = cfg.options.slice();
    for (let i = ordered.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const sw = ordered[i]; ordered[i] = ordered[j]; ordered[j] = sw; }
    ordered.forEach((o, i) => {
      const btn = h('button', { class: 'opt' }, h('span', { class: 'opt-key' }, keys[i]), h('span', { html: t(o.t) }));
      btn.addEventListener('click', () => {
        if (answered && o.ok) return;
        if (o.ok) {
          answered = true;
          btn.classList.add('correct');
          opts.querySelectorAll('.opt').forEach(b => { b.classList.add('locked'); if (b !== btn) b.classList.add('dim'); });
          fb.className = 'feedback ok show'; fb.innerHTML = '<b>' + t(L('Correct.', 'صحيح.')) + '</b> ' + (t(o.why) || t(cfg.why) || '');
          setContinue(true); api.setHint('');
          Effects.sound.correct();
          // the dopamine reveal: now that the idea clicked, hand over its real name as a prize
          if (cfg.unlock) setTimeout(() => unlockWord(wrap, cfg.unlock.term, cfg.unlock.def), 300);
        } else {
          btn.classList.add('wrong'); btn.classList.add('locked');
          fb.className = 'feedback no show'; fb.innerHTML = '<b>' + t(L('Not quite.', 'مو بالضبط.')) + '</b> ' + (t(o.why) || t(L('Try another option.', 'جرّب خيار ثاني.')));
          Effects.sound.wrong();
          setTimeout(() => { btn.classList.remove('wrong'); }, 500);
        }
      });
      opts.appendChild(btn);
    });
    wrap.appendChild(opts); wrap.appendChild(fb);
    api.host.appendChild(wrap);
    return wrap;
  }

  // ---------- lesson completion ----------
  function finishLesson(les, quiet, preview) {
    const firstTime = !state.completed.includes(les.id);
    if (!preview) {
      if (firstTime) { state.completed.push(les.id); }
      save();
    }

    const idx = LESSONS.findIndex(l => l.id === les.id);
    const isLast = idx === LESSONS.length - 1;
    const allDone = state.completed.length >= LESSONS.length;
    rerender = () => finishLesson(les, true);

    if (!quiet) { Effects.confetti(isLast && allDone ? 220 : 140); Effects.sound.win(); }

    const root = h('div', { class: 'complete fade-in' });
    root.appendChild(h('div', { class: 'medal' }, allDone && isLast ? '🏆' : '⭐'));
    root.appendChild(h('h1', {}, t(allDone && isLast ? L('Course complete!', 'خلّصت المسار!') : L('Lesson complete!', 'خلّصت الدرس!'))));
    root.appendChild(h('p', {}, t(allDone && isLast
      ? L("You just walked the entire path of supervised learning — from raw pixels to a network that reads handwriting. That's the whole core loop of deep learning.",
          'أنت كذا خلّصت المسار الكامل للتعلّم المُوجَّه، من البكسلات الخام إلى شبكة تقرأ خطّ اليد. هذه هي الحلقة الأساسية كاملةً للتعلّم العميق.')
      : (les.done && t(les.done)) || L('Nice work. Another piece of the machine, understood.', 'أحسنت! فهمت جزء جديد من الآلة.'))));
    if (state.words.length) root.appendChild(h('div', { class: 'word-tally' },
      '🎖️ ' + t(L('{count} AI words in your pocket', '{count} كلمة ذكاء اصطناعي في جيبك')).replace('{count}', state.words.length)));

    const row = h('div', { class: 'btn-row', style: { justifyContent: 'center', marginTop: '8px' } });
    if (!isLast) row.appendChild(h('button', { class: 'btn btn-primary btn-large', onclick: () => openLesson(idx + 1) }, t(L('Next lesson →', 'الدرس التالي ←'))));
    row.appendChild(h('button', { class: 'btn' + (isLast ? ' btn-large' : ''), onclick: () => renderHome() }, t(L('Back to path', 'العودة إلى المسار'))));
    root.appendChild(row);
    if (allDone && isLast) root.appendChild(h('div', { class: 'credit' }, h('span', {}, t(L('A learning experience by ', 'تجربة تعليمية بقلم ')), h('b', {}, t(L('Dahab', 'Dahab'))))));
    mount(root);

    updateCourseBar();
  }

  // ---------- boot ----------
  function start() {
    load();
    if (window.NN) NN.load();
    Effects.bgNet();
    applyLang();
    refreshStats();
    document.getElementById('brand').addEventListener('click', () => { save(); renderHome(); });
    const tgl = document.getElementById('lang-toggle');
    if (tgl) tgl.addEventListener('click', () => setLang(state.lang === 'ar' ? 'en' : 'ar'));
    const wpill = document.getElementById('stat-words');
    if (wpill) wpill.addEventListener('click', () => { save(); renderHome(); setTimeout(() => { const sh = document.querySelector('.word-shelf'); if (sh) sh.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 80); });
    const params = new URLSearchParams(window.location.search);
    const previewLesson = params.get('lesson');
    const previewComplete = params.get('complete');
    const previewIndex = LESSONS.findIndex((lesson) => lesson.id === (previewLesson || previewComplete));
    if (previewIndex >= 0 && previewComplete) finishLesson(LESSONS[previewIndex], true, true);
    else if (previewIndex >= 0) openLesson(previewIndex, Math.max(0, Number(params.get('step')) || 0));
    else renderHome();
  }

  return { start, registerLessons, registerCourses, openLesson, h, t, L, setLang, toast, renderHome, state, get lang() { return state.lang; }, get LESSONS() { return LESSONS; } };
})();
