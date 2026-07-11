#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const { buildCatalogReport } = require('../content-editor/catalog');

const root = path.join(__dirname, '..');
const output = path.join(root, 'cloudflare', 'catalog.json');
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, `${JSON.stringify(buildCatalogReport(root), null, 2)}\n`);
console.log(`Wrote ${path.relative(root, output)}`);
