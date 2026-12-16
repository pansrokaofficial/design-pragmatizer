'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { effectExtent, overflow, contains } = require('../src/lib/clip.js');

const box = { x: 0, y: 0, width: 100, height: 50 };

test('drop shadow reach is offset plus blur plus spread', () => {
  const e = { type: 'DROP_SHADOW', radius: 16, spread: 2, offset: { x: 0, y: 4 } };
  assert.deepEqual(effectExtent(box, [e]), { left: -18, top: -14, right: 118, bottom: 72 });
});

test('a glow (zero-offset shadow) and a layer blur spread evenly', () => {
  assert.deepEqual(effectExtent(box, [{ type: 'DROP_SHADOW', radius: 8, offset: { x: 0, y: 0 } }]), { left: -8, top: -8, right: 108, bottom: 58 });
  assert.deepEqual(effectExtent(box, [{ type: 'LAYER_BLUR', radius: 4 }]), { left: -4, top: -4, right: 104, bottom: 54 });
});

test('inner shadows, background blurs and hidden effects reach nothing', () => {
  assert.equal(effectExtent(box, [{ type: 'INNER_SHADOW', radius: 10, offset: { x: 0, y: 0 } }]), null);
  assert.equal(effectExtent(box, [{ type: 'BACKGROUND_BLUR', radius: 10 }]), null);
  assert.equal(effectExtent(box, [{ type: 'DROP_SHADOW', radius: 10, offset: { x: 0, y: 0 }, visible: false }]), null);
  assert.equal(effectExtent(box, []), null);
});

test('several effects union, and never shrink below the node box', () => {
  const ext = effectExtent(box, [
    { type: 'DROP_SHADOW', radius: 2, spread: -10, offset: { x: 0, y: 0 } },
    { type: 'DROP_SHADOW', radius: 4, offset: { x: 6, y: 0 } },
  ]);
  assert.deepEqual(ext, { left: 0, top: -4, right: 110, bottom: 54 });
});

test('overflow reports each side past the clip, ignoring sub-pixel overhang', () => {
  const clip = { x: 0, y: 0, width: 100, height: 60 };
  assert.deepEqual(overflow({ left: -0.5, top: 2, right: 112, bottom: 72 }, clip, 1), { right: 12, bottom: 12 });
  assert.equal(overflow({ left: 0, top: 0, right: 101, bottom: 60 }, clip, 1), null);
});

test('contains checks the node box against the clip with tolerance', () => {
  const clip = { x: 0, y: 0, width: 100, height: 50 };
  assert.equal(contains(clip, { x: 0, y: 0, width: 100.5, height: 50 }, 1), true);
  assert.equal(contains(clip, { x: 80, y: 0, width: 40, height: 50 }, 1), false);
});
