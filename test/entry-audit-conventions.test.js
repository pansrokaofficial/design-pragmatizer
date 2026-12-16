'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeFigma, frame, instance } = require('./helpers/fake-figma.js');
const { runBuilt } = require('./helpers/run-entry.js');

const SCRIPT = 'skills/audit/scripts/audit-conventions.js';
const screen = (id, name) => frame(id, name, [
  instance(`${id}a`, 'Status Bar / iOS', [], { mainComponentId: '9:1' }),
  frame(`${id}b`, 'Content', [
    // Auto-layout inside an instance is the component's business, not a screen convention.
    instance(`${id}d`, 'Card', [frame(`${id}e`, 'Inner', [], { layoutMode: 'VERTICAL', itemSpacing: 99, paddingTop: 99, cornerRadius: 99 })], { mainComponentId: '9:3' }),
  ], { layoutMode: 'VERTICAL', itemSpacing: 16, paddingTop: 24, paddingRight: 16, paddingBottom: 24, paddingLeft: 16, cornerRadius: 12 }),
  instance(`${id}c`, 'Tab Bar copy', [], { mainComponentId: '9:4' }),
], { width: 390, height: 844, layoutMode: 'VERTICAL', itemSpacing: 8, paddingLeft: 20, paddingRight: 20, cornerRadius: 40 });

const figma = () => makeFigma({
  pages: [
    { id: '9:0', type: 'PAGE', name: 'Components', children: [
      { id: '9:1', type: 'COMPONENT', name: 'Status Bar', children: [] },
      { id: '9:2', type: 'COMPONENT_SET', name: 'Tab Bar', children: [{ id: '9:4', type: 'COMPONENT', name: 'Tab=Home', children: [] }] },
    ] },
    { id: '2:0', type: 'PAGE', name: 'Screens', children: [
      screen('2:1', 'Home'),
      { id: '2:9', type: 'SECTION', name: 'Settings flow', children: [screen('2:2', 'Settings')] },
    ] },
  ],
});

test('aggregates scaffolding and layout conventions', async () => {
  const r = await runBuilt(SCRIPT, figma(), { pageId: '2:0' });
  assert.equal(r.kind, 'conventions');
  assert.deepEqual(r.sizes, { '390x844': 2 });
  assert.deepEqual(r.topChildren, { 'INSTANCE:Status Bar': 2 });
  assert.deepEqual(r.bottomChildren, { 'INSTANCE:Tab Bar': 2 });
  assert.equal(r.screensSampled.length, 2);
  assert.deepEqual(r.structure[0], ['Home', ['INSTANCE:Status Bar', 'FRAME:Content', 'INSTANCE:Tab Bar']]);
});

test('counts the screen frame itself and skips instance internals', async () => {
  const r = await runBuilt(SCRIPT, figma(), { pageId: '2:0' });
  assert.deepEqual(r.spacing, { 8: 2, 16: 2 });
  assert.deepEqual(r.padding, { 16: 4, 20: 4, 24: 4 });
  assert.deepEqual(r.radius, { 12: 2 });
});

test('instances without a reachable main component use their own name', async () => {
  const fig = figma();
  (await fig.getNodeByIdAsync('2:1a')).mainComponentId = 'gone';
  const r = await runBuilt(SCRIPT, fig, { pageId: '2:0' });
  assert.deepEqual(r.topChildren, { 'INSTANCE:Status Bar / iOS': 1, 'INSTANCE:Status Bar': 1 });
});

test('loads the page instead of switching to it and skips invisible instance children', async () => {
  const fig = figma();
  await runBuilt(SCRIPT, fig, { pageId: '2:0' });
  assert.deepEqual(fig.calls, ['loadAsync:2:0']);
  assert.equal(fig.skipInvisibleInstanceChildren, true);
});

test('bad page id throws', async () => {
  await assert.rejects(runBuilt(SCRIPT, figma(), { pageId: 'x' }), /Page not found/);
});
