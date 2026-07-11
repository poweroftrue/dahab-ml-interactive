#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { buildCatalogReport, contentId } = require('../content-editor/catalog');
const { createStore } = require('../content-editor/store');

const root = path.join(__dirname, '..');
const report = buildCatalogReport(root);
const catalog = report.entries;
const workerCatalog = JSON.parse(fs.readFileSync(path.join(root, 'cloudflare', 'catalog.json'), 'utf8'));
assert.deepStrictEqual(workerCatalog, report, 'Run npm run build after changing course copy so Cloudflare receives the complete catalog');
const uses = catalog.reduce((total, entry) => total + entry.uses.length, 0);
assert.strictEqual(report.audit.literalCalls, report.audit.jsCalls - report.audit.dynamicCalls.length,
  'Every authored L() call must be a cataloged English/Arabic pair');
assert.deepStrictEqual(report.audit.dynamicCalls.map((call) => call.expression), ['tp, tp'],
  'Only the non-authored topic fallback may use a dynamic L() call');
assert.strictEqual(report.audit.embedPairs, 31, 'Every interactive note/query example must be cataloged');
assert(catalog.length > 690, `Expected full copy catalog, found ${catalog.length}`);
assert(uses > 710, `Expected all bilingual copy uses, found ${uses}`);
assert(catalog.some((entry) => entry.source.includes('lessons.js')));
assert(catalog.some((entry) => entry.source.includes('lessons2.js')));
assert(catalog.some((entry) => entry.source.includes('lessons3.js')));
assert(catalog.some((entry) => entry.source.includes('embed.js')));
assert(catalog.every((entry) => entry.locations && entry.locations.length), 'Every copy block must say where it appears');
const locations = catalog.flatMap((entry) => entry.locations);
assert.strictEqual(new Set(locations.filter((location) => location.lessonId).map((location) => location.lessonId)).size, 21,
  'Location map must cover all 21 lessons');
assert.strictEqual(new Set(locations.filter((location) => location.step).map((location) => `${location.lessonId}:${location.step}`)).size, 49,
  'Location map must cover all 49 lesson steps');
assert(!locations.some((location) => location.stepTitle && /^Step \d+$/.test(location.stepTitle.en)), 'Every step needs its real page title');
const lessonSource = fs.readFileSync(path.join(root, 'public', 'js', 'lessons3.js'), 'utf8');
assert(!/Your notes say:|تقول ملاحظاتك:/.test(fs.readFileSync(path.join(root, 'public', 'js', 'rag.js'), 'utf8')),
  'Learner-facing answer copy must live in cataloged lesson content');
assert(lessonSource.includes("L('Your notes say: {note}', 'تقول ملاحظاتك: {note}')"));
const shell = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
for (const id of ['brand-hello', 'brand-world', 'brand-suffix', 'brand-by', 'brand-author']) assert(shell.includes(`id="${id}"`));
assert.strictEqual(contentId('hello', 'أهلًا'), contentId('hello', 'أهلًا'));

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'dahab-content-check-'));
process.env.CONTENT_DIR = temp;
const store = createStore(root);
const entry = catalog[0];
store.saveDraft({ [entry.id]: { en: 'Edited', ar: 'معدّل' } }, 'test');
assert.strictEqual(store.published().version, 0, 'Draft must not leak into published copy');
const published = store.publish('test');
assert.strictEqual(published.version, 1);
assert.strictEqual(store.published().entries[entry.id].en, 'Edited');
fs.rmSync(temp, { recursive: true, force: true });
console.log(`Content editor check passed: ${catalog.length} blocks, ${uses} uses, 21 lessons, 49 steps.`);
