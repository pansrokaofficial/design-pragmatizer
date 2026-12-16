'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { structureSignature } = require('../src/lib/structure.js');

const comp = { type: 'COMPONENT', name: 'Button', children: [
  { type: 'FRAME', name: 'Content', children: [{ type: 'TEXT', name: 'Label', characters: 'OK' }, { type: 'INSTANCE', name: 'Icon', children: [{ type: 'VECTOR', name: 'v' }] }] },
] };

test('detached copy with different text has the same signature', () => {
  const detached = { type: 'FRAME', name: 'Button', children: [
    { type: 'FRAME', name: 'Content', children: [{ type: 'TEXT', name: 'Label', characters: 'Cancel' }, { type: 'INSTANCE', name: 'Icon', children: [] }] },
  ] };
  assert.equal(structureSignature(detached), structureSignature(comp));
});

test('extra child changes the signature', () => {
  const edge = { type: 'FRAME', name: 'Button', children: [
    { type: 'FRAME', name: 'Content', children: [{ type: 'TEXT', name: 'Label' }, { type: 'INSTANCE', name: 'Icon' }, { type: 'TEXT', name: 'Badge' }] },
  ] };
  assert.notEqual(structureSignature(edge), structureSignature(comp));
});
