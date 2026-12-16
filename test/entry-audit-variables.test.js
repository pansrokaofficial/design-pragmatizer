'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeFigma } = require('./helpers/fake-figma.js');
const { runBuilt } = require('./helpers/run-entry.js');

const SCRIPT = 'skills/audit/scripts/audit-variables.js';
const alias = (id) => ({ type: 'VARIABLE_ALIAS', id });
const figma = () => makeFigma({
  collections: [
    { id: 'C1', name: 'Primitives', modes: [{ modeId: 'p', name: 'Value' }], defaultModeId: 'p', variableIds: ['V1', 'V3'] },
    { id: 'C2', name: 'Semantic', modes: [{ modeId: 'l', name: 'Light' }, { modeId: 'd', name: 'Dark' }], defaultModeId: 'l', variableIds: ['V2', 'V5', 'V6', 'V7', 'V8'] },
    { id: 'C3', name: 'Theme', modes: [{ modeId: 'tl', name: 'Light' }, { modeId: 'td', name: 'Dark' }], defaultModeId: 'tl', variableIds: ['V4'] },
  ],
  variables: [
    { id: 'V1', name: 'grey/800', resolvedType: 'COLOR', scopes: [], variableCollectionId: 'C1', valuesByMode: { p: { r: 0.2274, g: 0.2274, b: 0.2274, a: 1 } } },
    { id: 'V2', name: 'color/text/secondary', resolvedType: 'COLOR', scopes: ['TEXT_FILL'], variableCollectionId: 'C2', valuesByMode: { l: alias('V1'), d: { r: 1, g: 1, b: 1, a: 1 } } },
    { id: 'V3', name: 'space/4', resolvedType: 'FLOAT', scopes: ['GAP'], variableCollectionId: 'C1', valuesByMode: { p: 16 } },
    { id: 'V4', name: 'theme/bg', resolvedType: 'COLOR', scopes: [], variableCollectionId: 'C3', valuesByMode: { tl: { r: 1, g: 1, b: 1, a: 1 }, td: { r: 0, g: 0, b: 0, a: 1 } } },
    { id: 'V5', name: 'color/bg', resolvedType: 'COLOR', scopes: [], variableCollectionId: 'C2', valuesByMode: { l: alias('V4'), d: alias('V4') } },
    { id: 'V6', name: 'color/chain', resolvedType: 'COLOR', scopes: [], variableCollectionId: 'C2', valuesByMode: { l: alias('V2'), d: alias('V2') } },
    { id: 'V7', name: 'color/lib', resolvedType: 'COLOR', scopes: [], variableCollectionId: 'C2', valuesByMode: { l: alias('L1'), d: alias('missing') } },
    { id: 'V8', name: 'color/loop', resolvedType: 'COLOR', scopes: [], variableCollectionId: 'C2', valuesByMode: { l: alias('V8'), d: alias('V8') } },
  ],
  libraryCollections: [{ id: 'LC', name: 'Core', modes: [{ modeId: 'x', name: 'Default' }], defaultModeId: 'x', variableIds: ['L1'] }],
  libraryVariables: [{ id: 'L1', name: 'core/red', resolvedType: 'COLOR', scopes: [], variableCollectionId: 'LC', valuesByMode: { x: { r: 1, g: 0, b: 0, a: 1 } } }],
});
const rowsByName = async (collectionId) => {
  const r = await runBuilt(SCRIPT, figma(), { collectionId, offset: 0 });
  return Object.fromEntries(r.rows.map((row) => [row[0], row]));
};

test('without collectionId returns the collection list with default mode', async () => {
  const r = await runBuilt(SCRIPT, figma(), {});
  assert.equal(r.kind, 'collections');
  assert.deepEqual(r.rows[1], ['C2', 'Semantic', [['l', 'Light'], ['d', 'Dark']], 5, 'l']);
});

test('with collectionId returns compact rows with hex and resolved aliases', async () => {
  const r = await runBuilt(SCRIPT, figma(), { collectionId: 'C2', offset: 0 });
  assert.equal(r.kind, 'variables');
  assert.equal(r.next, null);
  assert.deepEqual(r.rows[0], ['color/text/secondary', 'V2', 'COLOR', ['TEXT_FILL'], [['@V1', 'grey/800', '#3A3A3A'], '#FFFFFF']]);
  const p = await runBuilt(SCRIPT, figma(), { collectionId: 'C1', offset: 0 });
  assert.deepEqual(p.rows.map((x) => x[4][0]), ['#3A3A3A', 16]);
});

test('aliases resolve per mode by mode name, through chains and library variables', async () => {
  const rows = await rowsByName('C2');
  assert.deepEqual(rows['color/bg'][4], [['@V4', 'theme/bg', '#FFFFFF'], ['@V4', 'theme/bg', '#000000']]);
  assert.deepEqual(rows['color/chain'][4], [['@V2', 'color/text/secondary', '#3A3A3A'], ['@V2', 'color/text/secondary', '#FFFFFF']]);
  assert.deepEqual(rows['color/lib'][4], [['@L1', 'core/red', '#FF0000'], ['@missing', null, null]]);
  assert.deepEqual(rows['color/loop'][4], [['@V8', 'color/loop', null], ['@V8', 'color/loop', null]]);
});

test('byte budget pages with next', async () => {
  const r = await runBuilt(SCRIPT, figma(), { collectionId: 'C1', offset: 0, budgetBytes: 10 });
  assert.equal(r.rows.length, 1);
  assert.equal(r.next, 1);
  const r2 = await runBuilt(SCRIPT, figma(), { collectionId: 'C1', offset: 1, budgetBytes: 10 });
  assert.equal(r2.rows[0][0], 'space/4');
  assert.equal(r2.next, null);
});

test('unknown collection throws', async () => {
  await assert.rejects(runBuilt(SCRIPT, figma(), { collectionId: 'nope' }), /Collection not found/);
});
