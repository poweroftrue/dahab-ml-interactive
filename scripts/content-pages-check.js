#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { chromium } = require('playwright');
const { buildCatalogReport } = require('../content-editor/catalog');

const root = path.join(__dirname, '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'dahab-pages-check-'));
const token = 'automated-content-page-check';

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject); probe.listen(0, '127.0.0.1', () => {
      const port = probe.address().port; probe.close(() => resolve(port));
    });
  });
}
async function waitFor(url) {
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(url)).ok) return; } catch (_) {}
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Server did not start: ${url}`);
}

(async () => {
  const port = await freePort();
  const server = spawn(process.execPath, ['server.js'], { cwd: root,
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', CONTENT_DIR: temp, CONTENT_EDITOR_TOKEN: token },
    stdio: ['ignore', 'pipe', 'pipe'] });
  let browser;
  try {
    await waitFor(`http://127.0.0.1:${port}/`);
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errors = [];
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${port}/copy/access/${token}`);
    await page.waitForSelector('.entry');
    assert.strictEqual(await page.locator('.entry').count(), 701, 'Editor must show every distinct copy block');
    assert((await page.locator('#summary').textContent()).includes('683/683 authored lines'));

    const report = buildCatalogReport(root);
    const steps = [...new Map(report.entries.flatMap((entry) => entry.locations).filter((location) => location.lessonId && location.step)
      .map((location) => [`${location.lessonId}:${location.step}`, location])).values()];
    await page.goto(`http://127.0.0.1:${port}/copy/preview?lesson=intro&step=0`);
    for (const location of steps) {
      await page.evaluate(({ lessonId, step }) => {
        const index = App.LESSONS.findIndex((lesson) => lesson.id === lessonId);
        App.openLesson(index, step - 1);
      }, location);
      assert((await page.locator('.card h2').innerText()).trim(), `Missing page title: ${location.lessonId}:${location.step}`);
    }
    assert.strictEqual(steps.length, 49);
    assert.strictEqual(new Set(steps.map((location) => location.lessonId)).size, 21);
    await page.goto(`http://127.0.0.1:${port}/copy/preview?complete=intro`);
    await page.waitForSelector('.complete h1');
    assert.deepStrictEqual(errors, [], `Browser errors: ${errors.join('; ')}`);
    console.log('Content page check passed: 701 blocks, 21 lessons, 49 steps, direct previews, zero browser errors.');
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
    fs.rmSync(temp, { recursive: true, force: true });
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
