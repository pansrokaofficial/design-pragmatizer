'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { strokeScale, offGrid } = require('../src/lib/stroke.js');

test('strokeScale finds a weight scaled by the size ratio', () => {
  assert.equal(strokeScale(4 / 3, 2, [2 / 3, 2 / 3]), 2 / 3);
  assert.equal(strokeScale(1.33, 2, [16 / 24]), 16 / 24);
  assert.equal(strokeScale(3, 2, [1, 1.5]), 1.5);
});

test('strokeScale ignores kept weights, unscaled layers and unrelated overrides', () => {
  assert.equal(strokeScale(2, 2, [2 / 3]), null);
  assert.equal(strokeScale(1.5, 2, [1, 1]), null);
  assert.equal(strokeScale(1.5, 2, [2 / 3]), null);
  assert.equal(strokeScale(1, 2, [Infinity, NaN, 0]), null);
  assert.equal(strokeScale(0, 2, [0.5]), null);
});

test('offGrid flags weights off the 0.25px grid', () => {
  for (const w of [0.5, 0.75, 1, 1.5, 2, 2.25, 1.005]) assert.equal(offGrid(w), false, String(w));
  for (const w of [4 / 3, 8 / 3, 1.6, 0.33]) assert.equal(offGrid(w), true, String(w));
  assert.equal(offGrid(0), false);
});
