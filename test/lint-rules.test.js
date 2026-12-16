'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluate, paintBound, hasStyle, RULES } = require('../src/lib/lint-rules.js');

const base = (over) => ({ id: '1:1', path: 'Screen', type: 'FRAME', paints: [], fillStyle: false, strokeStyle: false, text: null, detached: null, rawMatch: null, spacing: { unbound: [] }, radius: { unbound: false }, effects: { present: false, styled: false }, ...over });

test('rule levels', () => {
  assert.deepEqual(RULES, {
    'unbound-paint': 'FAIL', 'text-no-style': 'FAIL', 'detached-match': 'FAIL', 'raw-match': 'FAIL',
    'clipped-effect': 'FAIL', 'scaled-stroke': 'FAIL', 'detached-diverged': 'ASK',
    'unbound-spacing': 'WARN', 'unbound-radius': 'WARN', 'unstyled-effect': 'WARN', 'odd-stroke': 'WARN',
  });
});

test('paintBound and hasStyle', () => {
  assert.equal(paintBound({ type: 'SOLID', boundVariables: { color: { id: 'V' } } }), true);
  assert.equal(paintBound({ type: 'SOLID', boundVariables: {} }), false);
  assert.equal(paintBound({ type: 'GRADIENT_LINEAR', gradientStops: [{ boundVariables: { color: {} } }, { boundVariables: {} }] }), false);
  assert.equal(paintBound({ type: 'IMAGE' }), true);
  assert.equal(hasStyle('S:abc,'), true);
  assert.equal(hasStyle(''), false);
  assert.equal(hasStyle(Symbol('mixed')), false);
});

test('clean snapshot passes', () => {
  const r = evaluate([base({ paints: [{ prop: 'fill', type: 'SOLID', bound: true }] })], { flags: {} });
  assert.equal(r.pass, true);
  assert.deepEqual(r.counts, { FAIL: 0, ASK: 0, WARN: 0 });
});

test('unbound paint fails unless a style covers it', () => {
  const p = [{ prop: 'fill', type: 'SOLID', bound: false }];
  assert.equal(evaluate([base({ paints: p })], {}).byRule['unbound-paint'].count, 1);
  assert.equal(evaluate([base({ paints: p, fillStyle: true })], {}).pass, true);
});

test('text without style fails', () => {
  const r = evaluate([base({ type: 'TEXT', text: { styled: false } })], {});
  assert.equal(r.byRule['text-no-style'].level, 'FAIL');
  assert.equal(r.pass, false);
});

test('detached match fails, diverged asks, exception clears', () => {
  const m = evaluate([base({ detached: { componentId: 'C', matches: true } })], {});
  assert.equal(m.byRule['detached-match'].count, 1);
  const d = evaluate([base({ detached: { componentId: 'C', matches: false } })], {});
  assert.equal(d.counts.ASK, 1);
  assert.equal(d.pass, false);
  const e = evaluate([base({ detached: { componentId: 'C', matches: false } })], { exceptions: [{ nodeId: '1:1', rule: 'detached-diverged' }] });
  assert.equal(e.pass, true);
  assert.equal(e.excepted, 1);
});

test('raw match fails', () => {
  assert.equal(evaluate([base({ rawMatch: { componentId: 'C', componentName: 'Button' } })], {}).counts.FAIL, 1);
});

test('warnings only when the file has matching tokens', () => {
  const s = base({ spacing: { unbound: ['itemSpacing'] }, radius: { unbound: true }, effects: { present: true, styled: false } });
  assert.equal(evaluate([s], { flags: {} }).counts.WARN, 0);
  const r = evaluate([s], { flags: { spacingVars: true, radiusVars: true, effectStyles: true } });
  assert.equal(r.counts.WARN, 3);
  assert.equal(r.pass, true);
});

test('items are capped by limit but count is exact', () => {
  const many = Array.from({ length: 30 }, (_, i) => base({ id: `n${i}`, type: 'TEXT', text: { styled: false } }));
  const r = evaluate(many, { limit: 25 });
  assert.equal(r.byRule['text-no-style'].count, 30);
  assert.equal(r.byRule['text-no-style'].items.length, 25);
});

test('clipped effect fails and names the clipping frame', () => {
  const r = evaluate([base({ clipped: { clipId: '5:3', clipName: 'List', sides: { bottom: 12, right: 4 } } })], {});
  assert.equal(r.pass, false);
  assert.deepEqual(r.byRule['clipped-effect'], { level: 'FAIL', count: 1, items: [{ id: '1:1', path: 'Screen', detail: 'clipped by "List" (5:3): bottom 12px, right 4px' }] });
  assert.equal(evaluate([base({ clipped: { clipId: '5:3', clipName: 'List', sides: { bottom: 12 } } })], { exceptions: [{ nodeId: '1:1', rule: 'clipped-effect' }] }).pass, true);
});

test('scaled stroke fails with the weight to restore, odd stroke only warns', () => {
  const r = evaluate([base({ stroke: { weight: 4 / 3, ref: 2, scale: 2 / 3 } })], {});
  assert.deepEqual(r.byRule['scaled-stroke'], { level: 'FAIL', count: 1, items: [{ id: '1:1', path: 'Screen', detail: "strokeWeight 1.33 is the component's 2 scaled to 67% with the layer; set it back to 2" }] });
  const w = evaluate([base({ stroke: { weight: 1.6, odd: true } })], {});
  assert.equal(w.pass, true);
  assert.deepEqual(w.byRule['odd-stroke'].items.map((i) => i.detail), ['strokeWeight 1.6 is off the 0.25px grid, likely scaled with the layer']);
  assert.equal(evaluate([base({ stroke: { weight: 3, ref: 2, scale: 1.5 } })], { exceptions: [{ nodeId: '1:1', rule: 'scaled-stroke' }] }).pass, true);
});
