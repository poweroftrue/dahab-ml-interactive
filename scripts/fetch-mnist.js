#!/usr/bin/env node
/* fetch-mnist.js — download + decompress the MNIST IDX files into ./data.
 * Dependency-free: uses Node's https + zlib. Run once before `npm run train`.
 */
const https = require('https');
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

const DATA = path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA, { recursive: true });

const BASE = 'https://storage.googleapis.com/cvdf-datasets/mnist/';
const FILES = [
  'train-images-idx3-ubyte',
  'train-labels-idx1-ubyte',
  't10k-images-idx3-ubyte',
  't10k-labels-idx1-ubyte',
];

function get(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      if (res.statusCode !== 200) return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks)));
    }).on('error', reject);
  });
}

(async () => {
  for (const f of FILES) {
    const dest = path.join(DATA, f);
    if (fs.existsSync(dest)) { console.log(`✓ ${f} (already present)`); continue; }
    process.stdout.write(`↓ ${f}.gz … `);
    const gz = await get(BASE + f + '.gz');
    const raw = zlib.gunzipSync(gz);
    fs.writeFileSync(dest, raw);
    console.log(`${(raw.length / 1e6).toFixed(1)} MB`);
  }
  console.log('MNIST ready in ./data');
})().catch((e) => { console.error('Failed:', e.message); process.exit(1); });
