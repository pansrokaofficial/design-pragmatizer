'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { hexToRgba, rgbaToHex, figmaToHex, rgbToLab, deltaE2000, deltaEHex } = require('../src/lib/color.js');

const close = (a, b, eps = 1e-4) => assert.ok(Math.abs(a - b) < eps, `${a} !≈ ${b}`);

test('hexToRgba parses 3, 6 and 8 digit hex', () => {
  assert.deepEqual(hexToRgba('#fff'), { r: 255, g: 255, b: 255, a: 1 });
  assert.deepEqual(hexToRgba('3A3A3A'), { r: 58, g: 58, b: 58, a: 1 });
  assert.deepEqual(hexToRgba('#00000080'), { r: 0, g: 0, b: 0, a: 0.5 });
  assert.throws(() => hexToRgba('#zzz'), /Invalid hex/);
});

test('rgbaToHex and figmaToHex', () => {
  assert.equal(rgbaToHex({ r: 58, g: 58, b: 58 }), '#3A3A3A');
  assert.equal(rgbaToHex({ r: 0, g: 0, b: 0, a: 0.5 }), '#00000080');
  assert.equal(figmaToHex({ r: 1, g: 0, b: 0, a: 1 }), '#FF0000');
});

test('rgbToLab white and black', () => {
  const w = rgbToLab({ r: 255, g: 255, b: 255 });
  close(w.L, 100, 0.01); close(w.a, 0, 0.01); close(w.b, 0, 0.01);
  close(rgbToLab({ r: 0, g: 0, b: 0 }).L, 0, 0.01);
});

test('deltaE2000 reference pairs', () => {
  close(deltaE2000({ L: 50, a: 2.6772, b: -79.7751 }, { L: 50, a: 0, b: -82.7485 }), 2.0425);
  close(deltaE2000({ L: 50, a: 0, b: 0 }, { L: 50, a: -1, b: 2 }), 2.3669);
  close(deltaE2000({ L: 50, a: 2.5, b: 0 }, { L: 73, a: 25, b: -18 }), 27.1492);
  close(deltaE2000({ L: 60, a: 10, b: 10 }, { L: 60, a: 10, b: 10 }), 0);
});

test('deltaEHex is small for near-identical greys', () => {
  assert.ok(deltaEHex('#3A3A3A', '#3B3B3B') < 1);
  assert.ok(deltaEHex('#3A3A3A', '#FF0000') > 30);
});
