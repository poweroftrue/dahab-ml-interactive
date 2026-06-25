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
        s.title(L('Teach a computer to read a number', 'علّم الكمبيوتر يقرا رقم'));
        s.lede(L("Every example here is a tiny <b>28×28 photo</b> of a handwritten digit — like the scribbles on an envelope.",
          "كل مثال هنا صورة صغيرة <b>28×28</b> لرقم مكتوب بخط اليد، زي الخربشة اللي على ظرف الرسالة."));
        s.p(L("Your mission: build something that looks at one and knows which digit it is. By the final lesson, it’ll read a digit <b>you</b> draw.",
          "مهمتك: تبني شي يشوف وحدة ويعرف رقمها. وفي آخر درس بتقرا رقم <b>إنت</b> اللي ترسمه."));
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
        const btn = h('button', { class: 'btn', style: { margin: '14px auto 0', display: 'flex' }, onclick: () => { revealed = !revealed; labels.forEach(l => l.style.opacity = revealed ? '1' : '0'); btn.textContent = t(revealed ? L('Hide the answers', 'إخفِ الإجابات') : L('What are these?', 'وش هذي الأرقام؟')); Effects.sound.pop(); } }, t(L('What are these?', 'وش هذي الأرقام؟')));
        s.widget(h('div', {}, row, btn));
        s.note(L("You read those instantly — no effort, no rulebook. That effortless recognition is exactly the <b>superpower we’re going to build</b>, step by step.",
          "قريتها على طول، من غير أي مجهود ولا كتاب قواعد. هذا التعرّف التلقائي بالضبط هو <b>القوة الخارقة اللي بنبنيها</b>، خطوة بخطوة."));
      },
      (s) => {
        s.kicker(L('The big idea', 'الفكرة الكبرى'));
        s.title(L('Computers learn the way you did', 'الكمبيوتر يتعلّم زي ما إنت تعلّمت'));
        s.lede(L("Nobody handed you a rulebook for the shape of a “7”. You just saw thousands of them growing up until your brain simply <b>got it</b>.",
          "محّد عطاك كتاب قواعد لشكل الرقم «7». إنت بس شفت آلاف منها وإنت تكبر لين دماغك <b>فهمها</b> ببساطة."));
        s.p(L("We do the exact same thing to a computer — show it tens of thousands of <b>labeled examples</b> (each digit paired with its answer, like flashcards):",
          "ونسوّي نفس الشي بالضبط مع الكمبيوتر، نوريه عشرات الآلاف من <b>الأمثلة الموسومة</b> (كل رقم ومعاه إجابته، زي بطاقات المذاكرة):"));
        s.list([
          L('Show it an example', 'وريه مثال'),
          L('Let it guess', 'خلّه يخمّن'),
          L('Correct it', 'صحّح له'),
          L('Repeat — thousands of times', 'كرّر، آلاف المرات'),
        ]);
        s.p(L("Learning from <b>examples</b> instead of rules — that’s all “machine learning” really is.",
          "التعلّم من <b>الأمثلة</b> بدل القواعد، هذا كل اللي يعنيه «تعلّم الآلة» فعلًا."));
        s.quiz({
          question: L('So how will our computer learn to recognize digits?', 'طيب كيف كمبيوترنا بيتعلّم يعرف الأرقام؟'),
          xp: 10,
          options: [
            { t: L('By memorizing a strict rulebook for every shape', 'يحفظ كتاب قواعد صارم لكل شكل'), why: L('Handwriting varies endlessly — no rulebook could cover every messy 7. That’s exactly why rules fail here.', 'خط اليد يختلف من غير نهاية، وما فيه كتاب قواعد يغطّي كل «7» متوحّشة. عشان كذا القواعد تفشل هنا بالضبط.') },
            { t: L('By seeing many labeled examples and finding the pattern itself', 'يشوف أمثلة كثيرة موسومة ويكتشف النمط بنفسه'), ok: true, why: L('Exactly. Show it enough labeled digits and it discovers the pattern on its own — no rules required.', 'بالضبط. وريه أرقام موسومة كفاية، بيكتشف النمط لحاله، من غير أي قواعد.') },
            { t: L('By asking a person every single time', 'يسأل أحد في كل مرة'), why: L('Then the computer isn’t really doing anything. The whole point is for it to decide on its own.', 'كذا الكمبيوتر ما يسوّي شي أصلًا. الهدف كله إنه يقرّر بنفسه.') },
            { t: L('It simply can’t be done', 'مو ممكن ببساطة'), why: L('It absolutely can — and you’ll watch it happen for real in lesson 4.', 'لا هذا ممكن طبعًا، وبتشوفه يصير فعلًا في الدرس الرابع.') },
          ],
        });
      },
      (s) => {
        s.kicker(L('The plan', 'الخطة'));
        s.title(L('Our path: five small steps', 'طريقنا: خمس خطوات صغيرة'));
        s.lede(L("We’ll take one idea at a time. Here are the five stops ahead:",
          "بناخذ فكرة واحدة كل مرة. وهذي الخمس محطات اللي قدامك:"));
        const stops = [
          ['🔢', L('Turn a picture into numbers', 'حوّل الصورة لأرقام'), L('so a computer can work with it', 'عشان الكمبيوتر يقدر يشتغل عليها')],
          ['⚡', L('Meet the neuron', 'تعرّف على الخلية العصبية'), L('the tiny decision-maker', 'صاحبة القرار الصغيرة')],
          ['🕸️', L('Wire them into a network', 'اربطها في شبكة'), L('the “brain” that spots patterns', 'الـ«دماغ» اللي يلتقط الأنماط')],
          ['📉', L('Train it on examples', 'درّبها على الأمثلة'), L('until the guesses turn right', 'لين ما التخمينات تصير صح')],
          ['✏️', L('Read your handwriting', 'اقرا خط يدك'), L('draw a digit, watch it work', 'ارسم رقم وشوفها تشتغل')],
        ];
        const grid = h('div', { class: 'recap-grid' });
        stops.forEach((st, i) => grid.appendChild(h('div', { class: 'recap-step' }, h('div', { class: 'n' }, String(i + 1)), h('div', {}, h('h4', {}, t(st[1])), h('p', {}, t(st[2]))))));
        s.widget(grid);
        s.note(L("Each step builds on the one before. If a piece ever feels fast, that’s normal — it clicks once you <b>play</b> with it.",
          "كل خطوة تبني على اللي قبلها. ولو أي جزء حسّيته سريع، هذا طبيعي، يتّضح أول ما <b>تلعب</b> فيه بنفسك."));
      },
    ],
  };

  // ===========================================================
  //  LESSON 1 — Pixels to Numbers
  // ===========================================================
  const lesson1 = {
    id: 'pixels', icon: '🔢',
    title: L('1 · Pixels are just numbers', '1 · البكسلات مجرّد أرقام'),
    subtitle: L('Turn a handwritten image into something a model can read.', 'حوّل صورة مكتوبة بخط اليد لشي النموذج يقدر يقراه.'),
    tag: 'src/convert.py',
    done: L('You turned a picture into a row of numbers — exactly what convert.py does.', 'حوّلت صورة لصف من الأرقام، وهذا بالضبط اللي يسوّيه convert.py.'),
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
          L('Every pixel = one brightness value', 'كل بكسل = قيمة سطوع وحدة'),
          L('<code>0</code> = black … <code>255</code> = white', '<code>0</code> = أسود … <code>255</code> = أبيض'),
        ]);
        const vec = sampleVec(3);
        s.widget(loupe(vec, { raw: true, caption: L('Move across the digit — every pixel is just one brightness number.', 'حرّك فوق الرقم — كل بكسل مجرّد رقم سطوع واحد.') }));
        s.note(L("That’s the whole trick of step 1: a picture <b>is</b> a grid of numbers. Next we’ll lay all 784 of them out so the network can read them.",
          "هذي حيلة الخطوة الأولى كلها: الصورة <b>هي</b> شبكة أرقام. وبعدها بنصُفّ الـ784 كلها عشان الشبكة تقدر تقراها."));
      },
      (s) => {
        s.kicker(L('The data', 'البيانات'));
        s.title(L('A picture a machine can read', 'صورة الآلة تقدر تقراها'));
        s.lede(L('Computers don’t see a “3.” They see a grid of <b>28×28 = 784</b> brightness numbers.',
          'الكمبيوتر ما يشوف الرقم «3». هو يشوف شبكة من <b>28×28 = 784</b> قيمة سطوع.'));
        s.p(L('Each runs from 0 (black) to 255 (white). Hover the image to inspect a pixel.',
          'كل وحدة من 0 (أسود) لـ 255 (أبيض). مرّر المؤشر على الصورة عشان تفحص أي بكسل.'));
        const vec = sampleVec(3);
        let numbers = false;
        const readout = h('div', { class: 'pixel-read' },
          h('div', { class: 'row' }, h('span', {}, t(L('pixel index', 'رقم البكسل'))), h('b', { id: 'r-idx' }, '—')),
          h('div', { class: 'row' }, h('span', {}, t(L('raw value (0–255)', 'القيمة الخام (0–255)'))), h('b', { id: 'r-raw' }, '—')),
          h('div', { class: 'row' }, h('span', {}, t(L('normalized (÷255)', 'بعد التطبيع (÷255)'))), h('b', { id: 'r-norm' }, '—')),
          h('div', { style: { marginTop: '8px', color: 'var(--txt-faint)', fontSize: '12px' } }, t(L('convert.py divides every pixel by 255 so values land in [0, 1].', 'يقسم convert.py كل بكسل على 255 عشان القيم تقع في [0، 1].'))),
        );
        const onHover = (idx, v, px) => {
          host._grid && host._grid._cells.forEach(c => c.classList.remove('hot'));
          px.classList.add('hot');
          readout.querySelector('#r-idx').textContent = idx;
          readout.querySelector('#r-raw').textContent = Math.round(v * 255);
          readout.querySelector('#r-norm').textContent = v.toFixed(3);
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
        s.setHint(L('Tip: switch to “Numbers” to see the raw values', 'نصيحة: بدّل لـ«أرقام» عشان تشوف القيم الخام'));
      },
      (s) => {
        s.kicker(L('Flatten', 'التسطيح'));
        s.title(L('From a grid to a single row', 'من شبكة لصف واحد'));
        s.lede(L('A neural network takes a flat list of numbers, not a 2D grid.',
          'الشبكة العصبية تاخذ قائمة مسطّحة من الأرقام، مو شبكة ثنائية الأبعاد.'));
        s.p(L('So we lay the 28 rows end-to-end into one long <b>vector</b> — just a single row of <b>784 numbers</b>.',
          'فنصُفّ الـ28 صف ورا بعض في <b>متجه</b> طويل واحد، مجرّد صف من <b>784 رقم</b>.'));
        const vec = sampleVec(7);
        const strip = h('div', { class: 'flatten-strip' });
        for (let i = 0; i < 784; i++) { const g = Math.round(vec[i] * 255); strip.appendChild(h('div', { class: 'fp', style: { background: `rgb(${g},${g},${g})` } })); }
        s.widget(h('div', { class: 'pixel-wrap' }, pixelGrid(vec), h('div', { style: { fontSize: '40px', color: 'var(--txt-faint)' } }, lang() === 'ar' ? '←' : '→')));
        s.add(h('div', { class: 'code-cap' }, t(L('# the same 28×28 image, flattened to shape (784,)', '# نفس الصورة 28×28 بعد تسطيحها للشكل (784,)'))));
        s.widget(strip);
        s.quiz({
          question: L('How many numbers describe one 28×28 image after flattening?', 'كم رقم يوصف صورة 28×28 وحدة بعد التسطيح؟'),
          xp: 10,
          options: [
            { t: L('28', '28'), why: L('That’s just one side of the grid.', 'هذا طول ضلع واحد من الشبكة بس.') },
            { t: L('784', '784'), ok: true, why: L('28 × 28 = 784 — and that’s exactly the size of the network’s input layer.', '28 × 28 = 784، وهذا بالضبط حجم طبقة الإدخال في الشبكة.') },
            { t: L('256', '256'), why: L('That’s the first hidden layer’s size, not the input.', 'هذا حجم الطبقة المخفية الأولى، مو الإدخال.') },
            { t: L('60,000', '60,000'), why: L('That’s how many images are in the training set, not one image.', 'هذا عدد الصور في مجموعة التدريب، مو صورة واحدة.') },
          ],
        });
      },
      (s) => {
        s.kicker(L('Normalize', 'التطبيع'));
        s.title(L('Squeeze every value into [0, 1]', 'اضغط كل قيمة في المجال [0، 1]'));
        s.lede(L('Big input numbers make the learning <b>lurch around</b> instead of settling.',
          'الأرقام الكبيرة في المدخلات تخلّي التعلّم <b>يتأرجح</b> بدل ما يستقر.'));
        s.p(L('So <code>convert.py</code> divides each pixel by 255:',
          'فيقسم <code>convert.py</code> كل بكسل على 255:'));
        s.list([
          L('Pure black → <b>0.0</b>', 'الأسود الخالص ← <b>0.0</b>'),
          L('Pure white → <b>1.0</b>', 'الأبيض الخالص ← <b>1.0</b>'),
          L('Everything else lands in between', 'وأي شي ثاني يقع بينهم'),
        ]);
        s.p(L('Like turning every test score into a percentage: the scale changes, the meaning doesn’t.',
          'زي ما تحوّل كل درجة امتحان لنسبة مئوية: المقياس يتغيّر، والمعنى لا.'));
        s.add(h('div', { class: 'code', dir: 'ltr', html:
          '<span class="c-com"># convert.py — the bridge from picture to numbers</span>\n' +
          'pixels = np.array(img, dtype=np.float32)   <span class="c-com"># 0–255</span>\n' +
          'flattened = pixels.flatten() <span class="c-key">/</span> <span class="c-num">255.0</span>     <span class="c-com"># → 784 values in [0,1]</span>' }));
        s.quiz({
          question: L('A bright white pixel has value 255. After normalizing, what does it become?', 'بكسل أبيض ساطع قيمته 255. بعد التطبيع يصير كم؟'),
          xp: 10,
          options: [
            { t: L('255', '255'), why: L('That’s the value before normalizing.', 'هذي قيمته قبل التطبيع.') },
            { t: L('1.0', '1.0'), ok: true, why: L('255 ÷ 255 = 1.0. Black (0) stays 0.0, and everything else lands in between.', '255 ÷ 255 = 1.0. الأسود (0) يضل 0.0، وأي شي بينهم يقع في النص.') },
            { t: L('0.0', '0.0'), why: L('That would be pure black (0 ÷ 255).', 'هذا يصير الأسود الخالص (0 ÷ 255).') },
            { t: L('25.5', '25.5'), why: L('Dividing by 255 makes it smaller, not 25.5.', 'القسمة على 255 تصغّرها، مو 25.5.') },
          ],
        });
        s.note(L('You’ve completed the real job of <b>convert.py</b>: image → flatten → normalize → a clean row of 784 numbers, ready for the network.',
          'كذا خلّصت شغل <b>convert.py</b> الحقيقي: صورة ← تسطيح ← تطبيع ← صف نظيف من 784 رقم، جاهز للشبكة.'));
      },
    ],
  };

  // ===========================================================
  //  LESSON 2 — The Neuron
  // ===========================================================
  const lesson2 = {
    id: 'neuron', icon: '⚡',
    title: L('2 · The neuron', '2 · الخلية العصبية'),
    subtitle: L('The tiny unit that does all the thinking.', 'الوحدة الصغيرة اللي تسوّي كل التفكير.'),
    tag: L('weighted sum + ReLU', 'مجموع موزون + ReLU'),
    done: L('You’ve mastered the single neuron — the Lego brick of every network.', 'صرت فاهم الخلية العصبية الوحدة، وهي لبنة الليجو في أي شبكة.'),
    steps: [
      (s) => {
        s.kicker(L('Intuition first', 'الحدس الأول'));
        s.title(L('What a neuron really is', 'الخلية العصبية وش هي فعلًا'));
        s.lede(L("Forget the math for a moment. A neuron is just a <b>tiny decision-maker that weighs evidence</b>.",
          "انسَ الرياضيات شوي. الخلية العصبية مجرّد <b>صاحبة قرار صغيرة توزن الأدلّة</b>."));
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
        s.note(L("That’s a neuron — no math degree required. The next step is the <em>exact</em> same thing, now with numbers instead of weather: each factor was an <b>input</b>, its importance a <b>weight</b>, summed into a score that a threshold turned into a call.",
          "هذي خلية عصبية، من غير شهادة في الرياضيات. الخطوة الجاية هي <em>نفس الشي بالضبط</em>، بس بالأرقام بدل الطقس: كل عامل كان <b>مدخل</b>، وأهميته <b>وزن</b>، تجمّعوا في نتيجة، وعتبة معينة حوّلتها لقرار."));
      },
      (s) => {
        s.kicker(L('Now with numbers', 'الحين بالأرقام'));
        s.title(L('One neuron, live', 'خلية عصبية وحدة، مباشر'));
        s.lede(L('A neuron does the same thing in <b>three little moves</b>:',
          'الخلية تسوّي نفس الشي في <b>ثلاث حركات صغيرة</b>:'));
        s.list([
          L('Multiply each input by a <b>weight</b> (how much it matters)', 'تضرب كل مدخل في <b>وزن</b> (كم هو مهم)'),
          L('Add a <b>bias</b> — a built-in lean toward yes or no, before any evidence (like a friend who already wants to say yes)', 'تضيف <b>انحياز</b>، وهو ميلها المسبق لـ«نعم» أو «لا» قبل أي دليل (زي صاحبك اللي أصلًا مايل يوافق)'),
          L('Pass the total through an <b>activation</b> — the rule for what finally leaves the neuron', 'تمرّر المجموع على <b>دالة تنشيط</b>، وهي القاعدة اللي تحدّد اللي يطلع من الخلية في الآخر'),
        ]);
        s.p(L('Drag the sliders and watch the output react.',
          'حرّك المنزلقات وشوف الناتج كيف يتغيّر.'));
        const inputs = [0.7, 0.3, 0.9], weights = [0.6, -0.8, 0.5]; let bias = -0.1;
        const out = h('div', { class: 'neuron-out' });
        function recompute() {
          let z = bias; for (let i = 0; i < 3; i++) z += inputs[i] * weights[i];
          const a = Math.max(0, z);
          const terms = inputs.map((x, i) => `${x.toFixed(2)}·${weights[i].toFixed(2)}`).join(' + ');
          out.innerHTML = '';
          out.appendChild(h('div', { class: 'eq', dir: 'ltr' }, `z = ${terms} + (${bias.toFixed(2)}) = ${z.toFixed(2)}`));
          out.appendChild(h('div', { class: 'eq', dir: 'ltr', style:{marginTop:'4px'} }, `a = ReLU(z) = max(0, ${z.toFixed(2)})`));
          out.appendChild(h('div', { class: 'res ' + (a > 0 ? 'fire' : 'dead') }, a.toFixed(2)));
          out.appendChild(h('div', { style:{fontSize:'12px',color:'var(--txt-faint)',marginTop:'2px'} }, a > 0 ? t(L('the neuron fires ⚡', 'الخلية تطلق ⚡')) : t(L('silent (ReLU zeroed it out)', 'ساكتة (ReLU صفّرتها)'))));
        }
        function slider(label, val, min, max, set, color) {
          const v = h('span', { class: 'val' }, (+val).toFixed(2));
          const r = h('input', { type: 'range', min, max, step: '0.01', value: val });
          r.style.accentColor = color;
          r.addEventListener('input', () => { set(+r.value); v.textContent = (+r.value).toFixed(2); recompute(); });
          return h('div', { class: 'slider-row' }, h('label', {}, label), r, v);
        }
        const lab = h('div', { class: 'neuron-lab' });
        const box1 = h('div', { class: 'neuron-viz' }, h('div',{style:{fontSize:'12px',color:'var(--cyan)',fontWeight:'600',marginBottom:'6px'}}, t(L('INPUTS × WEIGHTS', 'المدخلات × الأوزان'))));
        const inWord = lang() === 'ar' ? 'مدخل' : 'input', wWord = lang() === 'ar' ? 'وزن' : 'weight';
        for (let i = 0; i < 3; i++) {
          box1.appendChild(slider(`${inWord} ${i+1}`, inputs[i], 0, 1, v => inputs[i] = v, 'var(--cyan)'));
          box1.appendChild(slider(`${wWord} ${i+1}`, weights[i], -1, 1, v => weights[i] = v, 'var(--violet)'));
        }
        box1.appendChild(slider(t(L('bias', 'انحياز')), bias, -1, 1, v => bias = v, 'var(--pink)'));
        lab.appendChild(box1); lab.appendChild(out);
        s.widget(lab); recompute();
        s.note(L('This network has <b>235,146</b> of these weights and biases. Training is just finding good numbers for all of them.',
          'هذي الشبكة فيها <b>235,146</b> من هذي الأوزان والانحيازات. والتدريب هو ببساطة إيجاد قيم زينة لكلها.'));
      },
      (s) => {
        s.kicker(L('Activation', 'دالة التنشيط'));
        s.title(L('ReLU: the on/off switch', 'ReLU: مفتاح التشغيل والقفل'));
        s.lede(L('ReLU is brutally simple: <b>keep positives, zero out negatives</b>. Think of it as a one-way gate — helpful signals pass, the rest stop at the door.',
          'دالة ReLU بسيطة مرة: <b>خلّ الموجب، وصفّر السالب</b>. تخيّلها بوابة في اتجاه واحد، الإشارات المفيدة تعدّي والباقي يوقف عند الباب.'));
        s.p(L('That little kink is what lets a network bend and learn <b>shapes</b>, not only straight lines. Drag the input.',
          'هذي الكسرة الصغيرة هي اللي تخلّي الشبكة تنثني وتتعلّم <b>الأشكال</b>، مو بس الخطوط المستقيمة. حرّك المدخل.'));
        const cv = h('canvas', { width: 520, height: 220, dir: 'ltr', style: { width: '100%', maxWidth:'520px', display:'block', margin:'0 auto' } });
        let xval = 1.4;
        function draw() {
          const ctx = cv.getContext('2d'), W = 520, H = 220, ox = 60, oy = 120, sx = 34, sy = 26;
          ctx.clearRect(0,0,W,H);
          ctx.strokeStyle = 'rgba(255,255,255,.06)'; ctx.lineWidth = 1;
          for (let gx=-6; gx<=6; gx++){ctx.beginPath();ctx.moveTo(ox+gx*sx,10);ctx.lineTo(ox+gx*sx,H-10);ctx.stroke();}
          ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.moveTo(20,oy); ctx.lineTo(W-10,oy); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(ox,10); ctx.lineTo(ox,H-10); ctx.stroke();
          ctx.strokeStyle = '#4493f8'; ctx.lineWidth = 3; ctx.beginPath();
          for (let px=-6; px<=6; px+=0.1){ const y=Math.max(0,px); const cx=ox+px*sx, cy=oy-y*sy; if(px===-6)ctx.moveTo(cx,cy); else ctx.lineTo(cx,cy);} ctx.stroke();
          const yv = Math.max(0, xval);
          const cx = ox + xval*sx, cy = oy - yv*sy;
          ctx.strokeStyle='rgba(68,147,248,.5)';ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(cx,oy);ctx.lineTo(cx,cy);ctx.lineTo(ox,cy);ctx.stroke();ctx.setLineDash([]);
          ctx.fillStyle = yv>0 ? '#3fb950' : '#6e7681'; ctx.shadowBlur=14; ctx.shadowColor=ctx.fillStyle;
          ctx.beginPath();ctx.arc(cx,cy,7,0,7);ctx.fill();ctx.shadowBlur=0;
          ctx.fillStyle='#f0f6fc';ctx.font='600 15px "Inter"';ctx.textAlign='left';
          ctx.fillText(`ReLU(${xval.toFixed(1)}) = ${yv.toFixed(1)}`, ox+8, 28);
        }
        const r = h('input', { type:'range', min:-6, max:6, step:0.1, value:xval, style:{width:'100%',maxWidth:'520px',display:'block',margin:'10px auto 0'} });
        r.addEventListener('input', ()=>{xval=+r.value; draw(); Effects.sound.tick();});
        s.widget(h('div',{}, cv, r)); draw();
        s.quiz({
          question: L('What is ReLU(−3)?', 'قيمة ReLU(−3) كم؟'),
          xp: 10,
          options: [
            { t: L('−3', '−3'), why: L('ReLU never lets negatives through.', 'دالة ReLU عمرها ما تمرّر السالب.') },
            { t: L('0', '0'), ok: true, why: L('max(0, −3) = 0. Any negative input becomes a flat zero.', 'max(0, −3) = 0. أي مدخل سالب يصير صفر مسطّح.') },
            { t: L('3', '3'), why: L('ReLU doesn’t flip the sign — it just clips at zero.', 'ReLU ما تقلب الإشارة، هي بس تقص عند الصفر.') },
            { t: L('0.05', '0.05'), why: L('That would be a different activation (like leaky-ReLU). Plain ReLU gives exactly 0.', 'هذي دالة تنشيط ثانية (زي leaky-ReLU). أما ReLU العادية فتطلّع 0 بالضبط.') },
          ],
        });
      },
      (s) => {
        s.kicker(L('Why nonlinearity', 'ليش اللاخطّية'));
        s.title(L('Why bother with ReLU at all?', 'ليش نستعمل ReLU من الأساس؟'));
        s.lede(L('Lay one straight ruler on another, then another. The edge you get is still just one straight line.',
          'حُط مسطرة مستقيمة فوق وحدة، وبعدين ثانية. الحافة اللي بتطلع تضل مجرّد خط مستقيم واحد.'));
        s.p(L('Plain layers work the same way: stack a hundred and they collapse into the work of one. To trace a <b>curve</b>, something has to <b>bend</b> — and that bend is ReLU.',
          'الطبقات الخطّية مثلها بالضبط: كدّس مية منها ينهارون لعمل طبقة واحدة. وعشان ترسم <b>منحنى</b>، لازم شي <b>ينحني</b>، وهذا الانحناء هو ReLU.'));
        s.quiz({
          question: L('Stack 100 plain layers with no ReLU between them. How much can they do?', 'كدّس 100 طبقة خطّية من غير ReLU بينها. تقدر تسوّي قد وش؟'),
          xp: 12,
          options: [
            { t: L('Exactly as much as one single layer', 'بالضبط قد طبقة واحدة'), ok: true, why: L('Right — straight stacked on straight is still straight, so 100 plain layers do the work of just one. ReLU’s bend is what makes depth pay off.', 'صح — مستقيم فوق مستقيم يضل مستقيم، فالـ100 طبقة خطّية تسوّي شغل طبقة واحدة بس. انحناء ReLU هو اللي يخلّي العمق يجيب نتيجة.') },
            { t: L('A hundred times more', 'أضعاف، مية مرة'), why: L('The trap — straight on straight is still one straight line. Without a bend, the depth collapses and you gain nothing.', 'هذا الفخّ، مستقيم فوق مستقيم يضل خط مستقيم واحد. من غير انحناء العمق ينهار وما تكسب شي.') },
            { t: L('Anything — even curves', 'أي شي، حتى المنحنيات'), why: L('That power comes only after you add ReLU’s bend, not from plain layers alone.', 'هذي القوة تجي بس بعد ما تضيف انحناء ReLU، مو من الطبقات الخطّية لحالها.') },
            { t: L('Nothing at all', 'ولا شي نهائيًا'), why: L('They still compute something — just nothing more than a single layer could.', 'هي تضل تحسب شي، بس مو أكثر من اللي طبقة واحدة تقدر عليه.') },
          ],
        });
        s.note(L('That’s why the model is <b>784 → 256 → ReLU → 128 → ReLU → 10</b> — the ReLUs between the layers are what let it bend into the shape of a digit, instead of staying one fancy straight line.',
          'عشان كذا النموذج هو <b>784 → 256 → ReLU → 128 → ReLU → 10</b>، فدوال ReLU اللي بين الطبقات هي اللي تخلّيه ينحني لشكل الرقم، بدل ما يضل خط مستقيم أنيق واحد.'));
      },
    ],
  };

  // ===========================================================
  //  LESSON 3 — The Network
  // ===========================================================
  const lesson3 = {
    id: 'network', icon: '🕸️',
    title: L('3 · Stack them into a brain', '3 · اجمعها في «دماغ»'),
    subtitle: L('Watch real data flow through all 784 → 256 → 128 → 10.', 'شوف بيانات حقيقية تتدفّق في 784 → 256 → 128 → 10.'),
    tag: L('the MLP', 'شبكة MLP'),
    done: L('You’ve seen the whole network fire end-to-end on a real digit.', 'شفت الشبكة كلها تشتغل من الأول للآخر على رقم حقيقي.'),
    steps: [
      (s) => {
        s.kicker(L('Why so many?', 'ليش هذا العدد الكبير؟'));
        s.title(L('One neuron is weak. A team is mighty.', 'خلية واحدة ضعيفة. الفريق جبّار.'));
        s.lede(L("A single neuron spots only the simplest thing — like “is there ink in this corner?”.",
          "الخلية الوحدة تلتقط أبسط شي بس، زي «فيه حبر في هذا الركن؟»."));
        s.p(L("The power comes from <b>stacking</b> them in layers, each building on the last:",
          "القوة تجي من <b>تكديسها</b> في طبقات، كل وحدة تبني على اللي قبلها:"));
        s.list([
          L('<b>Early</b> neurons find tiny features', 'الخلايا <b>الأولى</b> تلقى سمات صغيرة'),
          L('The <b>next</b> layer combines them into bigger ones', 'الطبقة <b>اللي بعدها</b> تجمعها في أكبر منها'),
          L('The <b>last</b> layer assembles it into “that’s a 3”', 'الطبقة <b>الأخيرة</b> تركّبها وتقول «هذا 3»'),
        ]);
        s.p(L("Just like reading, built up in stages: <b>pixels → strokes → letters → meaning</b>.",
          "بالضبط زي القراءة، تتبنى على مراحل: <b>بكسلات ← خطوط ← حروف ← معنى</b>."));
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
          question: L('Who decides which features (edges, loops…) each layer looks for?', 'مين يقرّر السمات (الحواف، الحلقات…) اللي كل طبقة تدوّر عليها؟'),
          xp: 12,
          options: [
            { t: L('The network discovers them itself, during training', 'الشبكة تكتشفها بنفسها، أثناء التدريب'), ok: true, why: L('Right — nobody hand-designs the features. The network invents whatever helps it get the answer right.', 'صح، محّد يصمّم السمات بيده. الشبكة تبتكر اللي يساعدها توصل للإجابة الصح.') },
            { t: L('A human programs each feature by hand', 'إنسان يبرمج كل سمة بيده'), why: L('That was the old way before deep learning — slow and brittle. Modern networks learn the features themselves.', 'هذي كانت الطريقة القديمة قبل التعلّم العميق، بطيئة وهشّة. الشبكات الحديثة تتعلّم السمات بنفسها.') },
            { t: L('They’re fixed and never change', 'ثابتة وما تتغيّر أبدًا'), why: L('They start out random and get reshaped on every single training step.', 'تبدأ عشوائية وتتعاد صياغتها في كل خطوة تدريب.') },
          ],
        });
      },
      (s) => {
        s.kicker(L('The architecture', 'البنية'));
        s.title(L('Signal flowing through the network', 'الإشارة تتدفّق في الشبكة'));
        s.lede(L('Wire neurons into stacked layers and you get a <b>multilayer perceptron</b> (MLP) — a basic neural network.',
          'اربط الخلايا في طبقات متراكمة، يطلع لك <b>مدرك متعدّد الطبقات (MLP)</b>، وهو شبكة عصبية أساسية.'));
        s.p(L('Pick a digit and watch a <b>forward pass</b>: one trip from the input pixels to the final scores, the trained model lighting up as the image flows through.',
          'اختر رقم وشوف <b>تمريرة أمامية</b>: رحلة واحدة من بكسلات الإدخال للدرجات النهائية، والنموذج المُدرَّب يضيء وهي تتدفّق فيه.'));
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
            verdict.innerHTML = lang() === 'ar'
              ? `التوقّع: <span style="color:var(--mint)">${res.pred}</span> &nbsp;·&nbsp; <span style="color:var(--txt-dim);font-weight:600">بثقة ${conf}%</span>`
              : `prediction: <span style="color:var(--mint)">${res.pred}</span> &nbsp;·&nbsp; <span style="color:var(--txt-dim);font-weight:600">${conf}% sure</span>`;
            Effects.sound.correct();
          });
        }
        for (let d = 0; d < 10; d++) chips.appendChild(h('button', { class: 'chip', onclick: (e)=>{ chips.querySelectorAll('.chip').forEach(c=>c.classList.remove('on')); e.currentTarget.classList.add('on'); run(d); } }, String(d)));
        s.widget(h('div',{}, stage, verdict, h('div',{class:'net-controls'}, chips)));
        setTimeout(()=>{ viz._relayout(); }, 60);
        s.setHint(L('Each glowing dot is a neuron firing on the real input', 'كل نقطة مضيئة هي خلية عصبية تطلق على المدخل الحقيقي'));
      },
      (s) => {
        s.kicker(L('Input layer', 'طبقة الإدخال'));
        s.title(L('Why exactly 784 inputs?', 'ليش 784 مدخل بالضبط؟'));
        s.lede(L('The very first layer has one neuron per number we feed it.', 'الطبقة الأولى فيها خلية عصبية واحدة لكل رقم ندخّله لها.'));
        s.quiz({
          question: L('The input layer has 784 neurons. Where does that number come from?', 'طبقة الإدخال فيها 784 خلية عصبية. هذا الرقم جاي منين؟'),
          xp: 12,
          options: [
            { t: L('28 × 28 pixels in the image', '28 × 28 بكسل في الصورة'), ok: true, why: L('Right — one input neuron per pixel of the flattened 28×28 image.', 'صح، خلية إدخال واحدة لكل بكسل من الصورة المسطّحة 28×28.') },
            { t: L('It’s the number of training images', 'هذا عدد صور التدريب'), why: L('There are 60,000 training images — unrelated to the input size.', 'فيه 60,000 صورة تدريب، ما لها علاقة بحجم الإدخال.') },
            { t: L('It was tuned for best accuracy', 'تظبّط لأحسن دقة'), why: L('It’s fixed by the data shape, not tuned — 28×28 = 784.', 'هذا ثابت بحكم شكل البيانات، مو متظبط: 28×28 = 784.') },
            { t: L('One per digit class', 'واحدة لكل فئة رقم'), why: L('There are only 10 digit classes; that’s the output layer.', 'فيه 10 فئات أرقام بس، وهذي طبقة الإخراج.') },
          ],
        });
      },
      (s) => {
        s.kicker(L('Output layer', 'طبقة الإخراج'));
        s.title(L('Ten neurons, ten answers', 'عشر خلايا، عشر إجابات'));
        s.lede(L('The last layer shrinks everything down to 10 numbers.', 'الطبقة الأخيرة تقلّص كل شي لـ 10 أرقام.'));
        s.quiz({
          question: L('The final layer has 10 neurons. What does each one represent?', 'الطبقة الأخيرة فيها 10 خلايا عصبية. كل وحدة تمثّل وش؟'),
          xp: 12,
          options: [
            { t: L('A score for one digit (0–9)', 'درجة لرقم واحد (0–9)'), ok: true, why: L('Exactly — each output is the model’s raw score (a “logit”) for one of the ten digit classes.', 'بالضبط، كل ناتج هو درجة النموذج الخام («لوجيت») لوحدة من فئات الأرقام العشر.') },
            { t: L('A pixel of the output image', 'بكسل من صورة الناتج'), why: L('The model classifies, it doesn’t draw an image back out.', 'النموذج يصنّف، مو يرسم صورة من جديد.') },
            { t: L('A hidden feature', 'سمة مخفية'), why: L('Hidden features live in the 256- and 128-neuron middle layers.', 'السمات المخفية تعيش في الطبقتين الوسطانيتين (256 و128 خلية).') },
            { t: L('One of the 10 epochs', 'واحدة من الحِقب العشر'), why: L('Epochs are training passes — not neurons.', 'الحِقب تمريرات تدريب، مو خلايا عصبية.') },
          ],
        });
        s.note(L('Those 10 raw scores get turned into clean percentages by <b>softmax</b> — which is exactly what the next two lessons are about.',
          'هذي الدرجات الخام العشر تتحوّل لنسب نظيفة بـ<b>softmax</b>، وهذا بالضبط موضوع الدرسين الجايين.'));
      },
    ],
  };

  // ===========================================================
  //  LESSON 4 — Training (the aha)
  // ===========================================================
  const lesson4 = {
    id: 'training', icon: '📉',
    title: L('4 · The aha moment', '4 · لحظة «آها»'),
    subtitle: L('Same code, same image — but watch training change everything.', 'نفس الكود ونفس الصورة، بس شوف كيف التدريب يغيّر كل شي.'),
    tag: 'src/train.py',
    done: L('You watched random noise become a 98%-accurate classifier. That’s training.', 'شفت ضوضاء عشوائية تتحوّل لمصنّف بدقة 98%. هذا هو التدريب.'),
    steps: [
      (s) => {
        s.kicker(L('What is “training”?', '«التدريب» وش يعني؟'));
        s.title(L('Learning = guess, check, adjust', 'التعلّم = خمّن، تأكّد، عدّل'));
        s.lede(L("How did you learn to toss a ball into a bin? Miss a little left, nudge the next throw right.",
          "كيف تعلّمت ترمي كرة في سلّة؟ مالت يسار شوي، فدفعت الرمية اللي بعدها يمين."));
        s.p(L("<b>Training is exactly that loop:</b>",
          "<b>التدريب هو هذي الحلقة بالضبط:</b>"));
        s.list([
          L('The network <b>guesses</b> a digit', 'الشبكة <b>تخمّن</b> رقم'),
          L('We measure how <b>wrong</b> it was', 'نقيس قد وش كانت <b>غلط</b>'),
          L('It nudges its weights to be a little <b>less wrong</b>', 'تعدّل أوزانها عشان تصير <b>غلط أقل</b> شوي'),
        ]);
        s.p(L("Repeat that tens of thousands of times — until it nails it.",
          "كرّر هذا عشرات الآلاف من المرات، لين ما تظبطها."));
        s.quiz({
          question: L('In one line, what does “training” actually do?', 'في جملة واحدة، «التدريب» وش يسوّي فعلًا؟'),
          xp: 10,
          options: [
            { t: L('Repeatedly nudges the weights to shrink the error', 'يعدّل الأوزان كل مرة عشان يقلّل الخطأ'), ok: true, why: L('Exactly — guess, measure the error, nudge the weights, repeat. That loop is the entire engine of learning.', 'بالضبط: خمّن، قِس الخطأ، عدّل الأوزان، كرّر. هذي الحلقة هي محرّك التعلّم كله.') },
            { t: L('Adds more layers to the network', 'يضيف طبقات أكثر للشبكة'), why: L('The architecture stays fixed. Training only changes the <em>values</em> of the existing weights.', 'البنية تضل ثابتة. التدريب يغيّر <em>قيم</em> الأوزان الموجودة بس.') },
            { t: L('Memorizes the test answers', 'يحفظ إجابات الامتحان'), why: L('It learns from the training set and is judged on unseen data — no peeking at the test.', 'يتعلّم من مجموعة التدريب ويتقيّم على بيانات ما شافها، من غير ما يشوف الامتحان.') },
          ],
        });
        s.note(L("Next: meet a network that hasn’t done this yet — and watch how lost it is.", "تاليًا: قابِل شبكة ما سوّت هذا للحين، وشوفها قد وش تايهة."));
      },
      (s) => {
        s.kicker(L('Before training', 'قبل التدريب'));
        s.title(L('An untrained network is useless', 'الشبكة غير المُدرَّبة ما لها فايدة'));
        s.lede(L('Fresh out of the box, every weight is <b>random</b>.',
          'في الأول، كل وزن <b>عشوائي</b>.'));
        s.p(L('Here’s a real, clearly-written digit fed through a randomly-initialized network. Look how <b>confused and wishy-washy</b> it is.',
          'هذا رقم حقيقي ومكتوب واضح، تمرّر على شبكة مُهيّأة عشوائي. شوف قد وش هي <b>مرتبكة ومتردّدة</b>.'));
        const input = sampleVec(7);
        const res = NN.forwardRandom(input, 12345);
        const bars = probBars();
        const cv = h('canvas', { width:28, height:28 });
        const sub = lang() === 'ar'
          ? `تخمّن «${res.pred}» بنسبة ${(res.probs[res.pred]*100).toFixed(0)}% بس — يعني مجرّد رمية عملة`
          : `guessing “${res.pred}” at just ${(res.probs[res.pred]*100).toFixed(0)}% — basically a coin toss`;
        s.widget(h('div', { class:'draw-lab' },
          h('div',{class:'draw-col'}, h('div',{class:'mini-prev'}, (()=>{cv.style.cssText='width:120px;height:120px;image-rendering:pixelated;border-radius:12px;border:1px solid var(--line)';return cv;})(), h('span',{}, t(L('the input: a “7”', 'المدخل: الرقم «7»'))))),
          h('div',{}, h('div',{class:'verdict empty'}, h('div',{class:'big'}, String(res.pred)), h('div',{class:'sub'}, sub)), bars.el)));
        vecToCanvas(cv, input);
        bars.update(res.probs);
        s.note(L('It’s a clear 7, but the model spreads its bets almost evenly. <b>Random weights ≈ random guesses</b> (~10% each).',
          'هذا رقم 7 واضح، بس النموذج يوزّع رهاناته بالتساوي تقريبًا. <b>أوزان عشوائية ≈ تخمينات عشوائية</b> (≈10% لكل واحد).'));
      },
      (s) => {
        s.kicker(L('Training', 'التدريب'));
        s.title(L('Press the button. Watch it learn.', 'دوس الزر. شوفه يتعلّم.'));
        s.lede(L('Training shows the network 60,000 examples, over and over. Each full pass is an <b>epoch</b> — and nudges all 235k weights to be a little less wrong.',
          'التدريب يوري الشبكة 60,000 مثال، مرة ورا مرة. وكل تمريرة كاملة هي <b>حقبة</b>، تدفع الـ235 ألف وزن يصيرون غلط أقل شوي.'));
        s.p(L('The <b>test accuracy</b> you’ll watch climb is scored on digits it has <em>never seen</em> — practice problems vs. the real exam, so memorizing can’t help. These are the <b>real numbers</b> from training this model.',
          '<b>دقة الاختبار</b> اللي بتشوفها تعلى محسوبة على أرقام النموذج <em>عمره ما شافها</em>، زي أسئلة التمرين في مقابل الامتحان الحقيقي، فالحفظ ما ينفع. وهذي <b>الأرقام الحقيقية</b> من تدريب هذا النموذج.'));
        const series = [
          [1,0.238,0.962],[2,0.093,0.972],[3,0.063,0.976],[4,0.046,0.975],[5,0.034,0.975],
          [6,0.027,0.977],[7,0.024,0.980],[8,0.019,0.977],[9,0.018,0.975],[10,0.015,0.981],[11,0.013,0.981],[12,0.011,0.981]
        ];
        const mLoss = h('div', { class:'big loss', dir:'ltr' }, '—'); const mAcc = h('div', { class:'big acc', dir:'ltr' }, '—');
        const chart = h('canvas', { class:'chart', dir:'ltr', width: 560, height: 150 });
        const log = h('div', { class:'epoch-log', dir:'ltr' });
        const grid = h('div', { class:'train-grid' },
          h('div',{class:'metric'}, h('div',{class:'lab'}, t(L('training loss ↓', 'خسارة التدريب ↓'))), mLoss),
          h('div',{class:'metric'}, h('div',{class:'lab'}, t(L('test accuracy ↑', 'دقة الاختبار ↑'))), mAcc));
        const btn = h('button', { class:'btn btn-primary', style:{margin:'4px auto 0',display:'flex'} }, t(L('▶  Train the network', '▶  درّب الشبكة')));
        const input = sampleVec(7);
        const bars = probBars();
        const verdict = h('div', { class:'verdict empty' }, h('div',{class:'big'},'?'), h('div',{class:'sub'}, t(L('the same “7”, after training', 'نفس الرقم «7»، بعد التدريب'))));
        const predBox = h('div', { class:'draw-lab', style:{marginTop:'18px',opacity:.4,transition:'opacity .5s'} },
          h('div',{class:'draw-col'}, (()=>{const cv=h('canvas',{width:28,height:28});cv.style.cssText='width:120px;height:120px;image-rendering:pixelated;border-radius:12px;border:1px solid var(--line)';vecToCanvas(cv,input);return cv;})()),
          h('div',{}, verdict, bars.el));
        bars.update(NN.forwardRandom(input,12345).probs);
        s.widget(h('div',{}, grid, chart, log, btn, predBox));
        s.gate(false); s.setHint(L('Run training to continue', 'شغّل التدريب عشان تكمّل'));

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
          ctx.fillStyle='rgba(210,153,34,.95)';ctx.font='600 11px "JetBrains Mono"';ctx.textAlign='left';ctx.fillText('loss',pad+4,pad+10);
          ctx.fillStyle='rgba(63,185,80,.95)';ctx.fillText('accuracy',pad+4,H-pad-4);
        }
        drawChart(0);
        let running = false;
        btn.onclick = () => {
          if (running) return; running = true; btn.disabled = true; btn.textContent = t(L('training…', 'يتدرّب…'));
          let k = 0;
          const tick = () => {
            const [ep, loss, acc] = series[k];
            mLoss.textContent = loss.toFixed(3); mAcc.textContent = (acc*100).toFixed(1)+'%';
            log.insertBefore(h('div',{dir:'ltr',html:`epoch <b>${ep}/12</b>  ·  loss=${loss.toFixed(3)}  ·  acc=${(acc*100).toFixed(1)}%`}), log.firstChild);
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
          verdict.querySelector('.sub').textContent = lang() === 'ar'
            ? `الحين متأكّد ${(res.probs[res.pred]*100).toFixed(1)}% إنه ${res.pred} — وهو صح`
            : `now ${(res.probs[res.pred]*100).toFixed(1)}% sure it’s a ${res.pred} — and it’s right`;
          bars.update(res.probs);
          btn.textContent = t(L('✓ trained — 98% accurate', '✓ تدرّب — دقة 98%')); btn.classList.add('win');
          Effects.confetti(120); Effects.sound.win();
          s.gate(true); s.setHint('');
          App.addXP(15);
        }
      },
      (s) => {
        s.kicker(L('How it learns', 'كيف يتعلّم'));
        s.title(L('Rolling downhill: gradient descent', 'التدحرج لتحت: الانحدار التدرّجي'));
        s.lede(L('“Less wrong” has a <b>direction</b>. The model measures its error (<b>loss</b>) and steps <b>downhill</b>.',
          'لـ«غلط أقل» <b>اتجاه</b>. النموذج يقيس خطأه (<b>الخسارة</b>) ويخطو <b>لتحت</b>.'));
        s.p(L('The <b>learning rate</b> sets the step size. Drag it and watch the ball search for the bottom.',
          '<b>معدّل التعلّم</b> يحدّد حجم الخطوة. حرّكه وشوف الكرة تدوّر على القاع.'));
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
        s.widget(h('div',{}, cv, h('div',{class:'slider-row',style:{gridTemplateColumns:'auto 1fr 46px',marginTop:'10px'}}, h('label',{}, t(L('learning rate', 'معدّل التعلّم'))), r, lrLabel)));
        startA();
        s.quiz({
          question: L('If the learning rate is cranked way too high, what happens?', 'لو معدّل التعلّم ارتفع أعلى من اللازم بكثير، وش يصير؟'),
          xp: 12,
          options: [
            { t: L('The steps overshoot and it never settles', 'الخطوات تعدّي الهدف وما تستقرّ أبدًا'), ok: true, why: L('Yes — huge steps bounce across the valley (too big is like leaping past the doorway; too small is shuffling there inch by inch). <b>Adam</b>, a popular auto-stepping method, at a learning rate of 0.001 is this model’s sweet spot.', 'إي، الخطوات الضخمة ترتدّ عبر الوادي (الكبيرة مرة زي القفز فوق الباب، والصغيرة مرة زي المشي شبر شبر). و<b>Adam</b>، وهي طريقة شائعة تظبط الخطوة لحالها، بمعدّل تعلّم 0.001 هي النقطة المثالية لهذا النموذج.') },
            { t: L('It learns perfectly, just faster', 'يتعلّم تمام، بس أسرع'), why: L('Up to a point bigger is faster — but past it, the steps overshoot the minimum.', 'لين نقطة معينة الأكبر يصير أسرع، بس بعدها الخطوات تعدّي الحد الأدنى.') },
            { t: L('Nothing — learning rate doesn’t matter', 'ولا شي، معدّل التعلّم مو مهم'), why: L('It’s one of the most important knobs in all of training.', 'هذا من أهم المفاتيح في التدريب كله.') },
            { t: L('The network grows more layers', 'الشبكة تطلّع طبقات أكثر'), why: L('Learning rate only changes step size, never the architecture.', 'معدّل التعلّم يغيّر حجم الخطوة بس، مو البنية أبدًا.') },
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
    title: L('5 · Draw a digit', '5 · ارسم رقم'),
    subtitle: L('The real trained model reads your handwriting, live.', 'النموذج الحقيقي المُدرَّب يقرا خط يدك، مباشر.'),
    tag: 'src/predict.py',
    done: L('You ran the full pipeline on your own handwriting — that’s predict.py, in your browser.', 'شغّلت خط المعالجة كله على خط يدك، هذا هو predict.py، في متصفّحك.'),
    steps: [
      (s) => {
        s.kicker(L('Inference', 'الاستدلال'));
        s.title(L('Now you try — draw a digit', 'الحين جرّب إنت — ارسم رقم'));
        s.lede(L('Running a finished model on brand-new input has a name: <b>inference</b>.',
          'تشغيل النموذج الجاهز على مدخل جديد تمامًا له اسم: <b>الاستدلال</b>.'));
        s.p(L('This is the moment it all comes together — no new ideas, just the model you now understand, reading your own handwriting. It’s the real, trained <b>98%-accurate</b> classifier you just built, running right in your browser.',
          'هذي اللحظة اللي يتجمّع فيها كل شي، ما فيه أفكار جديدة، بس النموذج اللي صرت فاهمه يقرا خط يدك. هذا المصنّف الحقيقي المُدرَّب <b>بدقة 98%</b> اللي بنيته للتوّ، شغّال في متصفّحك.'));
        s.p(L('Draw any digit <b>0–9</b> big in the box, then watch it:',
          'ارسم أي رقم <b>من 0 لـ 9</b> كبير في المربّع، وبعدين شوفه:'));
        s.list([
          L('Shrink to 28×28', 'يتقلّص لـ 28×28'),
          L('Get classified', 'يتصنّف'),
          L('Show live confidence', 'يعرض ثقته الحيّة'),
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
          verdict.querySelector('.sub').textContent = lang() === 'ar'
            ? `بثقة ${(res.probs[res.pred]*100).toFixed(1)}%`
            : `${(res.probs[res.pred]*100).toFixed(1)}% confident`;
          if (!predicted) { predicted = true; s.gate(true); s.setHint(''); App.addXP(15); pad.classList.add('flash'); setTimeout(()=>pad.classList.remove('flash'),400); Effects.sound.correct(); }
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
        s.p(L('Behind the scenes, your stroke is cleaned up the same way every training digit was:',
          'خلف الكواليس، رسمتك تتنظّف بنفس الطريقة اللي تنظّفت بها كل رقم تدريب:'));
        s.list([
          L('Trimmed', 'يتقصّ'),
          L('Resized to a 20px box', 'يتحجّم لمربّع 20 بكسل'),
          L('Re-centered', 'يترجّع للنص'),
        ]);
        s.p(L('That’s the same recipe used on <b>MNIST</b> — the classic dataset of 70,000 handwritten digits this model trained on.',
          'هذي نفس الوصفة المستخدمة في <b>MNIST</b>، مجموعة الـ70,000 رقم المكتوبة بخط اليد الشهيرة اللي تدرّب عليها هذا النموذج.'));
        s.note(L('Tip: draw <b>big and centered</b>, like the examples.',
          'نصيحة: ارسم <b>كبير وفي النص</b>، زي الأمثلة.'));
      },
      (s) => {
        s.kicker(L('Softmax', 'Softmax'));
        s.title(L('Why show all ten percentages?', 'ليش نعرض النسب العشر كلها؟'));
        s.lede(L('The last layer outputs 10 raw scores — called <b>logits</b>, just unscaled numbers.',
          'الطبقة الأخيرة تطلّع 10 درجات خام، اسمها <b>لوجيت</b>، مجرّد أرقام غير مقيسة.'));
        s.p(L('<b>Softmax</b> turns them into percentages that add up to 100% — like turning ten raised hands into a vote share. Same winner, but now you can read how <em>sure</em> it is.',
          'تحوّلها <b>softmax</b> لنسب مجموعها 100%، زي ما تحوّل عشر أيادي مرفوعة لحصص تصويت. نفس الفائز، بس الحين تقدر تقرا مدى <em>ثقته</em>.'));
        s.add(h('div',{class:'code', dir:'ltr', html:
          '<span class="c-com"># predict.py — see how confident, not just the pick</span>\n'+
          'logits = model(x)\n'+
          'probs  = F.<span class="c-fn">softmax</span>(logits, dim=<span class="c-num">1</span>)   <span class="c-com"># 10 scores → 10 percentages</span>\n'+
          'predicted = probs.<span class="c-fn">argmax</span>()        <span class="c-com"># the most likely digit</span>'}));
        s.quiz({
          question: L('Why does predict.py report softmax probabilities instead of just the winning digit?', 'ليش predict.py يطلّع احتمالات softmax بدل الرقم الفائز بس؟'),
          xp: 12,
          options: [
            { t: L('So you can see how confident the model is', 'عشان تشوف مدى ثقة النموذج'), ok: true, why: L('Right — “7 at 99%” tells you far more than just “7”. Confidence reveals when the model is unsure.', 'صح، «7 بنسبة 99%» يقول لك أكثر بكثير من «7» لحالها. الثقة تكشف متى النموذج مو متأكّد.') },
            { t: L('Because softmax is required to pick the max', 'لأن softmax ضرورية لاختيار الأكبر'), why: L('argmax of the raw logits already picks the winner — softmax is for readable confidence.', 'الـ argmax تختار الفائز من اللوجيت الخام أصلًا، أما softmax فلثقة مقروءة.') },
            { t: L('To make training faster', 'عشان التدريب يصير أسرع'), why: L('This is inference (prediction), not training.', 'هذا استدلال (تنبّؤ)، مو تدريب.') },
            { t: L('To turn the image back into pixels', 'عشان ترجّع الصورة لبكسلات'), why: L('Softmax outputs class probabilities, not pixels.', 'الـ softmax تطلّع احتمالات الفئات، مو بكسلات.') },
          ],
        });
      },
    ],
  };

  // ===========================================================
  //  LESSON 6 — Recap + real code
  // ===========================================================
  const lesson6 = {
    id: 'recap', icon: '🏁',
    title: L('6 · You built it', '6 · إنت بنيته'),
    subtitle: L('The whole pipeline, and the real code behind it.', 'خط المعالجة كله، والكود الحقيقي اللي وراه.'),
    tag: L('the whole arc', 'الرحلة كاملة'),
    done: '',
    steps: [
      (s) => {
        s.kicker(L('The pipeline', 'خط المعالجة'));
        s.title(L('Three small scripts, one big idea', 'ثلاث سكربتات صغيرة، فكرة واحدة كبيرة'));
        s.lede(L('Everything you just played with is real code — it boils down to three tiny, readable steps:',
          'كل اللي لعبت فيه للتوّ كود حقيقي، ويتلخّص في ثلاث خطوات صغيرة وسهلة القراءة:'));
        s.widget(h('div',{class:'recap-grid'},
          h('div',{class:'recap-step'}, h('div',{class:'n'},'1'), h('div',{}, h('h4',{dir:'ltr'},'convert.py — '+t(L('data','البيانات'))), h('p',{html: t(L('A 28×28 image → <code>flatten()</code> → <code>÷ 255</code> → 784 numbers in [0,1].', 'صورة 28×28 ← <code>flatten()</code> ← <code>÷ 255</code> ← 784 رقم في [0،1].'))}))),
          h('div',{class:'recap-step'}, h('div',{class:'n'},'2'), h('div',{}, h('h4',{dir:'ltr'},'train.py — '+t(L('learning','التعلّم'))), h('p',{html: t(L('A <code>784→256→128→10</code> network (an <b>MLP</b>), trained with <b>Adam</b> to nudge 235k weights until the error is tiny.', 'شبكة <code>784→256→128→10</code> (اسمها <b>MLP</b>)، تدرّبت بـ<b>Adam</b> عشان تدفع 235 ألف وزن لين ما الخطأ يصير ضئيل.'))}))),
          h('div',{class:'recap-step'}, h('div',{class:'n'},'3'), h('div',{}, h('h4',{dir:'ltr'},'predict.py — '+t(L('inference','الاستدلال'))), h('p',{html: t(L('Load the weights, run one forward pass, <code>softmax</code> → the answer with confidence.', 'حمّل الأوزان، شغّل تمريرة أمامية واحدة، <code>softmax</code> ← الإجابة مع الثقة.'))}))),
        ));
        s.add(h('div',{class:'code-cap'}, t(L('# train.py — the entire model, in five lines', '# train.py — النموذج كله، في خمس أسطر'))));
        s.add(h('div',{class:'code', dir:'ltr', html:
          '<span class="c-key">class</span> <span class="c-fn">DigitMLP</span>(nn.Module):\n'+
          '    <span class="c-key">def</span> <span class="c-fn">__init__</span>(<span class="c-self">self</span>):\n'+
          '        <span class="c-self">self</span>.fc1 = nn.<span class="c-fn">Linear</span>(<span class="c-num">784</span>, <span class="c-num">256</span>)\n'+
          '        <span class="c-self">self</span>.fc2 = nn.<span class="c-fn">Linear</span>(<span class="c-num">256</span>, <span class="c-num">128</span>)\n'+
          '        <span class="c-self">self</span>.fc3 = nn.<span class="c-fn">Linear</span>(<span class="c-num">128</span>, <span class="c-num">10</span>)\n'+
          '    <span class="c-key">def</span> <span class="c-fn">forward</span>(<span class="c-self">self</span>, x):\n'+
          '        x = <span class="c-self">self</span>.<span class="c-fn">relu</span>(<span class="c-self">self</span>.<span class="c-fn">fc1</span>(x))\n'+
          '        x = <span class="c-self">self</span>.<span class="c-fn">relu</span>(<span class="c-self">self</span>.<span class="c-fn">fc2</span>(x))\n'+
          '        <span class="c-key">return</span> <span class="c-self">self</span>.<span class="c-fn">fc3</span>(x)   <span class="c-com"># raw logits</span>'}));
      },
      (s) => {
        s.kicker(L('The big picture', 'الصورة الكبرى'));
        s.title(L('Why this is the “hello world” of ML', 'ليش هذا «hello world» حق تعلّم الآلة'));
        s.lede(L('One last question to seal it in.', 'سؤال أخير عشان يرسّخ كل هذا.'));
        s.quiz({
          question: L('You ran predict (garbage) → train → predict (correct). Why is that loop the “hello world” of machine learning?', 'شغّلت predict (نتيجة عشوائية) ← train ← predict (نتيجة صح). ليش هذي الحلقة «hello world» حق تعلّم الآلة؟'),
          xp: 20,
          options: [
            { t: L('It’s the smallest complete supervised-learning loop', 'هذي أصغر حلقة كاملة للتعلّم المُوجَّه'), ok: true, why: L('Exactly — this is <b>supervised learning</b>: learning from labeled examples (every training digit came with its answer). Data → model → mistake score → improve → predict is the core of nearly all deep learning — like the basic kitchen rhythm (prep, cook, taste, adjust) every fancier recipe builds on. Master this loop and the rest is variation.', 'بالضبط، هذا <b>التعلّم المُوجَّه</b>: التعلّم من أمثلة موسومة (كل رقم تدريب جاء ومعاه إجابته). بيانات ← نموذج ← درجة خطأ ← تحسين ← تنبّؤ هي جوهر معظم التعلّم العميق، زي إيقاع المطبخ الأساسي (تحضير، طبخ، تذوّق، تعديل) اللي تتبنى عليه أي وصفة أعقد. اتقن هذي الحلقة وأي شي ثاني تنويعات.') },
            { t: L('Because MNIST is the only dataset that works', 'لأن MNIST هي مجموعة البيانات الوحيدة اللي تشتغل'), why: L('MNIST is just the classic starter — the same loop trains on anything.', 'MNIST مجرّد بداية كلاسيكية، ونفس الحلقة تتدرّب على أي شي.') },
            { t: L('Because it needs a GPU', 'لأنها محتاجة GPU'), why: L('It trains in under 2 minutes on a CPU — no GPU required.', 'تتدرّب في أقل من دقيقتين على المعالج، من غير ما تحتاج GPU.') },
            { t: L('Because it uses convolutions', 'لأنها تستخدم الالتفافات'), why: L('This model is a plain MLP — no convolutions at all. That’s a later lesson.', 'هذا النموذج مجرّد MLP، من غير أي التفافات. وهذا درس جاي.') },
          ],
        });
        s.note(L('🎓 From raw pixels to reading your handwriting — you now understand the entire arc. Finish to claim your badge.',
          '🎓 من البكسلات الخام لقراءة خط يدك، إنت الحين فاهم الرحلة كلها. خلّص الدرس عشان تاخذ وسامك.'));
      },
    ],
  };

  [lesson0, lesson1, lesson2, lesson3, lesson4, lesson5, lesson6].forEach(l => l.course = 'ml-basics');
  App.registerCourses([{ id: 'ml-basics', n: 1, title: L('Teach a machine to see', 'علّم آلة تشوف'), sub: L('From pixels to a real digit-reader.', 'من البكسلات لقارئ أرقام حقيقي.') }]);
  App.registerLessons([lesson0, lesson1, lesson2, lesson3, lesson4, lesson5, lesson6]);
})();
