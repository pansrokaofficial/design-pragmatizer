'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeFigma } = require('./helpers/fake-figma.js');
const { runBuilt } = require('./helpers/run-entry.js');

const SCRIPT = 'skills/audit/scripts/audit-components.js';
const figma = () => makeFigma({
  pages: [
    { id: '1:0', type: 'PAGE', name: 'Components', children: [
      { id: '1:1', type: 'COMPONENT_SET', name: 'Button', key: 'kset', children: [
        { id: '1:2', type: 'COMPONENT', name: 'Size=M, State=Default', key: 'k2', children: [] },
        { id: '1:3', type: 'COMPONENT', name: 'Size=S, State=Pressed', key: 'k3', children: [] },
      ] },
      { id: '1:4', type: 'COMPONENT', name: 'Divider', key: 'k4', children: [] },
    ] },
    { id: '2:0', type: 'PAGE', name: 'Screens', children: [] },
  ],
});

test('without pageId returns pages', async () => {
  const r = await runBuilt(SCRIPT, figma(), {});
  assert.deepEqual(r, { kind: 'pages', rows: [['1:0', 'Components'], ['2:0', 'Screens']] });
});

test('page rows skip variants and summarize variant props', async () => {
  const r = await runBuilt(SCRIPT, figma(), { pageId: '1:0' });
  assert.equal(r.kind, 'components');
  assert.equal(r.next, null);
  assert.deepEqual(r.rows, [
    ['Button', 'kset', '1:1', 'set', 'Size=M|S; State=Default|Pressed'],
    ['Divider', 'k4', '1:4', 'component', ''],
  ]);
});

test('loads the page instead of switching to it', async () => {
  const fig = figma();
  await runBuilt(SCRIPT, fig, { pageId: '1:0' });
  assert.deepEqual(fig.calls, ['loadAsync:1:0']);
});

test('byte budget pages with next', async () => {
  const r = await runBuilt(SCRIPT, figma(), { pageId: '1:0', budgetBytes: 10 });
  assert.equal(r.rows.length, 1);
  assert.equal(r.next, 1);
});

test('bad page id throws', async () => {
  await assert.rejects(runBuilt(SCRIPT, figma(), { pageId: '9:9' }), /Page not found/);
});
