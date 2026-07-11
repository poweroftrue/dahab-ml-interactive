#!/usr/bin/env node
/* server.js — a tiny, dependency-free static server for the interactive course.
 * Binds 0.0.0.0 so it's reachable from other hosts on the network.
 *
 *   node server.js            # serves ./public on 0.0.0.0:8420
 *   PORT=9000 node server.js  # custom port
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { buildCatalogReport } = require('./content-editor/catalog');
const { createStore } = require('./content-editor/store');

const PORT = parseInt(process.env.PORT || '8420', 10);
const HOST = process.env.HOST || '0.0.0.0';
const ROOT = path.join(__dirname, 'public');
const EDITOR_ROOT = path.join(ROOT, '_copy-editor');
const store = createStore(__dirname);
const catalogReport = buildCatalogReport(__dirname);
const catalog = catalogReport.entries;
const catalogIds = new Set(catalog.map((entry) => entry.id));

function editorToken() {
  if (process.env.CONTENT_EDITOR_TOKEN) return process.env.CONTENT_EDITOR_TOKEN;
  const file = path.join(store.dir, 'token');
  try { return fs.readFileSync(file, 'utf8').trim(); } catch (_) {}
  const token = crypto.randomBytes(32).toString('base64url');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${token}\n`, { mode: 0o600 });
  return token;
}
const EDITOR_TOKEN = editorToken();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
};

function send(res, status, body, type, extra) {
  res.writeHead(status, { 'Content-Type': type || 'text/plain; charset=utf-8', 'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', ...(extra || {}) });
  res.end(body);
}
function json(res, status, value) { send(res, status, JSON.stringify(value), 'application/json; charset=utf-8'); }
function cookieValue(req, name) {
  const cookies = String(req.headers.cookie || '').split(';');
  for (const cookie of cookies) {
    const at = cookie.indexOf('=');
    if (at > 0 && cookie.slice(0, at).trim() === name) return decodeURIComponent(cookie.slice(at + 1).trim());
  }
  return '';
}
function sameSecret(a, b) {
  const aa = Buffer.from(String(a)), bb = Buffer.from(String(b));
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}
function authorized(req) { return sameSecret(cookieValue(req, 'content_editor'), EDITOR_TOKEN); }
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => { data += chunk; if (data.length > 2_000_000) reject(new Error('Request is too large')); });
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch (_) { reject(new Error('Invalid JSON')); } });
    req.on('error', reject);
  });
}
function validateEntries(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid content');
  const clean = {};
  for (const [id, pair] of Object.entries(input)) {
    if (!catalogIds.has(id)) throw new Error(`Unknown content entry: ${id}`);
    if (!pair || typeof pair.en !== 'string' || typeof pair.ar !== 'string') throw new Error(`Invalid languages for ${id}`);
    if (pair.en.length > 50_000 || pair.ar.length > 50_000) throw new Error(`Content is too long: ${id}`);
    const unsafe = /<\s*(script|iframe|object|embed|link|meta|style)\b|\bon\w+\s*=|javascript\s*:/i;
    if (unsafe.test(pair.en) || unsafe.test(pair.ar)) throw new Error(`Unsafe HTML in ${id}`);
    clean[id] = { en: pair.en, ar: pair.ar };
  }
  return clean;
}
function runtimeScript(doc) {
  const encoded = JSON.stringify(doc.entries).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return `window.CONTENT_OVERRIDES=${encoded};\n` +
    `(function(){function id(en,ar){var s=en+'\\0'+ar,h=0x811c9dc5;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193);}return 'copy_'+(h>>>0).toString(16).padStart(8,'0');}var d=window.EMBED_DATA,o=window.CONTENT_OVERRIDES||{};if(!d)return;['cards','queries'].forEach(function(g){(d[g]||[]).forEach(function(x){var v=o[id(x.en,x.ar)];if(v){x.en=v.en;x.ar=v.ar;}});});})();\n`;
}

async function handleEditor(req, res, pathname) {
  if (pathname.startsWith('/copy/access/')) {
    const supplied = decodeURIComponent(pathname.slice('/copy/access/'.length));
    if (!sameSecret(supplied, EDITOR_TOKEN)) { send(res, 404, 'Not found'); return true; }
    const forwarded = String(req.headers.forwarded || '');
    const publicHost = String(req.headers['x-forwarded-host'] || req.headers.host || '');
    const secure = req.headers['x-forwarded-proto'] === 'https' || /proto=https/i.test(forwarded) || /\.dahab\.io(?::\d+)?$/i.test(publicHost);
    send(res, 302, '', 'text/plain; charset=utf-8', { Location: '/copy',
      'Set-Cookie': `content_editor=${encodeURIComponent(EDITOR_TOKEN)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000${secure ? '; Secure' : ''}` });
    return true;
  }
  if (pathname === '/api/content/runtime.js') {
    const ref = String(req.headers.referer || '');
    const preview = ref.includes('/copy/preview') && authorized(req);
    send(res, 200, runtimeScript(preview ? store.draft() : store.published()), 'text/javascript; charset=utf-8');
    return true;
  }
  if (pathname === '/copy/preview') {
    if (!authorized(req)) { send(res, 404, 'Not found'); return true; }
    let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    html = html.replace('<head>', '<head>\n  <base href="/">');
    send(res, 200, html, 'text/html; charset=utf-8', { 'Content-Security-Policy': "frame-ancestors 'self'" });
    return true;
  }
  if (pathname === '/api/content/catalog' || pathname === '/api/content/draft' || pathname === '/api/content/publish') {
    if (!authorized(req)) { json(res, 401, { error: 'Unauthorized' }); return true; }
    if (pathname === '/api/content/catalog' && req.method === 'GET') {
      json(res, 200, { entries: catalog, audit: catalogReport.audit, draft: store.draft(), published: store.published() }); return true;
    }
    if (req.headers['x-content-editor'] !== '1') { json(res, 403, { error: 'Missing editor request header' }); return true; }
    try {
      if (pathname === '/api/content/draft' && req.method === 'PUT') {
        const body = await readBody(req); json(res, 200, store.saveDraft(validateEntries(body.entries), 'copywriter')); return true;
      }
      if (pathname === '/api/content/publish' && req.method === 'POST') {
        json(res, 200, store.publish('copywriter')); return true;
      }
    } catch (error) { json(res, 400, { error: error.message }); return true; }
    json(res, 405, { error: 'Method not allowed' }); return true;
  }
  if (pathname === '/copy' || pathname.startsWith('/copy/assets/')) {
    if (!authorized(req)) { send(res, 404, 'Not found'); return true; }
    const name = pathname === '/copy' ? 'index.html' : pathname.slice('/copy/assets/'.length);
    const file = path.normalize(path.join(EDITOR_ROOT, name));
    if (!file.startsWith(EDITOR_ROOT)) { send(res, 403, 'Forbidden'); return true; }
    try {
      const data = fs.readFileSync(file); const ext = path.extname(file).toLowerCase();
      send(res, 200, data, MIME[ext] || 'application/octet-stream', { 'Content-Security-Policy': "default-src 'self'; style-src 'self'; script-src 'self' https://static.cloudflareinsights.com; connect-src 'self' https://cloudflareinsights.com; frame-src 'self'" });
    } catch (_) { send(res, 404, 'Not found'); }
    return true;
  }
  return false;
}

const server = http.createServer(async (req, res) => {
  try {
    let urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    if (await handleEditor(req, res, urlPath)) return;
    if (urlPath === '/') urlPath = '/index.html';

    // Resolve safely inside ROOT (prevent path traversal).
    const filePath = path.normalize(path.join(ROOT, urlPath));
    if (!filePath.startsWith(ROOT)) {
      res.writeHead(403); return res.end('Forbidden');
    }

    fs.readFile(filePath, (err, data) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end('<h1>404</h1><p>Not found. Try <a href="/">the course home</a>.</p>');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
        'Access-Control-Allow-Origin': '*',
      });
      res.end(data);
    });
  } catch (e) {
    res.writeHead(500); res.end('Server error');
  }
});

server.listen(PORT, HOST, () => {
  const nets = os.networkInterfaces();
  const lan = [];
  for (const name of Object.keys(nets)) {
    for (const ni of nets[name] || []) {
      if (ni.family === 'IPv4' && !ni.internal) lan.push(ni.address);
    }
  }
  console.log('\n  ✦ the hello world of ml — interactive');
  console.log('  ────────────────────────────────────────');
  console.log(`  Local:    http://localhost:${PORT}`);
  for (const ip of lan) console.log(`  Network:  http://${ip}:${PORT}   ← open from another host`);
  console.log(`  Bound to ${HOST}:${PORT}\n`);
  console.log('  Content editor (keep this link private):');
  console.log(`  http://localhost:${PORT}/copy/access/${EDITOR_TOKEN}\n`);
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Try: PORT=8421 node server.js`);
    process.exit(1);
  }
  throw e;
});
