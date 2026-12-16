'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { join, dirname } = require('node:path');

const ROOT = join(__dirname, '..');
const SKILLS = ['start', 'audit', 'read-prod', 'build', 'lint', 'report'];

function frontmatter(md) {
  const m = md.match(/^---\n([\s\S]*?)\n---\n/);
  assert.ok(m, 'missing frontmatter');
  const out = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i > 0) out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return out;
}

for (const name of SKILLS) {
  test(`skill ${name} is well-formed`, () => {
    const file = join(ROOT, 'skills', name, 'SKILL.md');
    assert.ok(existsSync(file), `${file} missing`);
    const md = readFileSync(file, 'utf8');
    const fm = frontmatter(md);
    assert.equal(fm.name, name);
    assert.ok(fm.description && fm.description.startsWith('Use '), 'description must start with "Use "');
    assert.ok(fm.description.length <= 1024, 'description too long');
    for (const [, rel] of md.matchAll(/\]\(((?:references|scripts)\/[^)]+)\)/g)) {
      assert.ok(existsSync(join(dirname(file), rel)), `${name}: broken link ${rel}`);
    }
  });
}
