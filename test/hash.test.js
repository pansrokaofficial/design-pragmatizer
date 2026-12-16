'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { fnv1a, fingerprintOf } = require('../src/lib/hash.js');

test('fnv1a matches reference vectors', () => {
  assert.equal(fnv1a(''), '811c9dc5');
  assert.equal(fnv1a('a'), 'e40c292c');
});

test('fingerprintOf is order-independent and counts kinds', () => {
  const a = [{ kind: 'variable', id: '1', name: 'x' }, { kind: 'textStyle', id: '2', name: 'y' }];
  const b = [a[1], a[0]];
  assert.equal(fingerprintOf(a).hash, fingerprintOf(b).hash);
  assert.deepEqual(fingerprintOf(a).counts, { variable: 1, textStyle: 1 });
});

test('fingerprintOf changes when a digest changes', () => {
  const a = [{ kind: 'variable', id: '1', name: 'x', digest: 'd1' }];
  const b = [{ kind: 'variable', id: '1', name: 'x', digest: 'd2' }];
  assert.notEqual(fingerprintOf(a).hash, fingerprintOf(b).hash);
  assert.equal(fingerprintOf([{ kind: 'page', id: '1', name: 'x' }]).hash, fnv1a('page|1|x'));
});

test('fingerprintOf changes when a name changes', () => {
  const a = [{ kind: 'variable', id: '1', name: 'x' }];
  const b = [{ kind: 'variable', id: '1', name: 'x2' }];
  assert.notEqual(fingerprintOf(a).hash, fingerprintOf(b).hash);
});
