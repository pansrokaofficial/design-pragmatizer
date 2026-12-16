'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeFigma } = require('./helpers/fake-figma.js');
const { runBuilt } = require('./helpers/run-entry.js');

const SCRIPT = 'skills/audit/scripts/audit-styles.js';
const figma = () => makeFigma({
  textStyles: [{ id: 'S:t1', name: 'Body/M', fontName: { family: 'Inter', style: 'Regular' }, fontSize: 16, lineHeight: { unit: 'PIXELS', value: 24 }, letterSpacing: { unit: 'PERCENT', value: -0.5 } }],
  paintStyles: [
    { id: 'S:p1', name: 'Brand', paints: [{ type: 'SOLID', color: { r: 1, g: 0, b: 0 }, opacity: 1 }] },
    { id: 'S:p2', name: 'Hero', paints: [{ type: 'GRADIENT_LINEAR' }] },
  ],
  effectStyles: [{ id: 'S:e1', name: 'Shadow/1', effects: [{ type: 'DROP_SHADOW', radius: 8, offset: { x: 0, y: 2 }, color: { r: 0, g: 0, b: 0, a: 0.5 } }] }],
});

test('TEXT rows', async () => {
  const r = await runBuilt(SCRIPT, figma(), { kind: 'TEXT' });
  assert.equal(r.kind, 'textStyles');
  assert.deepEqual(r.rows[0], ['Body/M', 'S:t1', 'Inter', 'Regular', 16, '24px', '-0.5%']);
});

test('PAINT rows summarize solids as hex', async () => {
  const r = await runBuilt(SCRIPT, figma(), { kind: 'PAINT' });
  assert.deepEqual(r.rows, [['Brand', 'S:p1', '#FF0000'], ['Hero', 'S:p2', 'GRADIENT_LINEAR']]);
});

test('byte budget pages with offset and next', async () => {
  const all = await runBuilt(SCRIPT, figma(), { kind: 'PAINT' });
  assert.equal(all.offset, 0);
  assert.equal(all.next, null);
  const r = await runBuilt(SCRIPT, figma(), { kind: 'PAINT', offset: 0, budgetBytes: 10 });
  assert.deepEqual(r.rows, [['Brand', 'S:p1', '#FF0000']]);
  assert.equal(r.next, 1);
  const r2 = await runBuilt(SCRIPT, figma(), { kind: 'PAINT', offset: 1, budgetBytes: 10 });
  assert.deepEqual(r2, { kind: 'paintStyles', offset: 1, next: null, rows: [['Hero', 'S:p2', 'GRADIENT_LINEAR']] });
});

test('EFFECT rows', async () => {
  const r = await runBuilt(SCRIPT, figma(), { kind: 'EFFECT' });
  assert.deepEqual(r.rows[0], ['Shadow/1', 'S:e1', 'DROP_SHADOW 8 0,2 #00000080']);
});

test('unknown kind throws', async () => {
  await assert.rejects(runBuilt(SCRIPT, figma(), { kind: 'GRID' }), /Unknown kind/);
});
