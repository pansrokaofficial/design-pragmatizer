'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const inv = require('../src/lib/inventory.js');

function sample() {
  let d = inv.empty('abc');
  d = inv.ingest(d, { kind: 'collections', rows: [['C1', 'Primitives', [['p', 'Value']], 2, 'p'], ['C2', 'Semantic', [['l', 'Light'], ['d', 'Dark']], 1, 'l']] });
  d = inv.ingest(d, { kind: 'variables', collectionId: 'C1', offset: 0, next: null, rows: [
    ['grey/800', 'V1', 'COLOR', [], ['#3A3A3A']],
    ['space/4', 'V3', 'FLOAT', ['GAP'], [16]],
  ] });
  d = inv.ingest(d, { kind: 'variables', collectionId: 'C2', offset: 0, next: null, rows: [
    ['color/text/secondary', 'V2', 'COLOR', ['TEXT_FILL'], [['@V1', 'grey/800', '#3A3A3A'], '#FFFFFF']],
  ] });
  d = inv.ingest(d, { kind: 'textStyles', rows: [['Body/M', 'S:t1', 'Inter', 'Regular', 16, '24px', '0%']] });
  d = inv.ingest(d, { kind: 'paintStyles', rows: [['Brand', 'S:p1', '#FF0000'], ['Hero', 'S:p2', 'GRADIENT_LINEAR']] });
  d = inv.ingest(d, { kind: 'effectStyles', rows: [] });
  d = inv.ingest(d, { kind: 'components', pageId: '1:0', pageName: 'Components', offset: 0, next: null, rows: [['Button', 'kset', '1:1', 'set', 'Size=M|S']] });
  return d;
}

test('ingest is immutable and requires collections first', () => {
  const d = inv.empty('abc');
  inv.ingest(d, { kind: 'collections', rows: [['C1', 'X', [], 0]] });
  assert.deepEqual(d.collections, {});
  assert.throws(() => inv.ingest(d, { kind: 'variables', collectionId: 'C9', offset: 0, rows: [] }), /Ingest collections before variables/);
  assert.throws(() => inv.ingest(d, { kind: 'bogus' }), /Unknown payload kind/);
});

test('variable paging appends after offset 0', () => {
  let d = sample();
  d = inv.ingest(d, { kind: 'variables', collectionId: 'C1', offset: 2, next: null, rows: [['grey/900', 'V4', 'COLOR', [], ['#111111']]] });
  assert.equal(d.collections.C1.variables.length, 3);
});

test('style paging appends after offset 0 and replaces otherwise', () => {
  let d = sample();
  d = inv.ingest(d, { kind: 'paintStyles', offset: 2, next: null, rows: [['Accent', 'S:p3', '#00FF00']] });
  assert.deepEqual(d.paintStyles.map((s) => s.name), ['Brand', 'Hero', 'Accent']);
  d = inv.ingest(d, { kind: 'textStyles', offset: 1, next: null, rows: [['Body/S', 'S:t2', 'Inter', 'Regular', 14, '20px', '0%']] });
  assert.deepEqual(d.textStyles.map((s) => s.name), ['Body/M', 'Body/S']);
  d = inv.ingest(d, { kind: 'effectStyles', offset: 0, next: 1, rows: [['Shadow/1', 'S:e1', 'DROP_SHADOW 8']] });
  d = inv.ingest(d, { kind: 'effectStyles', offset: 1, next: null, rows: [['Shadow/2', 'S:e2', 'DROP_SHADOW 16']] });
  assert.deepEqual(d.effectStyles.map((s) => s.name), ['Shadow/1', 'Shadow/2']);
  d = inv.ingest(d, { kind: 'paintStyles', rows: [['Only', 'S:p9', '#000000']] });
  assert.deepEqual(d.paintStyles.map((s) => s.name), ['Only']);
});

test('colorCandidates resolve aliases and respect mode', () => {
  const d = sample();
  const light = inv.colorCandidates(d);
  assert.ok(light.find((c) => c.name === 'color/text/secondary' && c.hex === '#3A3A3A'));
  assert.ok(light.find((c) => c.name === 'Brand' && c.source === 'paintStyle'));
  assert.ok(!light.find((c) => c.name === 'Hero'));
  const dark = inv.colorCandidates(d, 'Dark');
  assert.ok(dark.find((c) => c.name === 'color/text/secondary' && c.hex === '#FFFFFF'));
});

test('collections keep their default mode', () => {
  assert.equal(sample().collections.C2.defaultModeId, 'l');
});

test('alias tuples use the resolved value carried in the tuple', () => {
  let d = inv.empty('abc');
  d = inv.ingest(d, { kind: 'collections', rows: [['C1', 'Semantic', [['l', 'Light']], 3, 'l']] });
  d = inv.ingest(d, { kind: 'variables', collectionId: 'C1', offset: 0, rows: [
    ['color/lib', 'V1', 'COLOR', [], [['@L1', 'core/red', '#FF0000']]],
    ['space/lib', 'V2', 'FLOAT', ['GAP'], [['@L2', 'core/space/4', 16]]],
    ['color/broken', 'V3', 'COLOR', [], [['@L3', null, null]]],
  ] });
  assert.deepEqual(inv.colorCandidates(d).map((c) => [c.name, c.hex]), [['color/lib', '#FF0000']]);
  assert.deepEqual(inv.numberCandidates(d, 'spacing').map((c) => [c.name, c.value]), [['space/lib', 16]]);
  assert.equal(inv.resolve(d, ['@L3', null, null]), null);
  assert.match(inv.renderMarkdown(d), /^color\/lib \| V1 \| COLOR \| Light →core\/red$/m);
  assert.match(inv.renderMarkdown(d), /^color\/broken \| V3 \| COLOR \| Light →L3$/m);
});

test('legacy @id alias strings still resolve', () => {
  let d = inv.empty('abc');
  d = inv.ingest(d, { kind: 'collections', rows: [['C1', 'Primitives', [['p', 'Value']], 1], ['C2', 'Semantic', [['l', 'Light']], 1]] });
  d = inv.ingest(d, { kind: 'variables', collectionId: 'C1', offset: 0, rows: [['grey/800', 'V1', 'COLOR', [], ['#3A3A3A']]] });
  d = inv.ingest(d, { kind: 'variables', collectionId: 'C2', offset: 0, rows: [['color/text', 'V2', 'COLOR', [], ['@V1']]] });
  assert.ok(inv.colorCandidates(d).find((c) => c.name === 'color/text' && c.hex === '#3A3A3A'));
  assert.match(inv.renderMarkdown(d), /^color\/text \| V2 \| COLOR \| Light →grey\/800$/m);
});

test('without a mode, candidates use the collection default mode', () => {
  let d = inv.empty('abc');
  d = inv.ingest(d, { kind: 'collections', rows: [['C1', 'Theme', [['l', 'Light'], ['d', 'Dark']], 2, 'd']] });
  d = inv.ingest(d, { kind: 'variables', collectionId: 'C1', offset: 0, rows: [
    ['color/bg', 'V1', 'COLOR', [], ['#FFFFFF', '#000000']],
    ['space/x', 'V2', 'FLOAT', ['GAP'], [8, 12]],
  ] });
  assert.equal(inv.colorCandidates(d)[0].hex, '#000000');
  assert.equal(inv.colorCandidates(d, 'Light')[0].hex, '#FFFFFF');
  assert.equal(inv.colorCandidates(d, 'Sepia')[0].hex, '#000000');
  assert.equal(inv.numberCandidates(d, 'spacing')[0].value, 12);
});

test('numberCandidates filter by scope', () => {
  const d = sample();
  assert.deepEqual(inv.numberCandidates(d, 'spacing').map((c) => c.name), ['space/4']);
  assert.deepEqual(inv.numberCandidates(d, 'radius'), []);
});

test('flags and componentsByName', () => {
  const d = sample();
  assert.deepEqual(inv.flags(d), { spacingVars: true, radiusVars: false, effectStyles: false });
  assert.deepEqual(inv.componentsByName(d), { Button: '1:1' });
});

test('observedScale collects convention values per kind', () => {
  let d = sample();
  assert.deepEqual(inv.observedScale(d, 'spacing'), []);
  const conv = (pageId, spacing, padding, radius) => ({ kind: 'conventions', pageId, pageName: pageId, screensTotal: 1, screensSampled: [], spacing, padding, radius });
  d = inv.ingest(d, conv('2:0', { 16: 3, 8: 1 }, { 24: 2 }, { 12: 1 }));
  d = inv.ingest(d, conv('3:0', { 16: 1 }, { 4: 1 }, {}));
  assert.deepEqual(inv.observedScale(d, 'spacing'), [4, 8, 16, 24]);
  assert.deepEqual(inv.observedScale(d, 'radius'), [12]);
});

test('library ingest dedupes by key', () => {
  let d = sample();
  d = inv.ingest(d, { kind: 'library', rows: [['Chip', 'k1', 'COMPONENT', 'Core']] });
  d = inv.ingest(d, { kind: 'library', rows: [['Chip', 'k1', 'COMPONENT', 'Core']] });
  assert.equal(d.libraries.length, 1);
});

test('renderMarkdown lists every asset on its own line', () => {
  const md = inv.renderMarkdown(sample());
  assert.match(md, /^color\/text\/secondary \| V2 \| COLOR \| Light →grey\/800 · Dark #FFFFFF$/m);
  assert.match(md, /^Body\/M \| S:t1 \| Inter Regular 16\/24px\/0%$/m);
  assert.match(md, /^Button \| kset \| 1:1 \| set: Size=M\|S$/m);
});
