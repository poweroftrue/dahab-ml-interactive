/* lessons.js — the interactive course content (English + Arabic). */
(function () {
  const h = App.h;
  const t = App.t, L = App.L;              // i18n helpers
  const lang = () => App.lang;
  const SAMPLES = window.MNIST_SAMPLES || [];
  const sampleVec = (i) => NN.decodeSample(SAMPLES[i].b64);

  // ---------- shared widgets ----------

  // 28x28 grid renderer. vec = normalized [0,1] length 784.
  function pixelGrid(vec, opts) {
    opts = opts || {};
    const grid = h('div', { class: 'pixel-grid' + (opts.numbers ? ' numbers' : '') });
    const cells = [];
    for (let i = 0; i < 784; i++) {
      const v = vec[i];
      const px = h('div', { class: 'px' });
      const g = Math.round(v * 255);
      px.style.background = `rgb(${g},${g},${g})`;
      if (opts.numbers) px.textContent = g;
      if (opts.onHover) {
        const idx = i;
        px.addEventListener('mouseenter', () => opts.onHover(idx, v, px));
        px.addEventListener('mousedown', () => opts.onHover(idx, v, px));
      }
      cells.push(px); grid.appendChild(px);
    }
    grid._cells = cells;
    return grid;
  }

  // A magnifier loupe over a REAL digit. Move/drag across it: a circular zoom follows the
  // pointer and a live readout shows x · y · the pixel's brightness. (Our answer to Brilliant's
  // pixel-inspector — but on a digit our own network actually reads.)
  function loupe(vec, opts) {
    opts = opts || {};
    const Z = opts.zoom || 7;               // Z×Z neighborhood shown magnified
    const LP = 128;                         // loupe diameter (px)
    const wrap = h('div', { class: 'loupe' });
    const stage = h('div', { class: 'loupe-stage' });
    const cv = h('canvas', { width: 28, height: 28, class: 'loupe-digit' });
    vecToCanvas(cv, vec);
    const marker = h('div', { class: 'loupe-marker' });
    const glass = h('canvas', { width: LP, height: LP, class: 'loupe-glass' });
    const gctx = glass.getContext('2d');
    const ACC = (getComputedStyle(document.documentElement).getPropertyValue('--app-accent') || '#2f81f7').trim();
    stage.appendChild(cv); stage.appendChild(marker); stage.appendChild(glass);
    const rx = h('b', {}, '—'), ry = h('b', {}, '—'), rv = h('b', {}, '—'), dot = h('i');
    const valLabel = opts.raw ? L('brightness', 'السطوع') : L('value', 'القيمة');
    const readout = h('div', { class: 'loupe-read', dir: 'ltr' },
      h('span', {}, 'x ', rx), h('span', {}, 'y ', ry),
      h('span', { class: 'val' }, t(valLabel), ' ', rv),
      h('div', { class: 'loupe-bar' }, dot));

    function setReadout(col, row) {
      const v = vec[row * 28 + col];
      rx.textContent = col; ry.textContent = row;
      rv.textContent = opts.raw ? Math.round(v * 255) : v.toFixed(2);
      dot.style.left = (v * 100) + '%';
    }
    function show(col, row) {
      col = Math.max(0, Math.min(27, col)); row = Math.max(0, Math.min(27, row));
      setReadout(col, row);
      const S = cv.clientWidth || 240, cell = S / 28;
      marker.style.cssText = `display:block;left:${col * cell}px;top:${row * cell}px;width:${cell}px;height:${cell}px`;
      const half = (Z - 1) / 2, ps = LP / Z;
      gctx.clearRect(0, 0, LP, LP);
      for (let dy = -half; dy <= half; dy++) for (let dx = -half; dx <= half; dx++) {
        const cc = col + dx, rr = row + dy, inb = cc >= 0 && cc < 28 && rr >= 0 && rr < 28;
        const g = inb ? Math.round(vec[rr * 28 + cc] * 255) : 0;
        gctx.fillStyle = `rgb(${g},${g},${g})`;
        gctx.fillRect((dx + half) * ps, (dy + half) * ps, ps + 0.6, ps + 0.6);
      }
      gctx.strokeStyle = ACC; gctx.lineWidth = 2.5;
      gctx.strokeRect(half * ps + 1.5, half * ps + 1.5, ps - 3, ps - 3);
      let gx = col * cell + cell / 2 - LP / 2, gy = row * cell + cell / 2 - LP - 16;
      gx = Math.max(-LP / 4, Math.min(S - LP * 3 / 4, gx));
      if (gy < -LP / 3) gy = row * cell + cell / 2 + 16;
      glass.style.cssText = `display:block;left:${gx}px;top:${gy}px`;
    }
    function at(e) { const r = cv.getBoundingClientRect(); show(Math.floor((e.clientX - r.left) / r.width * 28), Math.floor((e.clientY - r.top) / r.height * 28)); }
    stage.addEventListener('pointermove', at);
    stage.addEventListener('pointerdown', (e) => { try { stage.setPointerCapture(e.pointerId); } catch (_) {} at(e); });
    stage.addEventListener('pointerleave', () => { glass.style.display = 'none'; marker.style.display = 'none'; });

    let cx = 0, cy = 0, sum = 0; for (let i = 0; i < 784; i++) { const v = vec[i]; sum += v; cx += (i % 28) * v; cy += ((i / 28) | 0) * v; }
    setReadout(Math.round(cx / sum) || 14, Math.round(cy / sum) || 14);
    wrap.appendChild(stage); wrap.appendChild(readout);
    if (opts.caption) wrap.appendChild(h('div', { class: 'loupe-cap' }, t(opts.caption)));
    return wrap;
  }

  // probability bars 0-9. returns {el, update(probs)}
  function probBars() {
    const el = h('div', { class: 'probs' });
    const rows = [];
    for (let d = 0; d < 10; d++) {
      const fill = h('i');
      const pct = h('span', { class: 'pct' }, '0%');
      const row = h('div', { class: 'prob' },
        h('span', { class: 'd' }, String(d)),
        h('div', { class: 'bar' }, fill),
        pct);
      rows.push({ row, fill, pct }); el.appendChild(row);
    }
    function update(probs) {
      let top = 0; for (let d = 1; d < 10; d++) if (probs[d] > probs[top]) top = d;
      rows.forEach((r, d) => {
        r.fill.style.width = (probs[d] * 100).toFixed(1) + '%';
        r.pct.textContent = (probs[d] * 100).toFixed(probs[d] > 0.995 ? 0 : 1) + '%';
        r.row.classList.toggle('top', d === top);
      });
      return top;
    }
    return { el, update };
  }

  function vecToCanvas(cv, vec) {
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(28, 28);
    for (let i = 0; i < 784; i++) { const g = Math.round(vec[i] * 255); img.data[i*4]=g; img.data[i*4+1]=g; img.data[i*4+2]=g; img.data[i*4+3]=255; }
    ctx.putImageData(img, 0, 0);
  }

  // ===========================================================
  //  Network visualization (canvas) — diagram stays LTR
  // ===========================================================
  function NetViz() {
    const cv = h('canvas', { class: 'net-canvas' });
    const DPR = Math.min(2, window.devicePixelRatio || 1);
    const cols = [
      { n: 10, label: '784', color: '#79c0ff' },
      { n: 8, label: '256', color: '#4493f8' },
      { n: 6, label: '128', color: '#388bfd' },
      { n: 10, label: '10', color: '#3fb950' },
    ];
    let act = cols.map(c => new Float32Array(c.n));
    let wave = 1;
    let W = 600, Hpx = 320;

    function layout() {
      const rect = cv.getBoundingClientRect();
      W = Math.max(280, rect.width); Hpx = Math.min(340, Math.max(220, W * 0.5));
      cv.width = W * DPR; cv.height = Hpx * DPR;
      cv.style.height = Hpx + 'px';
    }
    function nodePos(ci, ni) {
      const padX = 46, padY = 28;
      const x = padX + (W - 2 * padX) * (ci / (cols.length - 1));
      const c = cols[ci];
      const span = Hpx - 2 * padY;
      const y = padY + (c.n === 1 ? span / 2 : span * (ni / (c.n - 1)));
      return { x, y };
    }
    function draw() {
      const ctx = cv.getContext('2d');
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.clearRect(0, 0, W, Hpx);
      for (let ci = 0; ci < cols.length - 1; ci++) {
        const reach = wave - ci;
        for (let a = 0; a < cols[ci].n; a++) {
          for (let b = 0; b < cols[ci + 1].n; b++) {
            const p1 = nodePos(ci, a), p2 = nodePos(ci + 1, b);
            const lit = Math.max(0, Math.min(1, reach)) * Math.min(1, act[ci][a] * 1.5 + 0.05);
            ctx.strokeStyle = `rgba(140,160,240,${0.04 + lit * 0.28})`;
            ctx.lineWidth = 0.5 + lit * 1.4;
            ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
          }
        }
      }
      for (let ci = 0; ci < cols.length; ci++) {
        const c = cols[ci];
        const lit = Math.max(0, Math.min(1, wave - ci + 0.5));
        for (let ni = 0; ni < c.n; ni++) {
          const p = nodePos(ci, ni);
          const a = act[ci][ni] * lit;
          ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, 7);
          ctx.fillStyle = '#0d1117'; ctx.fill();
          if (a > 0.02) {
            ctx.save(); ctx.shadowBlur = 18 * a; ctx.shadowColor = c.color;
            ctx.beginPath(); ctx.arc(p.x, p.y, 4 + a * 5, 0, 7);
            ctx.fillStyle = c.color; ctx.globalAlpha = 0.4 + a * 0.6; ctx.fill(); ctx.restore();
          }
          ctx.lineWidth = 1.5; ctx.strokeStyle = `rgba(240,246,252,${0.2 + a * 0.6})`;
          ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, 7); ctx.stroke();
          if (ci === cols.length - 1) {
            ctx.fillStyle = `rgba(240,246,252,${0.5 + a * 0.5})`;
            ctx.font = '700 12px "Inter", sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
            ctx.fillText(String(ni), p.x + 16, p.y);
          }
        }
        ctx.fillStyle = 'rgba(145,152,161,.6)'; ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        ctx.fillText(c.label, nodePos(ci, 0).x, Hpx - 16);
      }
    }
    function setFromReal(input, res) {
      for (let k = 0; k < 10; k++) { let s = 0; for (let j = 0; j < 78; j++) s += input[k * 78 + j] || 0; act[0][k] = Math.min(1, s / 22); }
      const pool = (arr, n) => { const out = new Float32Array(n); const step = arr.length / n; let mx = 0; for (let k = 0; k < n; k++){ let s=0; for(let j=0;j<step;j++) s+=arr[(k*step+j)|0]; out[k]=s/step; if(out[k]>mx)mx=out[k]; } if(mx>0) for(let k=0;k<n;k++) out[k]/=mx; return out; };
      act[1] = pool(res.h1, 8); act[2] = pool(res.h2, 6);
      const op = new Float32Array(10); for (let d = 0; d < 10; d++) op[d] = res.probs[d]; act[3] = op;
    }
    function animateForward(ms, done) {
      const t0 = performance.now();
      function step(tn) {
        wave = Math.min(3.0, ((tn - t0) / ms) * 3.4);
        draw();
        if (wave < 3.0) requestAnimationFrame(step); else { wave = 3.0; draw(); done && done(); }
      }
      wave = 0; requestAnimationFrame(step);
    }
    window.addEventListener('resize', () => { layout(); draw(); });
    setTimeout(() => { layout(); draw(); }, 30);
    return { el: cv, setFromReal, animateForward, draw, _relayout: () => { layout(); draw(); } };
  }

  // ===========================================================
  //  LESSON 0 — Orientation (the big idea, no math)
  // ===========================================================
  const lesson0 = {
    id: 'intro', icon: '🧭',
    title: L('0 · The big idea', '0 · الفكرة الكبرى'),
    subtitle: L('What we’re building — and how machines actually learn.', 'وش اللي نبنيه، وكيف الآلات تتعلّم فعلًا.'),
    tag: L('start here', 'ابدأ من هنا'),
    done: L('You’ve got the map. Now let’s build it — one small piece at a time.', 'صارت معاك الخريطة. يلا نبنيها، قطعة صغيرة كل مرة.'),
    steps: [
      (s) => {
        s.kicker(L('The goal', 'الهدف'));
        s.title(L('Teach a machine to read a number', 'علّم آلة تقرا رقم'));
        s.lede(L("You can read a scribbled number in a blink. We’re going to teach a machine to do the very same thing.",
          "إنت تقرا رقم مخربش في غمضة عين. وبنعلّم آلة تسوّي نفس الشي بالضبط."));
        s.p(L("By the end, it reads a number <b>you</b> draw with your own hand. These messy little pictures are what it learns from:",
          "وبالنهاية بتقرا رقم <b>إنت</b> ترسمه بيدك. والصور الصغيرة المتوحّشة هذي هي اللي تتعلّم منها:"));
        const picks = [7, 2, 0, 5, 9, 3];
        const row = h('div', { style: { display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center' } });
        const labels = [];
        picks.forEach((idx) => {
          const cv = h('canvas', { width: 28, height: 28 });
          cv.style.cssText = 'width:64px;height:64px;image-rendering:pixelated;border-radius:10px;border:1px solid var(--app-border);background:#000';
          vecToCanvas(cv, sampleVec(idx));
          const lab = h('div', { dir: 'ltr', style: { textAlign: 'center', marginTop: '4px', fontWeight: '700', color: 'var(--app-success)', opacity: '0', transition: 'opacity .3s' } }, String(SAMPLES[idx].label));
          labels.push(lab);
          row.appendChild(h('div', {}, cv, lab));
        });
        let revealed = false;
        const btn = h('button', { class: 'btn', style: { margin: '14px auto 0', display: 'flex' }, onclick: () => { revealed = !revealed; labels.forEach(l => l.style.opacity = revealed ? '1' : '0'); btn.textContent = t(revealed ? L('Hide the answers', 'خبِّ الإجابات') : L('Read them for me', 'اقراها لي')); Effects.sound.pop(); } }, t(L('Read them for me', 'اقراها لي')));
        s.widget(h('div', {}, row, btn));
        s.note(L("You read those in a snap — no effort, no rulebook in your head. That effortless knack is exactly the <b>superpower we’re going to build</b>.",
          "قريتها على طول، بدون أي مجهود ولا كتاب قواعد في راسك. هذي الموهبة التلقائية بالضبط هي <b>القوة الخارقة اللي بنبنيها</b>."));
      },
      (s) => {
        s.kicker(L('The big idea', 'الفكرة الكبرى'));
        s.title(L('A machine learns the way you did', 'الآلة تتعلّم زي ما إنت تعلّمت'));
        s.lede(L("Nobody handed you a rulebook for the shape of a “7.” You just saw thousands of them growing up — until it clicked.",
          "محّد عطاك كتاب قواعد لشكل الـ«7». إنت بس شفت آلاف منها وإنت تكبر، لين ما الفكرة ثبتت."));
        s.p(L("We do the very same thing to a machine — show it example after example, each one with the answer attached, like flashcards:",
          "ونسوّي نفس الشي بالضبط مع الآلة، نوريها مثال ورا مثال، كل واحد معاه إجابته، زي بطاقات المذاكرة:"));
        s.list([
          L('Show it one', 'وريها وحدة'),
          L('Let it guess', 'خلّيها تخمّن'),
          L('Tell it the answer', 'قول لها الجواب'),
          L('Repeat — thousands of times', 'كرّر، آلاف المرات'),
        ]);
        s.p(L("Learning from <b>examples</b> instead of rules — that’s the whole trick. It even has a name, and you’re about to earn it.",
          "التعلّم من <b>الأمثلة</b> بدل القواعد، هذي الحيلة كلها. وحتى لها اسم، وإنت على وشك تكسبه."));
        s.quiz({
          question: L('So how will our machine learn to know its numbers?', 'طيب كيف آلتنا بتتعلّم تعرف أرقامها؟'),
          unlock: { term: L('machine learning', 'تعلّم الآلة'), def: L('teaching a computer by <b>showing it examples</b> — instead of writing out the rules yourself.', 'تعليم الكمبيوتر عن طريق <b>عرض أمثلة عليه</b>، بدل ما تكتب القواعد بنفسك.') },
          options: [
            { t: L('By memorizing a strict rulebook for every shape', 'تحفظ كتاب قواعد صارم لكل شكل'), why: L('Handwriting is endlessly messy — no rulebook could cover every wonky 7. That’s exactly why rules fail here.', 'خط اليد متوحّش بلا نهاية، وما فيه كتاب قواعد يغطّي كل «7» معوجّة. عشان كذا القواعد تفشل هنا.') },
            { t: L('By seeing lots of examples and spotting the pattern itself', 'تشوف أمثلة كثيرة وتلقط النمط بنفسها'), ok: true, why: L('Exactly. Show it enough examples and it works out the pattern on its own — no rules needed.', 'بالضبط. وريها أمثلة كفاية، تكتشف النمط لحالها، بدون أي قواعد.') },
            { t: L('By asking a person every single time', 'تسأل واحد في كل مرة'), why: L('Then the machine isn’t really doing anything. The whole point is for it to figure it out alone.', 'كذا الآلة ما تسوّي شي. الهدف كله إنها تكتشفها بنفسها.') },
            { t: L('It just can’t be done', 'ما تنعمل ببساطة'), why: L('Oh, it can — and you’ll watch it happen for real, on your own drawing.', 'تنعمل وأكيد، وبتشوفها تصير قدامك، وعلى رسمتك إنت.') },
          ],
        });
      },
      (s) => {
        s.kicker(L('The plan', 'الخطة'));
        s.title(L('Five tiny steps', 'خمس خطوات صغيرة'));
        s.lede(L("One idea at a time. Here’s the whole path ahead:",
          "فكرة وحدة كل مرة. وهذا الطريق كله اللي قدامك:"));
        const stops = [
          ['🔢', L('Turn a picture into numbers', 'حوّل الصورة لأرقام'), L('the only thing a machine understands', 'الشي الوحيد اللي تفهمه الآلة')],
          ['⚡', L('Meet the tiny decider', 'تعرّف على المُقرِّر الصغير'), L('it weighs things up, then chooses', 'يوزن الأمور، وبعدين يختار')],
          ['🕸️', L('Team them up', 'جمّعها فريق'), L('thousands of deciders, together', 'آلاف المقرّرين، مع بعض')],
          ['📉', L('Let it practice', 'خلّها تتمرّن'), L('until the guesses turn right', 'لين ما التخمينات تصير صح')],
          ['✏️', L('Read your handwriting', 'تقرا خط يدك'), L('draw a number, watch it work', 'ارسم رقم وشوفها تشتغل')],
        ];
        const grid = h('div', { class: 'recap-grid' });
        stops.forEach((st, i) => grid.appendChild(h('div', { class: 'recap-step' }, h('div', { class: 'n' }, String(i + 1)), h('div', {}, h('h4', {}, t(st[1])), h('p', {}, t(st[2]))))));
        s.widget(grid);
        s.note(L("Each step builds on the last. If a piece feels quick, that’s fine — it clicks the moment you <b>play</b> with it.",
          "كل خطوة تبني على اللي قبلها. ولو حسّيت جزء سريع، عادي، يثبت أول ما <b>تلعب</b> فيه."));
      },
    ],
  };

  // ===========================================================
  //  LESSON 1 — Pixels to Numbers
  // ===========================================================
  const lesson1 = {
    id: 'pixels', icon: '🔢',
    title: L('1 · A picture is just numbers', '1 · الصورة مجرّد أرقام'),
    subtitle: L('Turn a scribble into something a machine can work with.', 'حوّل خربشة لشي الآلة تقدر تشتغل عليه.'),
    tag: L('picture → numbers', 'صورة ← أرقام'),
    done: L('You turned a picture into a row of numbers — the only language a machine speaks.', 'حوّلت صورة لصف من الأرقام، اللغة الوحيدة اللي تفهمها الآلة.'),
    steps: [
      (s) => {
        s.kicker(L('Start simple', 'نبدأ ببساطة'));
        s.title(L('Why turn a picture into numbers?', 'ليش نحوّل الصورة لأرقام؟'));
        s.lede(L('A computer never really “sees.” It just does math.',
          'الكمبيوتر ما يشوف بصدق. هو بس يحسب.'));
        s.p(L('So step one is always the same: <b>turn the thing into numbers</b> — like weighing a recipe in grams before the kitchen scale is any use.',
          'فالخطوة الأولى دايمًا وحدة: <b>حوّل الشي لأرقام</b>، زي ما توزن وصفة بالجرام قبل ما الميزان يفيدك أصلًا.'));
        s.p(L('Good news — a picture is <b>already</b> numbers in disguise:',
          'وخبر حلو: الصورة <b>أصلًا</b> أرقام متخفّية:'));
        s.list([
          L('Zoom in far enough', 'كبّرها كفاية'),
          L('Every tiny dot = one brightness number', 'كل نقطة صغيرة = رقم سطوع واحد'),
          L('<code>0</code> = pure black … <code>255</code> = pure white', '<code>0</code> = أسود غامق … <code>255</code> = أبيض ناصع'),
        ]);
        const vec = sampleVec(3);
        s.widget(loupe(vec, { raw: true, caption: L('Drag across the number — each dot is just one brightness number.', 'سحّب فوق الرقم — كل نقطة مجرّد رقم سطوع واحد.') }));
        s.note(L("That’s the whole trick: a picture <b>is</b> a grid of numbers. Next we line them all up so the machine can read them.",
          "هذي الحيلة كلها: الصورة <b>هي</b> شبكة أرقام. وبعدها نصُفّها كلها عشان الآلة تقدر تقراها."));
      },
      (s) => {
        s.kicker(L('The data', 'البيانات'));
        s.title(L('A picture a machine can read', 'صورة الآلة تقدر تقراها'));
        s.lede(L('A machine doesn’t see a “3.” It sees a grid of brightness numbers — 28 across, 28 down.',
          'الآلة ما تشوف الرقم «3». هي تشوف شبكة أرقام سطوع، 28 بالعرض و28 بالطول.'));
        s.p(L('Each one runs from 0 (black) to 255 (white). Hover the picture to inspect any dot.',
          'كل واحد من 0 (أسود) لـ255 (أبيض). مرّر فوق الصورة عشان تفحص أي نقطة.'));
        const vec = sampleVec(3);
        let numbers = false;
        const readout = h('div', { class: 'pixel-read' },
          h('div', { class: 'row' }, h('span', {}, t(L('which dot', 'أي نقطة'))), h('b', { id: 'r-idx' }, '—')),
          h('div', { class: 'row' }, h('span', {}, t(L('brightness (0–255)', 'السطوع (0–255)'))), h('b', { id: 'r-raw' }, '—')),
          h('div', { style: { marginTop: '8px', color: 'var(--txt-faint)', fontSize: '12px' } }, t(L('Dark dots are low numbers, bright dots are high. That’s all a picture is.', 'النقاط الغامقة أرقام صغيرة، والفاتحة كبيرة. وهذا كل اللي في الصورة.'))),
        );
        const onHover = (idx, v, px) => {
          host._grid && host._grid._cells.forEach(c => c.classList.remove('hot'));
          px.classList.add('hot');
          readout.querySelector('#r-idx').textContent = idx;
          readout.querySelector('#r-raw').textContent = Math.round(v * 255);
        };
        const host = h('div');
        function build() { const grid = pixelGrid(vec, { numbers, onHover }); host._grid = grid; return grid; }
        const gridHolder = h('div', {}, build());
        const toggle = h('div', { class: 'toggle-row' },
          h('button', { class: 'on' }, t(L('Image', 'صورة'))),
          h('button', {}, t(L('Numbers', 'أرقام'))));
        const tb = toggle.querySelectorAll('button');
        tb[0].onclick = () => { numbers = false; tb[0].classList.add('on'); tb[1].classList.remove('on'); gridHolder.innerHTML=''; gridHolder.appendChild(build()); };
        tb[1].onclick = () => { numbers = true; tb[1].classList.add('on'); tb[0].classList.remove('on'); gridHolder.innerHTML=''; gridHolder.appendChild(build()); Effects.sound.tick(); };
        s.widget(h('div', {}, toggle, h('div', { class: 'pixel-wrap' }, gridHolder, h('div', { class: 'pixel-side' }, readout))));
        s.setHint(L('Tip: tap “Numbers” to see the actual numbers behind the picture', 'نصيحة: دوس «أرقام» عشان تشوف الأرقام اللي وراء الصورة'));
      },
      (s) => {
        s.kicker(L('Line them up', 'صُفّها'));
        s.title(L('From a grid to one long row', 'من شبكة لصف طويل واحد'));
        s.lede(L('A machine likes its numbers in one long row, not a square grid.',
          'الآلة تحب أرقامها في صف واحد طويل، مو شبكة مربّعة.'));
        s.p(L('So we take the rows and lay them end to end — one long line of numbers.',
          'فناخذ الصفوف ونحطّها ورا بعض، خط واحد طويل من الأرقام.'));
        const vec = sampleVec(7);
        const strip = h('div', { class: 'flatten-strip' });
        for (let i = 0; i < 784; i++) { const g = Math.round(vec[i] * 255); strip.appendChild(h('div', { class: 'fp', style: { background: `rgb(${g},${g},${g})` } })); }
        s.widget(h('div', { class: 'pixel-wrap' }, pixelGrid(vec), h('div', { style: { fontSize: '40px', color: 'var(--txt-faint)' } }, lang() === 'ar' ? '←' : '→')));
        s.add(h('div', { class: 'code-cap' }, t(L('the same little picture, unrolled into one row', 'نفس الصورة الصغيرة، منشورة في صف واحد'))));
        s.widget(strip);
        s.quiz({
          question: L('Lay a 28-by-28 grid out in one long row. How many numbers is that?', 'صُفّ شبكة 28 في 28 في صف واحد طويل. كم رقم يطلع؟'),
          unlock: { term: L('pixel', 'بكسل'), def: L('one of those tiny dots of brightness. A picture is just a grid of them — here, 28 × 28 = <b>784</b>.', 'وحدة من نقاط السطوع الصغيرة. والصورة مجرّد شبكة منها، هنا 28 × 28 = <b>784</b>.') },
          options: [
            { t: L('28', '28'), why: L('That’s just one side of the grid.', 'هذا طول ضلع واحد بس.') },
            { t: L('784', '784'), ok: true, why: L('28 × 28 = 784. That whole row is what the machine reads.', '28 × 28 = 784. الصف هذا كله هو اللي تقراه الآلة.') },
            { t: L('100', '100'), why: L('More than that — it’s 28 times 28.', 'أكثر، هو 28 في 28.') },
            { t: L('60,000', '60,000'), why: L('That’s how many practice pictures it learns from — not the size of one picture.', 'هذا عدد صور التمرين اللي تتعلّم منها، مو حجم صورة وحدة.') },
          ],
        });
      },
    ],
  };

  // ===========================================================
  //  LESSON 2 — The Neuron
  // ===========================================================
  const lesson2 = {
    id: 'neuron', icon: '⚡',
    title: L('2 · The tiny decider', '2 · المُقرِّر الصغير'),
    subtitle: L('The little thing that weighs stuff up and makes a call.', 'الشي الصغير اللي يوزن الأمور ويقرّر.'),
    tag: L('weigh it up, decide', 'وزِنها، وقرّر'),
    done: L('You’ve mastered the tiny decider — the Lego brick of every AI brain.', 'صرت فاهم المُقرِّر الصغير، لبنة الليجو في أي دماغ ذكاء اصطناعي.'),
    steps: [
      (s) => {
        s.kicker(L('Intuition first', 'الحدس الأول'));
        s.title(L('What’s a tiny decider?', 'وش هو المُقرِّر الصغير؟'));
        s.lede(L("Forget math for a second. It’s just a <b>tiny thing that weighs stuff up and makes a call</b>.",
          "انسَ الرياضيات لحظة. هو مجرّد <b>شي صغير يوزن الأمور ويطلع بقرار</b>."));
        s.p(L("Should you go for a walk? You weigh up the factors:",
          "بتطلع تتمشّى؟ توزن العوامل:"));
        s.list([
          L('Sunny — a big plus', 'الشمس — إضافة كبيرة'),
          L('Cold — a minus', 'البرد — سالب'),
          L('A packed schedule — a minus', 'يومك مزحوم — سالب'),
        ]);
        s.p(L("Add them up, then decide. Toggle the factors and watch it choose.",
          "اجمعها وبعدين قرّر. بدّل العوامل وشوفها تختار."));
        const factors = [
          { icon: '☀️', label: L('It’s sunny', 'الجو مشمس'), w: 3, on: true },
          { icon: '❄️', label: L('It’s cold', 'الجو بارد'), w: -2, on: false },
          { icon: '📚', label: L('Lots to do', 'شغل كثير'), w: -2, on: false },
        ];
        const out = h('div', { class: 'neuron-out' });
        function recompute() {
          let score = 0; factors.forEach(f => { if (f.on) score += f.w; });
          const go = score > 0;
          out.innerHTML = '';
          out.appendChild(h('div', { style: { fontSize: '12px', color: 'var(--app-muted)' } }, t(L('total score', 'مجموع النقاط'))));
          out.appendChild(h('div', { class: 'res ' + (go ? 'fire' : 'dead'), dir: 'ltr' }, (score > 0 ? '+' : '') + score));
          out.appendChild(h('div', { style: { fontWeight: '700', marginTop: '2px', fontSize: '17px', color: go ? 'var(--app-success)' : 'var(--app-muted)' } }, go ? t(L('Go for it! 🚶', 'يلا اطلع! 🚶')) : t(L('Stay cozy 🛋️', 'اقعد في الدفا 🛋️'))));
        }
        const list = h('div', { class: 'neuron-viz' });
        factors.forEach(f => {
          const chip = h('button', { class: 'opt' + (f.on ? ' correct' : ''), style: { cursor: 'pointer', width: '100%' } },
            h('span', { style: { fontSize: '20px' } }, f.icon),
            h('span', { style: { flex: '1' } }, t(f.label)),
            h('span', { class: 'opt-key', dir: 'ltr', style: { minWidth: '34px' } }, (f.w > 0 ? '+' : '') + f.w));
          chip.addEventListener('click', () => { f.on = !f.on; chip.classList.toggle('correct', f.on); recompute(); Effects.sound.tick(); });
          list.appendChild(chip);
        });
        s.widget(h('div', { class: 'neuron-lab' }, list, out)); recompute();
        s.note(L("That’s the whole idea — no math degree needed. A machine does the exact same, just with <b>dials</b> instead of weather. Let’s go turn them.",
          "هذي الفكرة كلها، بدون شهادة رياضيات. والآلة تسوّي نفس الشي بالضبط، بس بـ<b>مقابض</b> بدل الطقس. يلا نلفّها."));
      },
      (s) => {
        s.kicker(L('Now with dials', 'الحين بالمقابض'));
        s.title(L('The same idea, with dials', 'نفس الفكرة، بمقابض'));
        s.lede(L('Real machines don’t use weather. They use <b>dials</b> — one per clue — to set how much each one counts.',
          'الآلات الحقيقية ما تستخدم الطقس. تستخدم <b>مقابض</b>، واحد لكل إشارة، تحدّد كم تحسب كل وحدة.'));
        s.list([
          L('Each clue comes in as a number', 'كل إشارة تجي كرقم'),
          L('Its dial sets how much it counts — turn it below zero and it counts <em>against</em>', 'مقبضها يحدّد كم تحسب، ولفّه تحت الصفر تصير <em>ضدّها</em>'),
          L('Add it all up → if the total’s big enough, it speaks up', 'اجمع الكل ← لو المجموع كبير كفاية، يرفع صوته'),
        ]);
        s.p(L('Drag the dials and watch the call flip.',
          'حرّك المقابض وشوف القرار ينقلب.'));
        const inputs = [0.7, 0.3, 0.9], weights = [0.6, -0.8, 0.5];
        const out = h('div', { class: 'neuron-out' });
        function recompute() {
          let z = 0; for (let i = 0; i < 3; i++) z += inputs[i] * weights[i];
          const fires = z > 0.3;
          out.innerHTML = '';
          out.appendChild(h('div', { style: { fontSize: '12px', color: 'var(--app-muted)' } }, t(L('total', 'المجموع'))));
          out.appendChild(h('div', { class: 'res ' + (fires ? 'fire' : 'dead'), dir: 'ltr' }, z.toFixed(2)));
          out.appendChild(h('div', { style: { fontWeight: '700', marginTop: '2px', fontSize: '16px', color: fires ? 'var(--app-success)' : 'var(--app-muted)' } }, fires ? t(L('speaks up ⚡', 'يرفع صوته ⚡')) : t(L('stays quiet 💤', 'يسكت 💤'))));
        }
        function slider(label, val, min, max, set, color) {
          const v = h('span', { class: 'val' }, (+val).toFixed(2));
          const r = h('input', { type: 'range', min, max, step: '0.01', value: val });
          r.style.accentColor = color;
          r.addEventListener('input', () => { set(+r.value); v.textContent = (+r.value).toFixed(2); recompute(); });
          return h('div', { class: 'slider-row' }, h('label', {}, label), r, v);
        }
        const lab = h('div', { class: 'neuron-lab' });
        const box1 = h('div', { class: 'neuron-viz' }, h('div',{style:{fontSize:'12px',color:'var(--cyan)',fontWeight:'600',marginBottom:'6px'}}, t(L('CLUES × DIALS', 'الإشارات × المقابض'))));
        const inWord = t(L('clue', 'إشارة')), wWord = t(L('dial', 'مقبض'));
        for (let i = 0; i < 3; i++) {
          box1.appendChild(slider(`${inWord} ${i+1}`, inputs[i], 0, 1, v => inputs[i] = v, 'var(--cyan)'));
          box1.appendChild(slider(`${wWord} ${i+1}`, weights[i], -1, 1, v => weights[i] = v, 'var(--violet)'));
        }
        lab.appendChild(box1); lab.appendChild(out);
        s.widget(lab); recompute();
        s.quiz({
          question: L('Turn one clue’s dial all the way down to zero. How much does that clue matter now?', 'لفّ مقبض إشارة وحدة للصفر تمامًا. كم تأثيرها الحين؟'),
          unlock: { term: L('weight', 'الوزن'), def: L('the <b>importance dial</b> on each clue. Turning these dials up and down is exactly how a machine learns.', '<b>مقبض الأهمية</b> على كل إشارة. ولفّ هذي المقابض فوق وتحت هو بالضبط كيف الآلة تتعلّم.') },
          options: [
            { t: L('Not at all — a dial at zero cancels it out', 'أبدًا، المقبض على الصفر يلغيها'), ok: true, why: L('Right. A dial at zero means “ignore this clue.” The dials decide what the decider cares about.', 'صح. المقبض على الصفر معناه «تجاهل هذي الإشارة». المقابض تقرّر وش يهتم له المُقرِّر.') },
            { t: L('It matters more than ever', 'تأثيرها يزيد أكثر من أي وقت'), why: L('The opposite — zero switches it off entirely.', 'بالعكس، الصفر يطفّيها تمامًا.') },
            { t: L('Nothing changes', 'ما يتغيّر شي'), why: L('Watch the total move as you drag — that clue stops counting.', 'شوف المجموع يتحرّك وإنت تسحب، الإشارة هذي تبطّل تحسب.') },
          ],
        });
        s.note(L('A real AI brain has <b>hundreds of thousands</b> of these dials. Learning just means finding good settings for all of them.',
          'دماغ الذكاء الاصطناعي الحقيقي فيه <b>مئات الآلاف</b> من هذي المقابض. والتعلّم هو ببساطة إيجاد ضبط زين لكلها.'));
      },
      (s) => {
        s.kicker(L('Name it', 'سمّها'));
        s.title(L('So… what did you just build?', 'طيب… وش اللي بنيته؟'));
        s.lede(L('That little gadget takes in clues, weighs each on a dial, adds them up, and speaks up when the total’s big enough.',
          'الأداة الصغيرة هذي تاخذ إشارات، توزن كل وحدة بمقبض، تجمعها، وترفع صوتها لو المجموع كبير كفاية.'));
        s.p(L('Simple on its own. But it’s the building block of <em>everything</em> ahead.',
          'بسيطة لحالها. بس هي اللبنة الأساسية لكل اللي جاي.'));
        s.quiz({
          question: L('In one line, what does this tiny decider do?', 'في سطر واحد، وش يسوّي المُقرِّر الصغير هذا؟'),
          unlock: { term: L('neuron', 'الخلية العصبية'), def: L('the proper name for the tiny decider you just built. A whole AI brain is <b>millions</b> of these, wired together.', 'الاسم الرسمي للمُقرِّر الصغير اللي بنيته. ودماغ الذكاء الاصطناعي كله <b>ملايين</b> منها، مربوطة مع بعض.') },
          options: [
            { t: L('Weighs its clues, adds them up, speaks up if the total’s big enough', 'يوزن إشاراته، يجمعها، ويرفع صوته لو المجموع كبير كفاية'), ok: true, why: L('That’s the whole thing — and it has a name you’ve just earned.', 'هذا كل القصة، ولها اسم كسبته الحين.') },
            { t: L('It memorizes the right answer ahead of time', 'يحفظ الإجابة الصح من قبل'), why: L('No memorizing — it just weighs clues and adds them up, live.', 'ما فيه حفظ، هو بس يوزن الإشارات ويجمعها، مباشر.') },
            { t: L('It draws a picture', 'يرسم صورة'), why: L('It makes a yes/no-ish call from numbers — it doesn’t draw.', 'هو يطلع قرار شبه نعم/لا من الأرقام، ما يرسم.') },
          ],
        });
        s.note(L('One decider is cute but weak. The real magic is wiring <b>thousands</b> of them together — that’s next.',
          'مُقرِّر واحد لطيف بس ضعيف. والسحر الحقيقي ربط <b>آلاف</b> منها مع بعض، وهذا اللي جاي.'));
      },
    ],
  };

  // ===========================================================
  //  LESSON 3 — The Network
  // ===========================================================
  const lesson3 = {
    id: 'network', icon: '🕸️',
    title: L('3 · Team them up', '3 · جمّعها فريق'),
    subtitle: L('Watch real numbers flow through a whole team of deciders.', 'شوف أرقام حقيقية تتدفّق في فريق كامل من المقرّرين.'),
    tag: L('a team of deciders', 'فريق من المقرّرين'),
    done: L('You watched a whole team light up and read a real number.', 'شفت فريق كامل يضيء ويقرا رقم حقيقي.'),
    steps: [
      (s) => {
        s.kicker(L('Why so many?', 'ليش هذا العدد الكبير؟'));
        s.title(L('One decider is weak. A team is mighty.', 'مُقرِّر واحد ضعيف. الفريق جبّار.'));
        s.lede(L("On its own, a decider spots only the simplest thing — like “is there ink in this corner?”",
          "لحاله، المُقرِّر يلتقط أبسط شي بس، زي «فيه حبر في هذا الركن؟»."));
        s.p(L("The power comes from <b>stacking</b> them in groups, each building on the last:",
          "القوة تجي من <b>تكديسها</b> في مجموعات، كل وحدة تبني على اللي قبلها:"));
        s.list([
          L('The <b>first</b> deciders find tiny bits — edges, dots', 'المقرّرون <b>الأوائل</b> يلقون أجزاء صغيرة، حواف ونقاط'),
          L('The <b>next</b> ones combine those into curves and loops', 'اللي <b>بعدهم</b> يجمعونها في منحنيات وحلقات'),
          L('The <b>last</b> ones put it together: “that’s a 3”', 'و<b>الأخيرون</b> يركّبونها: «هذا 3»'),
        ]);
        s.p(L("Just like reading builds up in stages: <b>dots → strokes → letters → meaning</b>.",
          "بالضبط زي القراءة تتبنى على مراحل: <b>نقاط ← خطوط ← حروف ← معنى</b>."));
        const stages = [
          ['◹', L('tiny features', 'سمات صغيرة'), L('edges, dots', 'حواف ونقاط')],
          ['◗', L('combinations', 'تركيبات'), L('curves, loops', 'منحنيات وحلقات')],
          ['3', L('the whole digit', 'الرقم كله'), L('“it’s a 3”', '«هذا 3»')],
        ];
        const arrow = lang() === 'ar' ? '←' : '→';
        const flow = h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'center', flexWrap: 'wrap', margin: '4px 0' } });
        stages.forEach((st, i) => {
          flow.appendChild(h('div', { class: 'metric', style: { textAlign: 'center', minWidth: '96px' } },
            h('div', { style: { fontSize: '28px', fontWeight: '700', color: 'var(--app-accent)' } }, st[0]),
            h('div', { style: { fontWeight: '600', fontSize: '13px', marginTop: '4px' } }, t(st[1])),
            h('div', { style: { fontSize: '11px', color: 'var(--app-muted)' } }, t(st[2]))));
          if (i < stages.length - 1) flow.appendChild(h('div', { style: { fontSize: '20px', color: 'var(--app-muted)' } }, arrow));
        });
        s.widget(flow);
        s.quiz({
          question: L('Who decides which little bits (edges, loops…) each group hunts for?', 'مين يقرّر الأجزاء الصغيرة (الحواف، الحلقات…) اللي كل مجموعة تدوّر عليها؟'),
          options: [
            { t: L('The team works it out itself, while it practices', 'الفريق يكتشفها بنفسه وهو يتمرّن'), ok: true, why: L('Right — nobody picks the bits by hand. The team invents whatever helps it get the answer right.', 'صح، محّد يختار الأجزاء بيده. الفريق يبتكر اللي يساعده يوصل للإجابة الصح.') },
            { t: L('A person sets each one by hand', 'واحد يحدّد كل وحدة بيده'), why: L('That was the slow old way. These days the team figures the bits out on its own.', 'هذي الطريقة القديمة البطيئة. الحين الفريق يكتشف الأجزاء بنفسه.') },
            { t: L('They’re fixed and never change', 'ثابتة وما تتغيّر أبدًا'), why: L('They start random and get reshaped on every practice round.', 'تبدأ عشوائية وتتعاد صياغتها في كل جولة تمرين.') },
          ],
        });
      },
      (s) => {
        s.kicker(L('The whole team', 'الفريق كامل'));
        s.title(L('Watch the signal flow through', 'شوف الإشارة تتدفّق'));
        s.lede(L('Wire a pile of deciders into groups and you’ve got a <b>team</b> that reads numbers.',
          'اربط كومة مقرّرين في مجموعات، يطلع لك <b>فريق</b> يقرا الأرقام.'));
        s.p(L('Pick a number and watch the signal travel from the dots on one side to the answer on the other — the trained team lighting up as it goes.',
          'اختر رقم وشوف الإشارة تسافر من النقاط في جهة للإجابة في الجهة الثانية، والفريق المُدرَّب يضيء وهي ماشية.'));
        const viz = NetViz();
        const stage = h('div', { class: 'net-stage' }, viz.el);
        const verdict = h('div', { style: { textAlign:'center', marginTop:'12px', minHeight:'26px', fontFamily:'var(--font-disp)', fontWeight:'700', fontSize:'18px' } }, t(L('Pick a digit to run it →', 'اختر رقم عشان تشغّله ←')));
        const chips = h('div', { class: 'chip-row' });
        let busy = false;
        function run(i) {
          if (busy) return; busy = true;
          const input = sampleVec(i);
          const res = NN.forward(input);
          viz.setFromReal(input, res);
          verdict.innerHTML = t(L('running…', 'يشتغل…'));
          viz.animateForward(1300, () => {
            busy = false;
            const conf = (res.probs[res.pred]*100).toFixed(1);
            verdict.innerHTML = t(L('prediction: <span style="color:var(--mint)">{digit}</span> &nbsp;·&nbsp; <span style="color:var(--txt-dim);font-weight:600">{percent}% sure</span>',
              'التوقّع: <span style="color:var(--mint)">{digit}</span> &nbsp;·&nbsp; <span style="color:var(--txt-dim);font-weight:600">بثقة {percent}%</span>'))
              .replace('{digit}', res.pred).replace('{percent}', conf);
            Effects.sound.correct();
          });
        }
        for (let d = 0; d < 10; d++) chips.appendChild(h('button', { class: 'chip', onclick: (e)=>{ chips.querySelectorAll('.chip').forEach(c=>c.classList.remove('on')); e.currentTarget.classList.add('on'); run(d); } }, String(d)));
        s.widget(h('div',{}, stage, verdict, h('div',{class:'net-controls'}, chips)));
        setTimeout(()=>{ viz._relayout(); }, 60);
        s.setHint(L('Each glowing dot is one decider lighting up on the real number', 'كل نقطة مضيئة هي مُقرِّر يضيء على الرقم الحقيقي'));
      },
      (s) => {
        s.kicker(L('In and out', 'داخل وخارج'));
        s.title(L('Where it starts, where it ends', 'من وين يبدأ، ووين ينتهي'));
        s.lede(L('The team has a first row and a last row, and both are easy to picture:',
          'الفريق له صف أول وصف أخير، وكلاهما سهل تتخيّله:'));
        s.list([
          L('<b>First row:</b> one decider per dot in the picture (784 of them)', '<b>الصف الأول:</b> مُقرِّر واحد لكل نقطة في الصورة (784 منهم)'),
          L('<b>Last row:</b> exactly ten — one for each possible digit, 0 to 9', '<b>الصف الأخير:</b> عشرة بالضبط، واحد لكل رقم محتمل، من 0 لـ9'),
        ]);
        s.p(L('Whichever of the final ten lights up brightest — that’s the team’s answer.',
          'أي واحد من العشرة الأخيرة يضيء أكثر، هذا جواب الفريق.'));
        s.quiz({
          question: L('The last row has exactly ten deciders. Why ten?', 'الصف الأخير فيه عشرة مقرّرين بالضبط. ليش عشرة؟'),
          unlock: { term: L('neural network', 'الشبكة العصبية'), def: L('a big <b>team of deciders</b> wired in rows, each row building on the last. That’s the “brain” you just watched think.', 'فريق كبير من <b>المقرّرين</b> مربوط في صفوف، كل صف يبني على اللي قبله. هذا هو الـ«دماغ» اللي شفته يفكّر.') },
          options: [
            { t: L('One for each possible digit, 0 to 9', 'واحد لكل رقم محتمل، من 0 لـ9'), ok: true, why: L('Right — ten digits, ten final deciders, and the brightest one wins.', 'صح، عشرة أرقام، عشرة مقرّرين أخيرين، والأكثر إضاءة يفوز.') },
            { t: L('Because the picture is ten dots wide', 'لأن الصورة عرضها عشر نقاط'), why: L('Nope — the ten is about the answers (0–9), not the picture size.', 'لا، العشرة عن الإجابات (0–9)، مو عن حجم الصورة.') },
            { t: L('It’s a random number that happened to work', 'رقم عشوائي وصادف يشتغل'), why: L('Not random — there are exactly ten digits to choose between.', 'مو عشوائي، فيه عشرة أرقام بالضبط نختار بينها.') },
          ],
        });
      },
    ],
  };

  // ===========================================================
  //  LESSON 4 — Training (the aha)
  // ===========================================================
  const lesson4 = {
    id: 'training', icon: '📉',
    title: L('4 · The aha moment', '4 · لحظة «آها»'),
    subtitle: L('Same machine, same number — watch practice change everything.', 'نفس الآلة ونفس الرقم، بس شوف كيف التمرين يغيّر كل شي.'),
    tag: L('practice makes it sharp', 'التمرين يشحذها'),
    done: L('You watched a clueless machine practice its way to reading almost perfectly.', 'شفت آلة ما تعرف شي تتمرّن لين صارت تقرا بإتقان تقريبًا.'),
    steps: [
      (s) => {
        s.kicker(L('What is “practice”?', 'وش يعني «التمرين»؟'));
        s.title(L('Learning = guess, check, fix', 'التعلّم = خمّن، تأكّد، عدّل'));
        s.lede(L("How did you learn to toss a ball into a bin? Miss a little left, nudge the next throw right.",
          "كيف تعلّمت ترمي كرة في سلّة؟ مالت يسار شوي، فدفعت الرمية اللي بعدها يمين."));
        s.p(L("It’s <b>exactly that loop</b>:",
          "هي <b>نفس الحلقة بالضبط</b>:"));
        s.list([
          L('The machine <b>guesses</b> a number', 'الآلة <b>تخمّن</b> رقم'),
          L('We see how <b>wrong</b> it was', 'نشوف قد وش كانت <b>غلط</b>'),
          L('It nudges its dials to be a little <b>less wrong</b>', 'تعدّل مقابضها عشان تصير <b>غلط أقل</b> شوي'),
        ]);
        s.p(L("Repeat that tens of thousands of times — until it nails it.",
          "كرّر هذا عشرات الآلاف من المرات، لين ما تظبطها."));
        s.quiz({
          question: L('In one line, what does all that practice actually do?', 'في جملة واحدة، كل هذا التمرين وش يسوّي فعلًا؟'),
          options: [
            { t: L('Nudges the dials, over and over, to shrink the mistakes', 'يعدّل المقابض، مرة ورا مرة، عشان يقلّل الأخطاء'), ok: true, why: L('Exactly — guess, see the mistake, nudge the dials, repeat. That loop is the whole engine of learning.', 'بالضبط: خمّن، شوف الغلط، عدّل المقابض، كرّر. هذي الحلقة هي محرّك التعلّم كله.') },
            { t: L('Adds more deciders to the team', 'يضيف مقرّرين أكثر للفريق'), why: L('The team stays the same size. Practice only changes the <em>dial settings</em>.', 'الفريق يضل بنفس الحجم. التمرين يغيّر <em>ضبط المقابض</em> بس.') },
            { t: L('Memorizes the answers to the test', 'يحفظ إجابات الاختبار'), why: L('It practices on one pile and is judged on numbers it’s never seen — no peeking.', 'يتمرّن على كومة ويتقيّم على أرقام ما شافها، من غير غش.') },
          ],
        });
        s.note(L("Next: meet a machine that hasn’t practiced yet — and watch how lost it is.", "تاليًا: قابِل آلة ما تمرّنت للحين، وشوفها قد وش تايهة."));
      },
      (s) => {
        s.kicker(L('Before practice', 'قبل التمرين'));
        s.title(L('A machine that hasn’t practiced is useless', 'آلة ما تمرّنت ما لها فايدة'));
        s.lede(L('Fresh out of the box, every dial is set <b>at random</b>.',
          'في الأول، كل مقبض مضبوط <b>عشوائي</b>.'));
        s.p(L('Here’s a clear, neatly-written number fed through a brand-new machine. Look how <b>confused and wishy-washy</b> it is.',
          'هذا رقم واضح ومكتوب بنظافة، مرّرناه على آلة جديدة ما تمرّنت. شوف قد وش هي <b>مرتبكة ومتردّدة</b>.'));
        const input = sampleVec(7);
        const res = NN.forwardRandom(input, 12345);
        const bars = probBars();
        const cv = h('canvas', { width:28, height:28 });
        const sub = t(L('guessing “{digit}” at just {percent}% — basically a coin toss',
          'تخمّن «{digit}» بنسبة {percent}% بس، يعني مجرّد رمية عملة'))
          .replace('{digit}', res.pred).replace('{percent}', (res.probs[res.pred]*100).toFixed(0));
        s.widget(h('div', { class:'draw-lab' },
          h('div',{class:'draw-col'}, h('div',{class:'mini-prev'}, (()=>{cv.style.cssText='width:120px;height:120px;image-rendering:pixelated;border-radius:12px;border:1px solid var(--line)';return cv;})(), h('span',{}, t(L('the number we gave it: a “7”', 'الرقم اللي عطيناها: «7»'))))),
          h('div',{}, h('div',{class:'verdict empty'}, h('div',{class:'big'}, String(res.pred)), h('div',{class:'sub'}, sub)), bars.el)));
        vecToCanvas(cv, input);
        bars.update(res.probs);
        s.note(L('It’s a clear 7, but it spreads its bets almost evenly. <b>Random dials ≈ random guesses</b> (~10% each).',
          'هذا رقم 7 واضح، بس توزّع رهاناتها بالتساوي تقريبًا. <b>مقابض عشوائية ≈ تخمينات عشوائية</b> (≈10% لكل واحد).'));
      },
      (s) => {
        s.kicker(L('The big moment', 'اللحظة الكبيرة'));
        s.title(L('Press the button. Watch it learn.', 'دوس الزر. شوفها تتعلّم.'));
        s.lede(L('Quick bet first: can a clueless machine really teach <b>itself</b> to read? Press the button and find out.',
          'راهن بسرعة: تقدر آلة تايهة تعلّم <b>نفسها</b> تقرا فعلًا؟ دوس الزر وتأكّد.'));
        s.p(L('Practice means showing it the examples over and over — each round, every dial gets a little less wrong.',
          'التمرين يعني نوريها الأمثلة مرة ورا مرة، وكل جولة يصير كل مقبض غلط أقل شوي.'));
        s.p(L('The climbing score is how often it’s right on numbers it has <em>never seen</em> — a real exam, so memorizing can’t help. These are the <b>real numbers</b> from a machine that actually practiced.',
          'الدرجة اللي تعلى هي قد وش تطلع صح على أرقام <em>عمرها ما شافتها</em>، امتحان حقيقي فالحفظ ما ينفع. وهذي <b>أرقام حقيقية</b> من آلة تمرّنت فعلًا.'));
        const series = [
          [1,0.238,0.962],[2,0.093,0.972],[3,0.063,0.976],[4,0.046,0.975],[5,0.034,0.975],
          [6,0.027,0.977],[7,0.024,0.980],[8,0.019,0.977],[9,0.018,0.975],[10,0.015,0.981],[11,0.013,0.981],[12,0.011,0.981]
        ];
        const mLoss = h('div', { class:'big loss', dir:'ltr' }, '—'); const mAcc = h('div', { class:'big acc', dir:'ltr' }, '—');
        const chart = h('canvas', { class:'chart', dir:'ltr', width: 560, height: 150 });
        const log = h('div', { class:'epoch-log', dir:'ltr' });
        const grid = h('div', { class:'train-grid' },
          h('div',{class:'metric'}, h('div',{class:'lab'}, t(L('mistakes ↓', 'الأخطاء ↓'))), mLoss),
          h('div',{class:'metric'}, h('div',{class:'lab'}, t(L('% right ↑', '٪ صح ↑'))), mAcc));
        const btn = h('button', { class:'btn btn-primary', style:{margin:'4px auto 0',display:'flex'} }, t(L('▶  Let it practice', '▶  خلّها تتمرّن')));
        const input = sampleVec(7);
        const bars = probBars();
        const verdict = h('div', { class:'verdict empty' }, h('div',{class:'big'},'?'), h('div',{class:'sub'}, t(L('the same “7”, after practice', 'نفس الرقم «7»، بعد التمرين'))));
        const predBox = h('div', { class:'draw-lab', style:{marginTop:'18px',opacity:.4,transition:'opacity .5s'} },
          h('div',{class:'draw-col'}, (()=>{const cv=h('canvas',{width:28,height:28});cv.style.cssText='width:120px;height:120px;image-rendering:pixelated;border-radius:12px;border:1px solid var(--line)';vecToCanvas(cv,input);return cv;})()),
          h('div',{}, verdict, bars.el));
        bars.update(NN.forwardRandom(input,12345).probs);
        s.widget(h('div',{}, grid, chart, log, btn, predBox));
        s.gate(false); s.setHint(L('Let it practice to continue', 'خلّها تتمرّن عشان تكمّل'));

        function drawChart(upTo) {
          const ctx = chart.getContext('2d'), W=560,H=150,pad=24;
          ctx.clearRect(0,0,W,H);
          ctx.strokeStyle='rgba(255,255,255,.06)'; for(let g=0;g<=4;g++){const y=pad+(H-2*pad)*g/4;ctx.beginPath();ctx.moveTo(pad,y);ctx.lineTo(W-pad,y);ctx.stroke();}
          const xat=i=>pad+(W-2*pad)*i/(series.length-1);
          const maxL=series[0][1];
          ctx.strokeStyle='#d29922';ctx.lineWidth=2.5;ctx.beginPath();
          for(let k=0;k<=upTo;k++){const x=xat(k),y=pad+(H-2*pad)*(series[k][1]/maxL);k?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.stroke();
          ctx.strokeStyle='#3fb950';ctx.lineWidth=2.5;ctx.beginPath();
          for(let k=0;k<=upTo;k++){const x=xat(k),a=(series[k][2]-0.9)/0.1,y=pad+(H-2*pad)*(1-a);k?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.stroke();
          for(let k=0;k<=upTo;k++){const x=xat(k);ctx.fillStyle='#d29922';ctx.beginPath();ctx.arc(x,pad+(H-2*pad)*(series[k][1]/maxL),3,0,7);ctx.fill();ctx.fillStyle='#3fb950';ctx.beginPath();ctx.arc(x,pad+(H-2*pad)*(1-(series[k][2]-0.9)/0.1),3,0,7);ctx.fill();}
          ctx.fillStyle='rgba(210,153,34,.95)';ctx.font='600 11px "JetBrains Mono"';ctx.textAlign='left';ctx.fillText(lang()==='ar'?'أخطاء':'mistakes',pad+4,pad+10);
          ctx.fillStyle='rgba(63,185,80,.95)';ctx.fillText(lang()==='ar'?'٪ صح':'% right',pad+4,H-pad-4);
        }
        drawChart(0);
        let running = false;
        btn.onclick = () => {
          if (running) return; running = true; btn.disabled = true; btn.textContent = t(L('training…', 'يتدرّب…'));
          let k = 0;
          const tick = () => {
            const [ep, loss, acc] = series[k];
            mLoss.textContent = loss.toFixed(3); mAcc.textContent = (acc*100).toFixed(1)+'%';
            const lgline = lang()==='ar' ? `جولة <b>${ep}/12</b>  ·  أخطاء ${loss.toFixed(3)}  ·  صح ${(acc*100).toFixed(1)}%` : `round <b>${ep}/12</b>  ·  mistakes ${loss.toFixed(3)}  ·  right ${(acc*100).toFixed(1)}%`;
            log.insertBefore(h('div',{dir:'ltr',html:lgline}), log.firstChild);
            drawChart(k);
            Effects.sound.tick();
            k++;
            if (k < series.length) setTimeout(tick, 230);
            else finishTraining();
          };
          tick();
        };
        function finishTraining() {
          const res = NN.forward(input);
          predBox.style.opacity = '1';
          verdict.className = 'verdict'; verdict.querySelector('.big').textContent = res.pred;
          verdict.querySelector('.sub').textContent = t(L('now {percent}% sure it’s a {digit} — and it’s right',
            'الحين متأكّد {percent}% إنه {digit}، وهو صح'))
            .replace('{percent}', (res.probs[res.pred]*100).toFixed(1)).replace('{digit}', res.pred);
          bars.update(res.probs);
          btn.textContent = t(L('✓ done · 98% right', '✓ خلصت · 98% صح')); btn.classList.add('win');
          Effects.confetti(120); Effects.sound.win();
          s.gate(true); s.setHint('');
          s.unlock(L('training', 'التدريب'), L('showing a machine example after example, nudging its dials less-wrong each time — exactly what you just watched.', 'عرض مثال ورا مثال على الآلة، وتعديل مقابضها لتصير غلط أقل كل مرة، بالضبط اللي شفته للتو.'));
        }
      },
      (s) => {
        s.kicker(L('How it nudges', 'كيف تعدّل'));
        s.title(L('Finding the bottom of the hill', 'كيف تلقى قاع التلّة'));
        s.lede(L('“Less wrong” has a <b>direction</b> — downhill. Each round, it steps toward the bottom, where the mistakes are fewest.',
          'لـ«غلط أقل» <b>اتجاه</b>، وهو لتحت. كل جولة، تخطو ناحية القاع، حيث الأخطاء أقل ما تكون.'));
        s.p(L('How <b>big</b> each step is matters a lot. Drag it and watch the ball hunt for the bottom.',
          'حجم كل خطوة <b>يفرق</b> كثير. حرّكه وشوف الكرة تدوّر على القاع.'));
        const cv = h('canvas', { width: 560, height: 200, dir:'ltr', style:{width:'100%',display:'block'} });
        let lr = 0.08, anim = null;
        // One smooth bowl with a single bottom at x=0. Low lr → rolls down and settles;
        // high lr → each step overshoots the bottom, so it bounces and never settles.
        const XR = 2.5, X0 = -2.0;
        function lossAt(x){ return 3*x*x; }
        function dAt(x){ return 6*x; }   // steeper bowl → overshoot starts ~lr 0.33, so the top third of the slider visibly never settles
        function draw(ballX) {
          const ctx=cv.getContext('2d'),W=560,H=200,ox=W/2,oy=176,sx=W/2/XR,sy=7;
          ctx.clearRect(0,0,W,H);
          ctx.strokeStyle='#4493f8';ctx.lineWidth=3;ctx.beginPath();
          for(let x=-XR;x<=XR;x+=0.04){const cx=ox+x*sx,cy=oy-lossAt(x)*sy;x===-XR?ctx.moveTo(cx,cy):ctx.lineTo(cx,cy);}ctx.stroke();
          const by=oy-lossAt(ballX)*sy, bx=ox+ballX*sx;
          ctx.fillStyle='#3fb950';ctx.shadowBlur=18;ctx.shadowColor='#3fb950';ctx.beginPath();ctx.arc(bx,by,9,0,7);ctx.fill();ctx.shadowBlur=0;
        }
        let ball = X0, shown = X0, fc = 0;
        function startA() {
          if (anim) cancelAnimationFrame(anim);
          ball = X0; shown = X0; fc = 0;
          const loop = () => {
            if ((fc++ % 6) === 0) {                                   // throttle the gradient step → overshoot reads as deliberate bouncing, not a blur
              ball = ball - lr * dAt(ball);
              if (ball > XR) ball = XR; else if (ball < -XR) ball = -XR; // keep the ball on screen when it overshoots
            }
            shown += (ball - shown) * 0.35;                           // ease the dot toward its target so motion stays smooth
            draw(shown);
            anim = requestAnimationFrame(loop);
          };
          loop();
        }
        const lrLabel = h('span',{class:'val'}, lr.toFixed(2));
        const r = h('input',{type:'range',min:0.01,max:0.55,step:0.01,value:lr,style:{flex:'1'}});
        r.addEventListener('input',()=>{lr=+r.value;lrLabel.textContent=lr.toFixed(2);startA();});
        s.widget(h('div',{}, cv, h('div',{class:'slider-row',style:{gridTemplateColumns:'auto 1fr 46px',marginTop:'10px'}}, h('label',{}, t(L('step size', 'حجم الخطوة'))), r, lrLabel)));
        startA();
        s.quiz({
          question: L('Make each step way too big. What happens?', 'خلّ كل خطوة كبيرة أكثر من اللازم بكثير. وش يصير؟'),
          options: [
            { t: L('It overshoots the bottom and never settles', 'تعدّي القاع وما تستقرّ أبدًا'), ok: true, why: L('Yes — giant steps leap past the bottom and bounce around. Too big overshoots; too small crawls forever. A medium step is the sweet spot.', 'إي، الخطوات الضخمة تطفّر فوق القاع وترتدّ يمين وشمال. الكبيرة تعدّي، والصغيرة تزحف بلا نهاية. والخطوة المتوسطة هي الأمثل.') },
            { t: L('It learns perfectly, just faster', 'تتعلّم تمام، بس أسرع'), why: L('Up to a point, bigger is faster — but past it, the steps leap over the bottom.', 'لين نقطة معينة الأكبر أسرع، بس بعدها الخطوات تطفّر فوق القاع.') },
            { t: L('Nothing — step size doesn’t matter', 'ولا شي، حجم الخطوة مو مهم'), why: L('It’s one of the most important settings of all.', 'هذا من أهم الإعدادات كلها.') },
            { t: L('The team grows more deciders', 'الفريق يطلّع مقرّرين أكثر'), why: L('Step size only changes how far it moves each round, never the team.', 'حجم الخطوة يغيّر بعد ما تتحرّك كل جولة بس، مو الفريق.') },
          ],
        });
      },
    ],
  };

  // ===========================================================
  //  LESSON 5 — Draw a digit (showstopper)
  // ===========================================================
  const lesson5 = {
    id: 'draw', icon: '✏️',
    title: L('5 · Draw a number', '5 · ارسم رقم'),
    subtitle: L('The machine you built reads your own handwriting, live.', 'الآلة اللي بنيتها تقرا خط يدك، مباشر.'),
    tag: L('your handwriting, live', 'خط يدك، مباشر'),
    done: L('You watched the machine you built read your very own handwriting.', 'شفت الآلة اللي بنيتها تقرا خط يدك إنت.'),
    steps: [
      (s) => {
        s.kicker(L('The big moment', 'اللحظة الكبيرة'));
        s.title(L('Now you try — draw a number', 'الحين جرّب إنت — ارسم رقم'));
        s.lede(L('This is it — everything you built, reading your <b>own</b> handwriting.',
          'هذي هي — كل اللي بنيته، يقرا خط <b>يدك</b> إنت.'));
        s.p(L('No new ideas here. Just the machine you now understand — the same one that practiced its way to <b>~98% right</b> — running right in your browser.',
          'ما فيه أفكار جديدة. بس الآلة اللي صرت فاهمها، نفس اللي تمرّنت لين صارت <b>صح ~98%</b>، شغّالة في متصفّحك.'));
        s.p(L('Draw any number <b>0–9</b> big in the box, then watch it:',
          'ارسم أي رقم <b>من 0 لـ9</b> كبير في المربّع، وبعدين شوفها:'));
        s.list([
          L('Shrink to a tiny grid', 'تتقلّص لشبكة صغيرة'),
          L('Read it', 'تقراه'),
          L('Show how sure it is', 'تعرض قد وش هي متأكّدة'),
        ]);

        const pad = h('canvas', { class:'draw-pad', width:280, height:280 });
        const prev = h('canvas', { width:28, height:28 });
        const verdict = h('div', { class:'verdict empty' }, h('div',{class:'big'}, '?'), h('div',{class:'sub'}, t(L('waiting for a digit…', 'بانتظار رقم…'))));
        const bars = probBars();
        const ctx = pad.getContext('2d');
        ctx.fillStyle = '#000'; ctx.fillRect(0,0,280,280);
        ctx.lineWidth = 22; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#fff';
        let drawing = false, last = null, hasInk = false, predicted = false;

        function pos(e) {
          const r = pad.getBoundingClientRect();
          const tp = e.touches ? e.touches[0] : e;
          return { x: (tp.clientX - r.left) * (280 / r.width), y: (tp.clientY - r.top) * (280 / r.height) };
        }
        function down(e){ e.preventDefault(); drawing=true; last=pos(e); hasInk=true; line(last,last); }
        function move(e){ if(!drawing)return; e.preventDefault(); const p=pos(e); line(last,p); last=p; schedule(); }
        function up(){ if(!drawing)return; drawing=false; predict(); }
        function line(a,b){ ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke(); }
        let raf=null; function schedule(){ if(raf)return; raf=requestAnimationFrame(()=>{raf=null;predict();}); }

        function predict() {
          if (!hasInk) return;
          const vec = NN.preprocess(pad);
          vecToCanvas(prev, vec);
          const res = NN.forward(vec);
          bars.update(res.probs);
          verdict.className = 'verdict';
          verdict.querySelector('.big').textContent = res.pred;
          verdict.querySelector('.sub').textContent = t(L('{percent}% confident', 'بثقة {percent}%'))
            .replace('{percent}', (res.probs[res.pred]*100).toFixed(1));
          if (!predicted) { predicted = true; s.gate(true); s.setHint(''); pad.classList.add('flash'); setTimeout(()=>pad.classList.remove('flash'),400); Effects.sound.correct(); s.unlock(L('inference', 'الاستدلال'), L('the fancy word for a finished machine making a guess on something brand-new — like your drawing, just now.', 'الكلمة الفخمة لآلة جاهزة تطلّع تخمين على شي جديد تمامًا، زي رسمتك، قبل شوي.')); }
        }
        function clear(){ ctx.fillStyle='#000'; ctx.fillRect(0,0,280,280); hasInk=false; const z=new Float32Array(784); vecToCanvas(prev,z); bars.update(z); verdict.className='verdict empty'; verdict.querySelector('.big').textContent='?'; verdict.querySelector('.sub').textContent= t(L('cleared — draw again', 'انمسح — ارسم من جديد')); }

        pad.addEventListener('mousedown',down); pad.addEventListener('mousemove',move); window.addEventListener('mouseup',up);
        pad.addEventListener('touchstart',down,{passive:false}); pad.addEventListener('touchmove',move,{passive:false}); pad.addEventListener('touchend',up);

        const tools = h('div',{class:'draw-tools'},
          h('button',{class:'btn',onclick:clear}, t(L('↺ Clear', '↺ مسح'))),
          h('div',{class:'mini-prev'}, prev, h('span',{}, t(L('model input · 28×28', 'مدخل النموذج · 28×28')))));
        s.widget(h('div',{class:'draw-lab'},
          h('div',{class:'draw-col'}, pad, tools),
          h('div',{}, verdict, bars.el)));
        s.gate(false); s.setHint(L('Draw a digit to continue', 'ارسم رقم عشان تكمّل'));
        s.p(L('Behind the scenes, your scribble gets tidied up the same way every practice number was:',
          'خلف الكواليس، خربشتك تتنظّف بنفس الطريقة اللي تنظّفت بها كل أرقام التمرين:'));
        s.list([
          L('Trimmed to the ink', 'تتقصّ على الحبر'),
          L('Shrunk to a small box', 'تتصغّر لمربّع صغير'),
          L('Nudged back to the center', 'ترجع للنص'),
        ]);
        s.p(L('That’s the exact same tidy-up used on the <b>70,000 handwritten numbers</b> this machine practiced on.',
          'هذي نفس التنظيفة المستخدمة على الـ<b>70,000 رقم</b> المكتوبة بخط اليد اللي تمرّنت عليها الآلة.'));
        s.note(L('Tip: draw <b>big and centered</b>, like the examples.',
          'نصيحة: ارسم <b>كبير وفي النص</b>، زي الأمثلة.'));
      },
      (s) => {
        s.kicker(L('How sure?', 'قد وش متأكّدة؟'));
        s.title(L('Why show all ten, not just the winner?', 'ليش نعرض العشرة كلهم، مو الفائز بس؟'));
        s.lede(L('The machine doesn’t just blurt one number. It gives every digit a <b>score</b>, shown as bars.',
          'الآلة ما ترمي رقم واحد وخلاص. تعطي كل رقم <b>درجة</b>، وتعرضها كأشرطة.'));
        s.p(L('Same winner either way — but now you can read how <em>sure</em> it is. “7 at 99%” says a lot more than just “7.”',
          'نفس الفائز، بس الحين تقدر تقرا قد وش هي <em>متأكّدة</em>. «7 بنسبة 99%» تقول أكثر بكثير من «7» لحالها.'));
        s.quiz({
          question: L('Why show a bar for all ten numbers, instead of just the winner?', 'ليش نعرض شريط لكل الأرقام العشرة، بدل الفائز بس؟'),
          options: [
            { t: L('So you can see how sure it is — and when it’s torn', 'عشان تشوف قد وش هي متأكّدة، ومتى تكون محتارة'), ok: true, why: L('Right — one tall bar means confident; two similar bars mean it’s torn. That’s honesty you’d miss with just the answer.', 'صح، شريط واحد طويل معناه واثقة، وشريطين متقاربين معناه محتارة. هذي صراحة كنت بتفوّتها لو شفت الإجابة بس.') },
            { t: L('To make it run faster', 'عشان تشتغل أسرع'), why: L('Showing the bars doesn’t change the speed — it changes what you can see.', 'عرض الأشرطة ما يغيّر السرعة، يغيّر اللي تقدر تشوفه.') },
            { t: L('To turn the answer back into a picture', 'عشان ترجّع الإجابة صورة'), why: L('The bars are just how-sure scores, not a picture.', 'الأشرطة مجرّد درجات تأكّد، مو صورة.') },
          ],
        });
        s.note(L('Two close bars are the machine telling you “I’m not sure” — far more useful than a confident wrong guess.',
          'شريطين متقاربين معناهم الآلة تقول لك «مو متأكّدة»، أنفع بكثير من تخمين غلط بثقة.'));
      },
    ],
  };

  // ===========================================================
  //  LESSON 6 — Recap + real code
  // ===========================================================
  const lesson6 = {
    id: 'recap', icon: '🏁',
    title: L('6 · You built it', '6 · إنت بنيته'),
    subtitle: L('The whole journey, in plain words.', 'الرحلة كلها، بكلام بسيط.'),
    tag: L('the whole journey', 'الرحلة كاملة'),
    done: '',
    steps: [
      (s) => {
        s.kicker(L('The whole journey', 'الرحلة كاملة'));
        s.title(L('Everything, in three moves', 'كل شي، في ثلاث حركات'));
        s.lede(L('Look back at what you just pulled off. The whole thing boils down to three simple moves:',
          'ارجع بصرك للي سويته. القصة كلها تتلخّص في ثلاث حركات بسيطة:'));
        s.widget(h('div',{class:'recap-grid'},
          h('div',{class:'recap-step'}, h('div',{class:'n'},'1'), h('div',{}, h('h4',{}, t(L('Turn it into numbers','حوّله لأرقام'))), h('p',{html: t(L('A picture becomes a long row of brightness numbers.','الصورة تصير صف طويل من أرقام السطوع.'))}))),
          h('div',{class:'recap-step'}, h('div',{class:'n'},'2'), h('div',{}, h('h4',{}, t(L('Practice until it’s right','تمرّن لين يصير صح'))), h('p',{html: t(L('A team of tiny deciders nudges its dials, less-wrong each round.','فريق من المقرّرين الصغار يعدّل مقابضه، غلط أقل كل جولة.'))}))),
          h('div',{class:'recap-step'}, h('div',{class:'n'},'3'), h('div',{}, h('h4',{}, t(L('Read something new','اقرا شي جديد'))), h('p',{html: t(L('Hand it a fresh number, it reads it — with how-sure scores.','عطها رقم جديد، تقراه، مع درجات قد وش متأكّدة.'))}))),
        ));
        s.note(L('That’s the same loop behind almost every AI — from reading numbers to recognizing faces. You truly get it now.',
          'هذي نفس الحلقة وراء أغلب الذكاء الاصطناعي، من قراءة الأرقام لتمييز الوجوه. وإنت فاهمها صح الحين.'));
      },
      (s) => {
        s.kicker(L('The big picture', 'الصورة الكبرى'));
        s.title(L('You just learned how AI learns', 'تو ما تعلّمت كيف الذكاء الاصطناعي يتعلّم'));
        s.lede(L('One last question to lock it all in.', 'سؤال أخير عشان يثبّت كل شي.'));
        s.quiz({
          question: L('You watched it go: clueless guess → lots of practice → reads your handwriting. Why does that one loop matter so much?', 'شفتها تمشي: تخمين تايه ← تمرين كثير ← تقرا خط يدك. ليش الحلقة الوحدة هذي مهمة لهالدرجة؟'),
          unlock: { term: L('deep learning', 'التعلّم العميق'), def: L('stacking lots of decider-rows <b>deep</b> and practicing them — the same loop you just ran, behind most modern AI.', 'تكديس صفوف كثيرة من المقرّرين <b>بعمق</b> وتمرينها، نفس الحلقة اللي شغّلتها، وراء أغلب الذكاء الاصطناعي الحديث.') },
          options: [
            { t: L('It’s the same loop behind almost all AI — just point it at new examples', 'هي نفس الحلقة وراء أغلب الذكاء الاصطناعي، بس وجّهها لأمثلة جديدة'), ok: true, why: L('Exactly. Swap the examples — faces, voices, spam — and the same “guess, check, fix” loop learns it. Master this, and the rest is variations.', 'بالضبط. بدّل الأمثلة، وجوه أو أصوات أو إزعاج، ونفس حلقة «خمّن، تأكّد، عدّل» تتعلّمها. اتقن هذي، والباقي تنويعات.') },
            { t: L('Because it only ever works on numbers', 'لأنها تشتغل على الأرقام بس'), why: L('Everything becomes numbers first — pictures, words, sound. The loop isn’t limited to digits.', 'كل شي يصير أرقام أول، صور وكلمات وصوت. الحلقة مو محصورة بالأرقام.') },
            { t: L('Because it needs a huge computer', 'لأنها تحتاج كمبيوتر ضخم'), why: L('This one practiced in under two minutes on an ordinary laptop. No supercomputer needed.', 'هذي تمرّنت في أقل من دقيقتين على لابتوب عادي. ما تحتاج كمبيوتر خارق.') },
            { t: L('Because it can only read handwriting', 'لأنها تقرا خط اليد بس'), why: L('Handwriting was just the example. The same loop powers far bigger things.', 'خط اليد كان مجرّد مثال. نفس الحلقة تشغّل أشياء أكبر بكثير.') },
          ],
        });
        s.note(L('🎓 From a grid of dots to reading your own handwriting — you get the whole arc now. Finish to claim your badge.',
          '🎓 من شبكة نقاط لقراءة خط يدك، إنت فاهم الرحلة كلها الحين. خلّص عشان تاخذ وسامك.'));
      },
    ],
  };

  [lesson0, lesson1, lesson2, lesson3, lesson4, lesson5, lesson6].forEach(l => l.course = 'ml-basics');
  App.registerCourses([{ id: 'ml-basics', n: 1, title: L('Teach a machine to see', 'علّم آلة تشوف'), sub: L('From a fuzzy picture to reading a number you draw.', 'من صورة ضبابية لقراءة رقم ترسمه إنت.') }]);
  App.registerLessons([lesson0, lesson1, lesson2, lesson3, lesson4, lesson5, lesson6]);
})();
