// Makes `node --test tests/` work on Node 22: a directory argument resolves to this file,
// which loads every *.test.mjs next to it (node:test collects their tests in this process).
const { readdirSync } = require('node:fs');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');

for (const f of readdirSync(__dirname).filter((n) => n.endsWith('.test.mjs')).sort()) {
  import(pathToFileURL(join(__dirname, f)).href);
}
