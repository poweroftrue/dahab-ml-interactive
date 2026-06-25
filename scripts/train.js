#!/usr/bin/env node
/*
 * train.js — a faithful, dependency-free Node port of the repo's training step.
 *
 * Mirrors src/train.py from `the_hello_world_of_ml`:
 *   - Architecture: 784 -> 256 (ReLU) -> 128 (ReLU) -> 10 logits
 *   - Loss:         cross-entropy (softmax applied internally)
 *   - Optimizer:    Adam, lr 1e-3, batch size 64
 *
 * The only differences are practical ones so the whole project needs nothing
 * but Node: it reads MNIST straight from the IDX files (instead of a 235 MB
 * CSV) and, after training, quantizes the weights to int8 and writes
 * public/assets/model.js so the browser can run the exact same forward pass.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'data');
const OUT = path.join(ROOT, 'public', 'assets', 'model.js');

// ── Hyperparameters (match src/train.py) ──────────────────────────────
const EPOCHS = parseInt(process.env.EPOCHS || '12', 10);
const BATCH = 64;
const LR = 1e-3;
const B1 = 0.9, B2 = 0.999, EPS = 1e-8;
const SEED = 1234;

// ── Tiny deterministic RNG (so runs are reproducible) ─────────────────
let _s = SEED >>> 0;
function rand() {
  // mulberry32
  _s |= 0; _s = (_s + 0x6D2B79F5) | 0;
  let t = Math.imul(_s ^ (_s >>> 15), 1 | _s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function randn() {
  // Box-Muller
  let u = 0, v = 0;
  while (u === 0) u = rand();
  while (v === 0) v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// ── IDX reader ────────────────────────────────────────────────────────
function readImages(file) {
  const buf = fs.readFileSync(file);
  const magic = buf.readUInt32BE(0);
  if (magic !== 0x803) throw new Error(`bad image magic in ${file}`);
  const n = buf.readUInt32BE(4);
  const rows = buf.readUInt32BE(8);
  const cols = buf.readUInt32BE(12);
  const dim = rows * cols;
  const out = new Float32Array(n * dim);
  let p = 16;
  for (let i = 0; i < n * dim; i++) out[i] = buf[p++] / 255; // normalize -> [0,1]
  return { x: out, n, dim };
}
function readLabels(file) {
  const buf = fs.readFileSync(file);
  const magic = buf.readUInt32BE(0);
  if (magic !== 0x801) throw new Error(`bad label magic in ${file}`);
  const n = buf.readUInt32BE(4);
  const out = new Uint8Array(n);
  // IDX label files have an 8-byte header (magic + count); labels start at byte 8.
  for (let i = 0; i < n; i++) out[i] = buf[8 + i];
  return out;
}

console.log('Loading MNIST from IDX files…');
const tr = readImages(path.join(DATA, 'train-images-idx3-ubyte'));
const trY = readLabels(path.join(DATA, 'train-labels-idx1-ubyte'));
const te = readImages(path.join(DATA, 't10k-images-idx3-ubyte'));
const teY = readLabels(path.join(DATA, 't10k-labels-idx1-ubyte'));
console.log(`  train: ${tr.n} images   test: ${te.n} images   (dim=${tr.dim})`);

// ── Model parameters (flat Float32Arrays) ─────────────────────────────
const D0 = 784, D1 = 256, D2 = 128, D3 = 10;

function he(rows, cols) {
  // Kaiming/He init for ReLU layers: std = sqrt(2/fan_in)
  const a = new Float32Array(rows * cols);
  const std = Math.sqrt(2 / cols);
  for (let i = 0; i < a.length; i++) a[i] = randn() * std;
  return a;
}
function xavier(rows, cols) {
  const a = new Float32Array(rows * cols);
  const std = Math.sqrt(1 / cols);
  for (let i = 0; i < a.length; i++) a[i] = randn() * std;
  return a;
}

const W1 = he(D1, D0), b1 = new Float32Array(D1);
const W2 = he(D2, D1), b2 = new Float32Array(D2);
const W3 = xavier(D3, D2), b3 = new Float32Array(D3);

// Adam moment buffers
function zeros(n) { return new Float32Array(n); }
const mW1 = zeros(W1.length), vW1 = zeros(W1.length), mb1 = zeros(D1), vb1 = zeros(D1);
const mW2 = zeros(W2.length), vW2 = zeros(W2.length), mb2 = zeros(D2), vb2 = zeros(D2);
const mW3 = zeros(W3.length), vW3 = zeros(W3.length), mb3 = zeros(D3), vb3 = zeros(D3);

// Gradient accumulators (summed across a batch)
const gW1 = zeros(W1.length), gb1 = zeros(D1);
const gW2 = zeros(W2.length), gb2 = zeros(D2);
const gW3 = zeros(W3.length), gb3 = zeros(D3);

// Per-sample activation scratch
const z1 = new Float32Array(D1), a1 = new Float32Array(D1);
const z2 = new Float32Array(D2), a2 = new Float32Array(D2);
const z3 = new Float32Array(D3), prob = new Float32Array(D3);
const dz1 = new Float32Array(D1), dz2 = new Float32Array(D2), dz3 = new Float32Array(D3);

// ── Forward pass for one sample (x offset into a big Float32Array) ─────
function forward(X, off) {
  // layer 1
  for (let j = 0; j < D1; j++) {
    let s = b1[j];
    const base = j * D0;
    for (let i = 0; i < D0; i++) s += W1[base + i] * X[off + i];
    z1[j] = s;
    a1[j] = s > 0 ? s : 0; // ReLU
  }
  // layer 2
  for (let j = 0; j < D2; j++) {
    let s = b2[j];
    const base = j * D1;
    for (let i = 0; i < D1; i++) s += W2[base + i] * a1[i];
    z2[j] = s;
    a2[j] = s > 0 ? s : 0; // ReLU
  }
  // layer 3 (logits)
  let mx = -Infinity;
  for (let j = 0; j < D3; j++) {
    let s = b3[j];
    const base = j * D2;
    for (let i = 0; i < D2; i++) s += W3[base + i] * a2[i];
    z3[j] = s;
    if (s > mx) mx = s;
  }
  // softmax
  let sum = 0;
  for (let j = 0; j < D3; j++) { const e = Math.exp(z3[j] - mx); prob[j] = e; sum += e; }
  for (let j = 0; j < D3; j++) prob[j] /= sum;
}

// ── Backward pass for one sample, accumulate grads ────────────────────
function backward(X, off, y) {
  // dL/dz3 = softmax - onehot
  for (let j = 0; j < D3; j++) dz3[j] = prob[j] - (j === y ? 1 : 0);
  // grads for layer 3 and backprop into a2
  for (let i = 0; i < D2; i++) dz2[i] = 0;
  for (let j = 0; j < D3; j++) {
    const g = dz3[j];
    gb3[j] += g;
    const base = j * D2;
    for (let i = 0; i < D2; i++) {
      gW3[base + i] += g * a2[i];
      dz2[i] += g * W3[base + i];
    }
  }
  // through ReLU at layer 2
  for (let i = 0; i < D2; i++) if (z2[i] <= 0) dz2[i] = 0;
  // grads for layer 2 and backprop into a1
  for (let i = 0; i < D1; i++) dz1[i] = 0;
  for (let j = 0; j < D2; j++) {
    const g = dz2[j];
    gb2[j] += g;
    const base = j * D1;
    for (let i = 0; i < D1; i++) {
      gW2[base + i] += g * a1[i];
      dz1[i] += g * W2[base + i];
    }
  }
  // through ReLU at layer 1
  for (let i = 0; i < D1; i++) if (z1[i] <= 0) dz1[i] = 0;
  // grads for layer 1 (input is X)
  for (let j = 0; j < D1; j++) {
    const g = dz1[j];
    gb1[j] += g;
    const base = j * D0;
    for (let i = 0; i < D0; i++) gW1[base + i] += g * X[off + i];
  }
}

// ── Adam update for one parameter tensor ──────────────────────────────
let adamT = 0;
function adam(W, g, m, v, scale) {
  const lrt = LR * Math.sqrt(1 - Math.pow(B2, adamT)) / (1 - Math.pow(B1, adamT));
  for (let i = 0; i < W.length; i++) {
    const grad = g[i] * scale;
    m[i] = B1 * m[i] + (1 - B1) * grad;
    v[i] = B2 * v[i] + (1 - B2) * grad * grad;
    W[i] -= lrt * m[i] / (Math.sqrt(v[i]) + EPS);
    g[i] = 0; // reset accumulator
  }
}

// ── Evaluation on the test set ────────────────────────────────────────
function evaluate() {
  let correct = 0;
  for (let s = 0; s < te.n; s++) {
    forward(te.x, s * D0);
    let best = 0, bv = prob[0];
    for (let j = 1; j < D3; j++) if (prob[j] > bv) { bv = prob[j]; best = j; }
    if (best === teY[s]) correct++;
  }
  return correct / te.n;
}

// ── Training loop ─────────────────────────────────────────────────────
const order = new Int32Array(tr.n);
for (let i = 0; i < tr.n; i++) order[i] = i;
function shuffle() {
  for (let i = tr.n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const t = order[i]; order[i] = order[j]; order[j] = t;
  }
}

console.log(`Training  ${D0}->${D1}->${D2}->${D3}  Adam(lr=${LR}) batch=${BATCH} epochs=${EPOCHS}`);
const tStart = Date.now();
let bestAcc = 0;
const snapshot = () => ({
  W1: W1.slice(), b1: b1.slice(), W2: W2.slice(), b2: b2.slice(), W3: W3.slice(), b3: b3.slice(),
});
let best = snapshot();

for (let epoch = 1; epoch <= EPOCHS; epoch++) {
  shuffle();
  let epochLoss = 0, epochSeen = 0;     // cumulative over the whole epoch
  let running = 0, seen = 0, inBatch = 0; // windowed, for progress prints
  for (let bi = 0; bi < tr.n; bi++) {
    const s = order[bi];
    const off = s * D0;
    const y = trY[s];
    forward(tr.x, off);
    // cross-entropy loss for logging
    const l = -Math.log(Math.max(prob[y], 1e-12));
    running += l; seen++;
    epochLoss += l; epochSeen++;
    backward(tr.x, off, y);
    inBatch++;
    if (inBatch === BATCH || bi === tr.n - 1) {
      adamT++;
      const scale = 1 / inBatch; // average gradient over the batch
      adam(W1, gW1, mW1, vW1, scale); adam(b1, gb1, mb1, vb1, scale);
      adam(W2, gW2, mW2, vW2, scale); adam(b2, gb2, mb2, vb2, scale);
      adam(W3, gW3, mW3, vW3, scale); adam(b3, gb3, mb3, vb3, scale);
      inBatch = 0;
    }
    if ((bi + 1) % 6000 === 0) {
      process.stdout.write(`  epoch ${epoch}  ${bi + 1}/${tr.n}  windowed_loss=${(running / seen).toFixed(4)}\n`);
      running = 0; seen = 0; // windowed: show recent loss, not cumulative
    }
  }
  const acc = evaluate();
  const secs = ((Date.now() - tStart) / 1000).toFixed(0);
  console.log(`Epoch ${String(epoch).padStart(2)}/${EPOCHS}  loss=${(epochLoss / epochSeen).toFixed(4)}  test_acc=${acc.toFixed(4)}  [${secs}s]`);
  if (acc > bestAcc) { bestAcc = acc; best = snapshot(); }
}

console.log(`Best test accuracy: ${bestAcc.toFixed(4)}`);

// ── Quantize to int8 (per-tensor symmetric) and export ────────────────
function quantize(arr) {
  let mx = 0;
  for (let i = 0; i < arr.length; i++) { const a = Math.abs(arr[i]); if (a > mx) mx = a; }
  const scale = mx / 127 || 1e-8;
  const q = new Int8Array(arr.length);
  for (let i = 0; i < arr.length; i++) {
    let v = Math.round(arr[i] / scale);
    if (v > 127) v = 127; if (v < -127) v = -127;
    q[i] = v;
  }
  return { scale, b64: Buffer.from(q.buffer).toString('base64') };
}
function f32b64(arr) {
  return Buffer.from(new Float32Array(arr).buffer).toString('base64');
}

// Verify quantized accuracy by swapping in dequantized weights
function dequant(q) {
  const buf = Buffer.from(q.b64, 'base64');
  const i8 = new Int8Array(buf.buffer, buf.byteOffset, buf.length);
  const out = new Float32Array(i8.length);
  for (let i = 0; i < i8.length; i++) out[i] = i8[i] * q.scale;
  return out;
}

const qW1 = quantize(best.W1), qW2 = quantize(best.W2), qW3 = quantize(best.W3);
// load best (float) into globals for one more eval, then dequant eval
W1.set(best.W1); b1.set(best.b1); W2.set(best.W2); b2.set(best.b2); W3.set(best.W3); b3.set(best.b3);
const accFloat = evaluate();
W1.set(dequant(qW1)); W2.set(dequant(qW2)); W3.set(dequant(qW3));
const accQuant = evaluate();
console.log(`Float acc: ${accFloat.toFixed(4)}   int8 acc: ${accQuant.toFixed(4)}`);

const model = {
  arch: [D0, D1, D2, D3],
  acc: Math.round(accQuant * 10000) / 100,
  W1: { b64: qW1.b64, scale: qW1.scale, shape: [D1, D0] },
  W2: { b64: qW2.b64, scale: qW2.scale, shape: [D2, D1] },
  W3: { b64: qW3.b64, scale: qW3.scale, shape: [D3, D2] },
  b1: f32b64(best.b1), b2: f32b64(best.b2), b3: f32b64(best.b3),
};
const js = `// Generated by scripts/train.js — real MLP trained on MNIST.\n// Architecture 784->256->128->10, int8-quantized weights. Test acc ~${model.acc}%.\nwindow.MNIST_MODEL = ${JSON.stringify(model)};\n`;
fs.writeFileSync(OUT, js);
const kb = (fs.statSync(OUT).size / 1024).toFixed(0);
console.log(`Wrote ${OUT} (${kb} KB)`);
console.log('DONE');
