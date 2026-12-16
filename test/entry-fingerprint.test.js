'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeFigma } = require('./helpers/fake-figma.js');
const { runBuilt } = require('./helpers/run-entry.js');

const SCRIPT = 'skills/audit/scripts/fingerprint.js';
const fixture = (componentName, over, extra) => {
  const o = {
    bg: { r: 1, g: 1, b: 1, a: 1 }, scopes: [], fontSize: 16, paint: { r: 1, g: 0, b: 0 }, radius: 8, variants: ['Size=M', 'Size=S'],
    ...(over || {}),
  };
  return makeFigma({
    ...(extra || {}),
    collections: [{ id: 'C1', name: 'Semantic', modes: [{ modeId: 'm1', name: 'Light' }], variableIds: ['V1'] }],
    variables: [{ id: 'V1', name: 'color/bg', resolvedType: 'COLOR', scopes: o.scopes, valuesByMode: { m1: o.bg } }],
    textStyles: [{ id: 'S:t1', name: 'Body/M', fontName: { family: 'Inter', style: 'Regular' }, fontSize: o.fontSize, lineHeight: { unit: 'AUTO' }, letterSpacing: { unit: 'PERCENT', value: 0 } }],
    paintStyles: [{ id: 'S:p1', name: 'Brand', paints: [{ type: 'SOLID', color: o.paint }] }],
    effectStyles: [{ id: 'S:e1', name: 'Shadow', effects: [{ type: 'DROP_SHADOW', radius: o.radius }] }],
    pages: [{ id: '1:0', type: 'PAGE', name: 'Components', children: [
      { id: '1:1', type: 'COMPONENT', name: componentName, children: [] },
      { id: '1:2', type: 'COMPONENT_SET', name: 'Chip', children: o.variants.map((v, i) => ({ id: `1:${3 + i}`, type: 'COMPONENT', name: v, children: [] })) },
    ] }],
  });
};

test('returns fileKey, hash and counts', async () => {
  const r = await runBuilt(SCRIPT, fixture('Button'), { fileKey: 'abc' });
  assert.equal(r.fileKey, 'abc');
  assert.match(r.hash, /^[0-9a-f]{8}$/);
  assert.deepEqual(r.counts, { collection: 1, variable: 1, textStyle: 1, paintStyle: 1, effectStyle: 1, component: 3, componentSet: 1, page: 1 });
  assert.deepEqual(Object.keys(r).sort(), ['counts', 'fileKey', 'hash']);
});

test('hash changes when a value changes but the name does not', async () => {
  const base = (await runBuilt(SCRIPT, fixture('Button'), {})).hash;
  for (const over of [
    { bg: { r: 0.9, g: 0.9, b: 0.9, a: 1 } },
    { scopes: ['FRAME_FILL'] },
    { fontSize: 17 },
    { paint: { r: 0.9, g: 0, b: 0 } },
    { radius: 12 },
    { variants: ['Size=M', 'Size=L'] },
  ]) {
    const h = (await runBuilt(SCRIPT, fixture('Button', over), {})).hash;
    assert.notEqual(h, base, `no hash change for ${JSON.stringify(over)}`);
  }
});

test('available library variable collections are fingerprinted when the API is there', async () => {
  const lib = (keys) => ({ teamLibrary: { async getAvailableLibraryVariableCollectionsAsync() { return keys.map((key) => ({ key, name: `Coll ${key}`, libraryName: 'Core' })); } } });
  const without = await runBuilt(SCRIPT, fixture('Button'), {});
  const a = await runBuilt(SCRIPT, fixture('Button', {}, lib(['k1'])), {});
  const b = await runBuilt(SCRIPT, fixture('Button', {}, lib(['k1', 'k2'])), {});
  assert.equal(a.counts.libraryCollection, 1);
  assert.equal(without.counts.libraryCollection, undefined);
  assert.notEqual(a.hash, b.hash);
  const broken = { teamLibrary: { async getAvailableLibraryVariableCollectionsAsync() { throw new Error('no access'); } } };
  assert.equal((await runBuilt(SCRIPT, fixture('Button', {}, broken), {})).hash, without.hash);
});

test('hash is stable and changes on rename', async () => {
  const a = await runBuilt(SCRIPT, fixture('Button'), { fileKey: 'abc' });
  const b = await runBuilt(SCRIPT, fixture('Button'), { fileKey: 'abc' });
  const c = await runBuilt(SCRIPT, fixture('Button/Primary'), { fileKey: 'abc' });
  assert.equal(a.hash, b.hash);
  assert.notEqual(a.hash, c.hash);
});

test('counts components on every page, loading each page itself', async () => {
  const page = (id, name, comp) => ({ id, type: 'PAGE', name, children: [{ id: `${id}:1`, type: 'COMPONENT', name: comp, children: [] }] });
  const file = (second) => makeFigma({ pages: [page('1:0', 'Components', 'Button'), page('2:0', 'More', second)] });
  const figma = file('Card');
  const r = await runBuilt(SCRIPT, figma, {});
  assert.deepEqual(r.counts, { component: 2, page: 2 });
  assert.deepEqual(figma.calls, ['loadAsync:1:0', 'loadAsync:2:0']);
  assert.notEqual((await runBuilt(SCRIPT, file('Tile'), {})).hash, r.hash);
});
