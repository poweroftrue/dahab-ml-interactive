import catalogReport from './catalog.json';

const catalog = catalogReport.entries;
const catalogIds = new Set(catalog.map((entry) => entry.id));
const EDITOR_COOKIE = 'content_editor';

function normalize(document) {
  const value = document && typeof document === 'object' ? document : {};
  return {
    version: Number(value.version) || 0,
    updatedAt: value.updatedAt || null,
    updatedBy: value.updatedBy || null,
    entries: value.entries && typeof value.entries === 'object' ? value.entries : {},
  };
}

export class ContentStore {
  constructor(state) { this.storage = state.storage; }

  async published() { return normalize(await this.storage.get('published')); }
  async draft() { return normalize((await this.storage.get('draft')) || await this.published()); }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/state' && request.method === 'GET') {
      const [draft, published] = await Promise.all([this.draft(), this.published()]);
      return Response.json({ draft, published });
    }
    if (url.pathname === '/published' && request.method === 'GET') return Response.json(await this.published());
    if (url.pathname === '/draft' && request.method === 'GET') return Response.json(await this.draft());
    if (url.pathname === '/draft' && request.method === 'PUT') {
      const body = await request.json();
      const current = await this.draft();
      const next = { version: current.version, updatedAt: new Date().toISOString(), updatedBy: 'copywriter', entries: body.entries };
      await this.storage.put('draft', next);
      return Response.json(next);
    }
    if (url.pathname === '/publish' && request.method === 'POST') {
      const next = await this.storage.transaction(async (storage) => {
        const current = normalize(await storage.get('published'));
        const source = normalize((await storage.get('draft')) || current);
        if (current.updatedAt) {
          const stamp = current.updatedAt.replace(/[:.]/g, '-');
          await storage.put(`revision:${stamp}:v${current.version}`, current);
        }
        const published = { ...source, version: current.version + 1, updatedAt: new Date().toISOString(), updatedBy: 'copywriter' };
        await storage.put({ published, draft: published });
        return published;
      });
      return Response.json(next);
    }
    return new Response('Not found', { status: 404 });
  }
}

function cookieValue(request, name) {
  for (const cookie of String(request.headers.get('Cookie') || '').split(';')) {
    const at = cookie.indexOf('=');
    if (at > 0 && cookie.slice(0, at).trim() === name) return decodeURIComponent(cookie.slice(at + 1).trim());
  }
  return '';
}

async function sha256(value) {
  const bytes = new TextEncoder().encode(String(value));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function constantTimeEqual(left, right) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let i = 0; i < left.length; i++) difference |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return difference === 0;
}

async function authorized(request, env) {
  const token = cookieValue(request, EDITOR_COOKIE);
  return token ? constantTimeEqual(await sha256(token), env.CONTENT_EDITOR_TOKEN_HASH || '') : false;
}

function response(body, status = 200, type = 'text/plain; charset=utf-8', extra = {}) {
  return new Response(body, { status, headers: {
    'Content-Type': type,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    ...extra,
  } });
}

function json(value, status = 200) { return response(JSON.stringify(value), status, 'application/json; charset=utf-8'); }

function validateEntries(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid content');
  const clean = {};
  const unsafe = /<\s*(script|iframe|object|embed|link|meta|style)\b|\bon\w+\s*=|javascript\s*:/i;
  for (const [id, pair] of Object.entries(input)) {
    if (!catalogIds.has(id)) throw new Error(`Unknown content entry: ${id}`);
    if (!pair || typeof pair.en !== 'string' || typeof pair.ar !== 'string') throw new Error(`Invalid languages for ${id}`);
    if (pair.en.length > 50_000 || pair.ar.length > 50_000) throw new Error(`Content is too long: ${id}`);
    if (unsafe.test(pair.en) || unsafe.test(pair.ar)) throw new Error(`Unsafe HTML in ${id}`);
    clean[id] = { en: pair.en, ar: pair.ar };
  }
  return clean;
}

function runtimeScript(document) {
  const encoded = JSON.stringify(document.entries).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return `window.CONTENT_OVERRIDES=${encoded};\n` +
    `(function(){function id(en,ar){var s=en+'\\0'+ar,h=0x811c9dc5;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193);}return 'copy_'+(h>>>0).toString(16).padStart(8,'0');}var d=window.EMBED_DATA,o=window.CONTENT_OVERRIDES||{};if(!d)return;['cards','queries'].forEach(function(g){(d[g]||[]).forEach(function(x){var v=o[id(x.en,x.ar)];if(v){x.en=v.en;x.ar=v.ar;}});});})();\n`;
}

function contentStore(env) {
  return env.CONTENT_STORE.get(env.CONTENT_STORE.idFromName('course-copy'));
}

async function storeRequest(env, path, init) {
  const result = await contentStore(env).fetch(`https://content.internal${path}`, init);
  if (!result.ok) throw new Error(`Content storage failed (${result.status})`);
  return result.json();
}

async function asset(env, request, pathname) {
  const url = new URL(request.url); url.pathname = pathname; url.search = '';
  return env.ASSETS.fetch(new Request(url, { method: 'GET', headers: request.headers }));
}

function securedAsset(assetResponse, contentSecurityPolicy) {
  const headers = new Headers(assetResponse.headers);
  headers.set('Cache-Control', 'no-store'); headers.set('X-Content-Type-Options', 'nosniff'); headers.set('Referrer-Policy', 'no-referrer');
  if (contentSecurityPolicy) headers.set('Content-Security-Policy', contentSecurityPolicy);
  return new Response(assetResponse.body, { status: assetResponse.status, headers });
}

async function handleEditor(request, env, url) {
  if (url.pathname.startsWith('/copy/access/')) {
    const supplied = decodeURIComponent(url.pathname.slice('/copy/access/'.length));
    if (!constantTimeEqual(await sha256(supplied), env.CONTENT_EDITOR_TOKEN_HASH || '')) return response('Not found', 404);
    return response('', 302, 'text/plain; charset=utf-8', {
      Location: '/copy',
      'Set-Cookie': `${EDITOR_COOKIE}=${encodeURIComponent(supplied)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000; Secure`,
    });
  }

  if (url.pathname === '/api/content/runtime.js') {
    const referer = request.headers.get('Referer') || '';
    const preview = referer.includes('/copy/preview') && await authorized(request, env);
    const document = await storeRequest(env, preview ? '/draft' : '/published');
    return response(runtimeScript(document), 200, 'text/javascript; charset=utf-8');
  }

  if (url.pathname === '/copy/preview') {
    if (!await authorized(request, env)) return response('Not found', 404);
    const original = await asset(env, request, '/index.html');
    const html = (await original.text()).replace('<head>', '<head>\n  <base href="/">');
    return response(html, 200, 'text/html; charset=utf-8', { 'Content-Security-Policy': "frame-ancestors 'self'" });
  }

  if (url.pathname === '/api/content/catalog' || url.pathname === '/api/content/draft' || url.pathname === '/api/content/publish') {
    if (!await authorized(request, env)) return json({ error: 'Unauthorized' }, 401);
    if (url.pathname === '/api/content/catalog' && request.method === 'GET') {
      const state = await storeRequest(env, '/state');
      return json({ entries: catalog, audit: catalogReport.audit, draft: state.draft, published: state.published });
    }
    if (request.headers.get('X-Content-Editor') !== '1') return json({ error: 'Missing editor request header' }, 403);
    try {
      if (url.pathname === '/api/content/draft' && request.method === 'PUT') {
        const body = await request.json();
        const entries = validateEntries(body.entries);
        return json(await storeRequest(env, '/draft', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ entries }) }));
      }
      if (url.pathname === '/api/content/publish' && request.method === 'POST') {
        return json(await storeRequest(env, '/publish', { method: 'POST' }));
      }
    } catch (error) { return json({ error: error.message }, 400); }
    return json({ error: 'Method not allowed' }, 405);
  }

  if (url.pathname === '/copy' || url.pathname.startsWith('/copy/assets/')) {
    if (!await authorized(request, env)) return response('Not found', 404);
    const name = url.pathname === '/copy' ? 'index.html' : url.pathname.slice('/copy/assets/'.length);
    if (!/^[A-Za-z0-9._-]+$/.test(name)) return response('Forbidden', 403);
    const result = await asset(env, request, `/_copy-editor/${name}`);
    return securedAsset(result, "default-src 'self'; style-src 'self'; script-src 'self' https://static.cloudflareinsights.com; connect-src 'self' https://cloudflareinsights.com; frame-src 'self'");
  }

  if (url.pathname.startsWith('/_copy-editor/')) return response('Not found', 404);
  return null;
}

export default {
  async fetch(request, env) {
    try {
      const url = new URL(request.url);
      const handled = await handleEditor(request, env, url);
      if (handled) return handled;
      return env.ASSETS.fetch(request);
    } catch (error) {
      console.error(error);
      return response('Server error', 500);
    }
  },
};
