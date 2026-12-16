'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

test('npm run check runs the tests without rebuilding, so stale scripts fail', () => {
  const { scripts } = JSON.parse(readFileSync(join(__dirname, '..', 'package.json'), 'utf8'));
  assert.equal(scripts.check, 'node --test "test/**/*.test.js"');
});

test('built scripts carry no unused color math', async () => {
  const { TARGETS } = await import('../scripts/build.mjs');
  for (const target of Object.keys(TARGETS)) {
    const onDisk = readFileSync(join(__dirname, '..', target), 'utf8');
    for (const fn of ['deltaE2000', 'srgbToLinear']) assert.ok(!onDisk.includes(fn), `${target} contains ${fn}`);
  }
});

test('every target is built, up to date, and compiles', async () => {
  const { TARGETS, render } = await import('../scripts/build.mjs');
  assert.equal(Object.keys(TARGETS).length, 6);
  for (const target of Object.keys(TARGETS)) {
    const onDisk = readFileSync(join(__dirname, '..', target), 'utf8');
    assert.equal(onDisk, render(target), `${target} is stale: run npm run build`);
    assert.ok(!/module\.exports/.test(onDisk), `${target} still contains module.exports`);
    assert.equal(onDisk.split('__PARAMS__').length - 1, 1, `${target} must contain __PARAMS__ exactly once`);
    assert.doesNotThrow(() => new AsyncFunction('figma', onDisk.replace('__PARAMS__', '{}')), `${target} has a syntax error`);
  }
});
