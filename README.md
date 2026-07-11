# The Hello World of ML — Interactive

A **Brilliant.org-style, learn-by-doing course** that teaches the ideas in
[`the_hello_world_of_ml`](https://github.com/M-Dahab/the_hello_world_of_ml):
how a neural network learns to read a handwritten digit.

No video lectures. You build the intuition by *playing* with every piece —
pixels, a neuron, the whole network, training, and finally **drawing a digit
that the real trained model reads back to you, live in the browser.**

![home](shots/01-home.png)

## What makes it real

This isn't a mock-up. The classifier is genuine:

- **`scripts/train.js`** is a dependency-free Node port of the repo's
  `src/train.py`: the exact same **784 → 256 → 128 → 10** MLP, ReLU activations,
  cross-entropy loss, and **Adam (lr 1e-3, batch 64)**. It trains on the real
  MNIST data and reaches **~98% test accuracy** — matching the original repo.
- The trained weights are **int8-quantized** (98.0% preserved) and shipped as
  `public/assets/model.js` (~300 KB).
- **`public/js/nn.js`** runs the **identical forward pass** in the browser, so
  the network you watch fire and the digit you draw are classified by the same
  numbers `train.py` would produce.

## The course (7 hands-on lessons)

It opens with a no-math **orientation** lesson so nobody gets dropped into the
deep end, and the steepest concepts (the neuron, the network) start with a plain
analogy before any formula.

| # | Lesson | Maps to | You do |
|---|--------|---------|--------|
| 0 | The big idea | orientation | Grasp the goal & how machines learn — analogy, not math |
| 1 | Pixels are just numbers | `convert.py` | Inspect a 28×28 digit pixel-by-pixel; flatten & normalize |
| 2 | The neuron | weighted sum + ReLU | Drag weights/bias on a live neuron; play with ReLU |
| 3 | Stack them into a brain | the MLP | Watch a **real forward pass** light up 784→256→128→10 |
| 4 | The aha moment | `train.py` | Press *Train* and watch loss fall / accuracy climb on real numbers |
| 5 | Draw a digit | `predict.py` | **Draw 0–9 and the real model reads it** with softmax confidence |
| 6 | You built it | the whole arc | Recap the pipeline with the actual repo code |

No points. Instead, every concept you grasp hands you a collectible **AI word** —
they stack into a growing "🎖️ AI words you now know" shelf (jargon as a reward,
never in the question). Plus a **progress path**, instant feedback, sound, and
confetti. Progress is saved in `localStorage`.

![draw a digit](shots/dyn-draw-3.png)

## Design system

The UI is built on **[GitHub Primer](https://primer.style/)** — vendored locally
(`public/vendor/primer/`) so it stays self-contained and offline-capable. Every
value sources from a Primer token: colors from the dark theme (`--fgColor-*`,
`--bgColor-*`, `--borderColor-*`), spacing from `--base-size-*`, radii from
`--borderRadius-*`, type from `--fontStack-*` (Mona Sans), and shadows from
`--shadow-*`. Buttons use Primer's `btn`/`btn-primary` components. This gives a
robust, accessible, mobile-friendly base — and a clean foundation to extend.

## Languages — English + العربية

Fully bilingual with a one-tap toggle in the header. Switching is instant (no
reload): it flips `dir` to `rtl`, swaps to **IBM Plex Sans Arabic**, mirrors the
whole layout (path, cards, progress, probability bars), and re-renders the
current screen in place — your progress, collected words, and even the lesson step are kept.
The choice persists in `localStorage` and is applied before first paint to avoid
any flash. Content lives as `{ en, ar }` pairs resolved by a tiny `t()` helper;
code, formulas, and the network diagram stay LTR by design.

## Run it

The app itself needs **only Node** — zero runtime dependencies.

```bash
npm start                 # serves on http://0.0.0.0:8420
# then open the printed Network URL from any device on your LAN
PORT=9000 npm start       # custom port
```

## Protected copy editor

The server includes a private editor for every English/Arabic lesson block. It supports draft saves, an authenticated preview, one-click publishing, and automatic backups of previous published versions.

Every entry shows its course, lesson, step, and page title. Use **Open page** to jump straight to that exact draft-preview screen; page filters make it easy to focus on one course.

```bash
npm start
# Copy the private editor URL printed in the terminal.
```

Keep that URL private. Its random token is created once in `data/content-editor/token`; for production, set `CONTENT_EDITOR_TOKEN` to a long secret and persist `data/content-editor/` (or point `CONTENT_DIR` at persistent storage).

Published copy is stored outside the public directory. Visitors can read the published copy through the app, but only a browser that opened the private URL can save drafts, preview them, or publish.

On Cloudflare, `wrangler.jsonc` deploys the same API as a Worker and stores content in a SQLite-backed Durable Object. The production access token is never committed: only its SHA-256 hash is stored in Worker configuration.

After a Git deployment, the private URL is `https://<domain>/copy/access/<token>`. To rotate it, generate a new long random token, replace `CONTENT_EDITOR_TOKEN_HASH` in `wrangler.jsonc` with its SHA-256 hash, and deploy; share only the original token with the copywriter.

```bash
npm run content:check
npm run content:pages
```

### Rebuild the model from scratch (optional)

```bash
npm run data              # download MNIST into ./data  (~12 MB)
npm run train             # train the MLP, writes public/assets/model.js (~4 min, CPU)
```

### Headless browser test (optional)

```bash
npm i                     # installs playwright + jsdom (dev only)
npx playwright install chromium
npm run test:browser      # walks the whole course, asserts zero console errors
```

## Project layout

```
.
├── server.js                 # tiny dependency-free static server (binds 0.0.0.0)
├── public/
│   ├── index.html            # data-color-mode="dark" — GitHub Primer theme
│   ├── vendor/primer/        # vendored Primer: design tokens + components (CSS)
│   ├── css/styles.css        # app layer built entirely on Primer tokens
│   ├── js/
│   │   ├── nn.js             # real forward pass + MNIST-style preprocessing
│   │   ├── engine.js         # state, progress, routing, lesson framework
│   │   ├── lessons.js        # the 6 interactive lessons
│   │   └── effects.js        # confetti, ambient network, sound
│   └── assets/
│       ├── model.js          # int8-quantized trained weights (generated)
│       └── samples.js        # real MNIST sample digits (generated)
├── scripts/
│   ├── fetch-mnist.js        # download MNIST
│   ├── train.js              # train the MLP, export model.js
│   └── walkthrough.js        # headless browser test
└── data/                     # MNIST IDX files (gitignored)
```

Built on top of, and in tribute to, **the_hello_world_of_ml**.
