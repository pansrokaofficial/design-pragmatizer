'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

test('session-start emits valid JSON with the primer', () => {
  const r = spawnSync('bash', [join(__dirname, '..', 'hooks', 'session-start')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const json = JSON.parse(r.stdout);
  const ctx = json.hookSpecificOutput.additionalContext;
  assert.equal(json.hookSpecificOutput.hookEventName, 'SessionStart');
  assert.match(ctx, /design-pragmatizer:start/);
  assert.ok(ctx.split('\n').length <= 14, 'primer must stay short');
});

test('hooks.json registers the SessionStart hook', () => {
  const h = JSON.parse(readFileSync(join(__dirname, '..', 'hooks', 'hooks.json'), 'utf8'));
  const entry = h.hooks.SessionStart[0];
  assert.equal(entry.matcher, 'startup|clear|compact');
  assert.match(entry.hooks[0].command, /hooks\/session-start/);
});
