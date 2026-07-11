const fs = require('fs');
const path = require('path');

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return fallback; }
}

function atomicWrite(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(temp, file);
}

function createStore(root) {
  const dir = process.env.CONTENT_DIR || path.join(root, 'data', 'content-editor');
  const draftFile = path.join(dir, 'draft.json');
  const publishedFile = path.join(dir, 'published.json');
  const revisionsDir = path.join(dir, 'revisions');

  function normalize(doc) {
    const value = doc && typeof doc === 'object' ? doc : {};
    return { version: Number(value.version) || 0, updatedAt: value.updatedAt || null,
      updatedBy: value.updatedBy || null, entries: value.entries && typeof value.entries === 'object' ? value.entries : {} };
  }
  function published() { return normalize(readJson(publishedFile, {})); }
  function draft() {
    const saved = readJson(draftFile, null);
    return saved ? normalize(saved) : published();
  }
  function saveDraft(entries, actor) {
    const current = draft();
    const next = { version: current.version, updatedAt: new Date().toISOString(), updatedBy: actor || 'copywriter', entries };
    atomicWrite(draftFile, next); return next;
  }
  function publish(actor) {
    const current = published();
    if (current.updatedAt) {
      fs.mkdirSync(revisionsDir, { recursive: true });
      const stamp = current.updatedAt.replace(/[:.]/g, '-');
      atomicWrite(path.join(revisionsDir, `${stamp}-v${current.version}.json`), current);
    }
    const source = draft();
    const next = { ...source, version: current.version + 1, updatedAt: new Date().toISOString(), updatedBy: actor || 'copywriter' };
    atomicWrite(publishedFile, next); atomicWrite(draftFile, next); return next;
  }
  return { dir, draft, published, saveDraft, publish };
}

module.exports = { createStore };
