/* nn.js — the real classifier, running in your browser.
 *
 * Loads the int8-quantized weights produced by scripts/train.js and runs the
 * exact same forward pass as src/predict.py:
 *     784 -> 256 (ReLU) -> 128 (ReLU) -> 10 logits -> softmax
 * It also exposes the hidden-layer activations so the lessons can light up
 * the network as data flows through it.
 */
window.NN = (function () {
  const D0 = 784, D1 = 256, D2 = 128, D3 = 10;

  function b64ToBytes(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  function dequant(obj) {
    const bytes = b64ToBytes(obj.b64);
    const i8 = new Int8Array(bytes.buffer, bytes.byteOffset, bytes.length);
    const out = new Float32Array(i8.length);
    for (let i = 0; i < i8.length; i++) out[i] = i8[i] * obj.scale;
    return out;
  }
  function f32(b64) {
    const bytes = b64ToBytes(b64);
    return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
  }

  let W1, b1, W2, b2, W3, b3, ACC = 0, ready = false;
  function load() {
    const m = window.MNIST_MODEL;
    if (!m) return false;
    W1 = dequant(m.W1); b1 = f32(m.b1);
    W2 = dequant(m.W2); b2 = f32(m.b2);
    W3 = dequant(m.W3); b3 = f32(m.b3);
    ACC = m.acc;
    ready = true;
    return true;
  }

  function relu(x) { return x > 0 ? x : 0; }

  // Full forward pass. Returns logits, probs, and both hidden activations.
  function forward(x) {
    const h1 = new Float32Array(D1);
    for (let j = 0; j < D1; j++) {
      let s = b1[j]; const base = j * D0;
      for (let i = 0; i < D0; i++) s += W1[base + i] * x[i];
      h1[j] = relu(s);
    }
    const h2 = new Float32Array(D2);
    for (let j = 0; j < D2; j++) {
      let s = b2[j]; const base = j * D1;
      for (let i = 0; i < D1; i++) s += W2[base + i] * h1[i];
      h2[j] = relu(s);
    }
    const logits = new Float32Array(D3);
    let mx = -Infinity;
    for (let j = 0; j < D3; j++) {
      let s = b3[j]; const base = j * D2;
      for (let i = 0; i < D2; i++) s += W3[base + i] * h2[i];
      logits[j] = s; if (s > mx) mx = s;
    }
    const probs = new Float32Array(D3);
    let sum = 0;
    for (let j = 0; j < D3; j++) { const e = Math.exp(logits[j] - mx); probs[j] = e; sum += e; }
    let pred = 0, pv = -1;
    for (let j = 0; j < D3; j++) { probs[j] /= sum; if (probs[j] > pv) { pv = probs[j]; pred = j; } }
    return { logits, probs, h1, h2, pred };
  }

  // A deterministic "untrained" network (random-ish weights) for the training lesson.
  function forwardRandom(x, seed) {
    let s0 = (seed || 1) >>> 0;
    const r = () => { s0 |= 0; s0 = (s0 + 0x6D2B79F5) | 0; let t = Math.imul(s0 ^ (s0 >>> 15), 1 | s0); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 - 0.5; };
    const h1 = new Float32Array(D1);
    for (let j = 0; j < D1; j++) { let s = 0; for (let i = 0; i < D0; i++) s += r() * 0.08 * x[i]; h1[j] = relu(s); }
    const h2 = new Float32Array(D2);
    for (let j = 0; j < D2; j++) { let s = 0; for (let i = 0; i < D1; i++) s += r() * 0.12 * h1[i]; h2[j] = relu(s); }
    const logits = new Float32Array(D3);
    let mx = -Infinity;
    for (let j = 0; j < D3; j++) { let s = 0; for (let i = 0; i < D2; i++) s += r() * 0.15 * h2[i]; logits[j] = s; if (s > mx) mx = s; }
    const probs = new Float32Array(D3); let sum = 0;
    for (let j = 0; j < D3; j++) { const e = Math.exp(logits[j] - mx); probs[j] = e; sum += e; }
    let pred = 0, pv = -1;
    for (let j = 0; j < D3; j++) { probs[j] /= sum; if (probs[j] > pv) { pv = probs[j]; pred = j; } }
    return { logits, probs, h1, h2, pred };
  }

  // Decode an embedded base64 uint8 28x28 sample to a normalized [0,1] vector.
  function decodeSample(b64) {
    const bytes = b64ToBytes(b64);
    const out = new Float32Array(784);
    for (let i = 0; i < 784; i++) out[i] = bytes[i] / 255;
    return out;
  }

  /* Preprocess a drawing into the exact format the model expects:
   * crop to the ink's bounding box, scale the longer side to 20px,
   * then center it in a 28x28 frame by centre-of-mass — the same
   * normalisation MNIST itself uses. Returns a normalized [0,1] vector.
   * `src` is a canvas drawn white-on-black (like MNIST).
   */
  function preprocess(src) {
    const sctx = src.getContext('2d');
    const W = src.width, H = src.height;
    const data = sctx.getImageData(0, 0, W, H).data;
    // intensity grid (white strokes = high). Use the red channel (white = 255).
    let minX = W, minY = H, maxX = -1, maxY = -1;
    const inten = new Float32Array(W * H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const v = data[(y * W + x) * 4]; // R channel
        inten[y * W + x] = v;
        if (v > 30) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
      }
    }
    const out = new Float32Array(784);
    if (maxX < 0) return out; // nothing drawn

    const bw = maxX - minX + 1, bh = maxY - minY + 1;
    const scale = 20 / Math.max(bw, bh);
    const newW = Math.max(1, Math.round(bw * scale));
    const newH = Math.max(1, Math.round(bh * scale));

    // Draw the cropped, scaled digit into a 28x28 offscreen canvas, centered.
    const tmp = document.createElement('canvas');
    tmp.width = 28; tmp.height = 28;
    const tctx = tmp.getContext('2d');
    tctx.fillStyle = '#000'; tctx.fillRect(0, 0, 28, 28);
    tctx.imageSmoothingEnabled = true;
    const offX = Math.floor((28 - newW) / 2), offY = Math.floor((28 - newH) / 2);
    tctx.drawImage(src, minX, minY, bw, bh, offX, offY, newW, newH);

    const px = tctx.getImageData(0, 0, 28, 28).data;
    const grid = new Float32Array(784);
    let sum = 0, cx = 0, cy = 0;
    for (let i = 0; i < 784; i++) {
      const v = px[i * 4]; grid[i] = v;
      sum += v; cx += (i % 28) * v; cy += ((i / 28) | 0) * v;
    }
    if (sum === 0) return out;
    cx /= sum; cy /= sum;
    const dx = Math.round(14 - cx), dy = Math.round(14 - cy);
    // Shift by centre of mass into the final normalized vector.
    for (let y = 0; y < 28; y++) {
      for (let x = 0; x < 28; x++) {
        const sx = x - dx, sy = y - dy;
        if (sx >= 0 && sx < 28 && sy >= 0 && sy < 28) out[y * 28 + x] = grid[sy * 28 + sx] / 255;
      }
    }
    return out;
  }

  return {
    load, forward, forwardRandom, decodeSample, preprocess,
    get ready() { return ready; },
    get accuracy() { return ACC; },
    dims: { D0, D1, D2, D3 },
  };
})();
