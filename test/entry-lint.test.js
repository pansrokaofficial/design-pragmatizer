'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeFigma, frame, text, solid, instance, MIXED } = require('./helpers/fake-figma.js');
const { runBuilt } = require('./helpers/run-entry.js');

const SCRIPT = 'skills/lint/scripts/lint.js';
const buttonChildren = () => [frame('c1', 'Content', [text('c2', 'Label', 'S:label')])];

function file(screenChildren, opts) {
  return makeFigma({
    pages: [{ id: '1:0', type: 'PAGE', name: 'P', children: [
      { id: '9:1', type: 'COMPONENT', name: 'Button', children: buttonChildren() },
      frame('5:1', 'Screen', screenChildren, { fills: [solid(true)] }),
    ] }],
    ...(opts || {}),
  });
}
const params = (extra) => ({ rootIds: ['5:1'], componentsByName: { Button: '9:1' }, flags: {}, exceptions: [], limit: 25, ...(extra || {}) });
const ALL_FLAGS = { spacingVars: true, radiusVars: true, effectStyles: true };
const alias = { type: 'VARIABLE_ALIAS', id: 'VariableID:9:9' };
const lint = (children, extra, opts) => runBuilt(SCRIPT, file(children, opts), params(extra));
const details = (r, rule) => (r.byRule[rule] ? r.byRule[rule].items.map((i) => i.detail) : []);

test('clean screen passes', async () => {
  const r = await runBuilt(SCRIPT, file([text('5:2', 'Title', 'S:h1')]), params());
  assert.equal(r.pass, true);
  assert.equal(r.nodesChecked, 2);
});

test('hardcoded fill and raw text fail', async () => {
  const r = await runBuilt(SCRIPT, file([frame('5:3', 'Card', [], { fills: [solid(false)] }), text('5:4', 'Body', '')]), params());
  assert.equal(r.pass, false);
  assert.equal(r.byRule['unbound-paint'].items[0].id, '5:3');
  assert.equal(r.byRule['text-no-style'].items[0].path, 'Screen / Body');
});

test('mixed text fills are checked per segment', async () => {
  const t = text('5:5', 'Mixed', 'S:h1');
  t.fills = MIXED;
  t.getStyledTextSegments = () => [
    { textStyleId: 'S:h1', fills: [solid(true)], fillStyleId: '' },
    { textStyleId: 'S:h1', fills: [solid(false)], fillStyleId: '' },
  ];
  const r = await runBuilt(SCRIPT, file([t]), params());
  assert.equal(r.byRule['unbound-paint'].count, 1);
});

test('detached 1:1 fails, diverged asks, exception clears it', async () => {
  const same = frame('5:6', 'Button', buttonChildren(), { detachedInfo: { type: 'local', componentId: '9:1' } });
  const r1 = await runBuilt(SCRIPT, file([same]), params());
  assert.equal(r1.byRule['detached-match'].count, 1);

  const diverged = frame('5:7', 'Button', [...buttonChildren(), text('5:8', 'Badge', 'S:label')], { detachedInfo: { type: 'local', componentId: '9:1' } });
  const r2 = await runBuilt(SCRIPT, file([diverged]), params());
  assert.equal(r2.counts.ASK, 1);

  const r3 = await runBuilt(SCRIPT, file([diverged]), params({ exceptions: [{ nodeId: '5:7', rule: 'detached-diverged' }] }));
  assert.equal(r3.pass, true);
});

test('raw frame identical to a component fails as raw-match', async () => {
  const r = await runBuilt(SCRIPT, file([frame('5:9', 'Button', buttonChildren())]), params());
  assert.equal(r.byRule['raw-match'].count, 1);
});

test('instance internals that are not overridden are not inspected', async () => {
  const inst = instance('5:10', 'Button', [frame('5:11', 'x', [], { fills: [solid(false)] })], { fills: [solid(true)] });
  const r = await runBuilt(SCRIPT, file([inst]), params());
  assert.equal(r.pass, true);
});

test('instance root paints, effects and radius inherited from the component pass', async () => {
  const inst = instance('5:10', 'Button', [], {
    fills: [solid(false)], strokes: [solid(false)], cornerRadius: 8,
    effects: [{ type: 'DROP_SHADOW', visible: true, radius: 4, color: { r: 0, g: 0, b: 0, a: 0.2 }, boundVariables: {} }],
  });
  const r = await runBuilt(SCRIPT, file([inst]), params({ flags: { spacingVars: true, radiusVars: true, effectStyles: true } }));
  assert.equal(r.pass, true);
  assert.equal(r.counts.WARN, 0);
});

test('instance root is linted only for the fields it overrides', async () => {
  const inst = instance('5:10', 'Button', [], {
    fills: [solid(false)], strokes: [solid(false)], cornerRadius: 8,
    effects: [{ type: 'DROP_SHADOW', visible: true, radius: 4, boundVariables: {} }],
    overrides: [{ id: '5:10', overriddenFields: ['fills'] }],
  });
  const r = await runBuilt(SCRIPT, file([inst]), params({ flags: { spacingVars: true, radiusVars: true, effectStyles: true } }));
  assert.deepEqual(r.byRule['unbound-paint'].items.map((i) => i.detail), ['fill SOLID #000000']);
  assert.equal(r.counts.WARN, 0);
});

test('instance root with an overridden unbound fill fails', async () => {
  const inst = instance('5:10', 'Button', [], { fills: [solid(false)], overrides: [{ id: '5:10', overriddenFields: ['fills'] }] });
  const r = await runBuilt(SCRIPT, file([inst]), params());
  assert.equal(r.pass, false);
  assert.equal(r.byRule['unbound-paint'].items[0].id, '5:10');
});

test('overridden instance children are linted, others are not', async () => {
  const inst = instance('5:10', 'Button', [
    frame('5:11', 'Bg', [], { fills: [solid(false)] }),
    frame('5:12', 'Untouched', [], { fills: [solid(false)] }),
  ], { overrides: [{ id: '5:11', overriddenFields: ['fills'] }] });
  const r = await runBuilt(SCRIPT, file([inst]), params());
  assert.deepEqual(r.byRule['unbound-paint'].items.map((i) => i.id), ['5:11']);
  assert.equal(r.byRule['unbound-paint'].items[0].path, 'Screen / Button / Bg');
});

test('overridden instance text must keep a text style', async () => {
  const inst = instance('5:10', 'Button', [text('5:13', 'Label', '')], { overrides: [{ id: '5:13', overriddenFields: ['characters'] }] });
  const r = await runBuilt(SCRIPT, file([inst]), params());
  assert.equal(r.byRule['text-no-style'].items[0].id, '5:13');
});

test('spacing warning only with spacing variables', async () => {
  const auto = frame('5:12', 'Stack', [], { layoutMode: 'VERTICAL', itemSpacing: 12, boundVariables: {} });
  assert.equal((await runBuilt(SCRIPT, file([auto]), params())).counts.WARN, 0);
  assert.equal((await runBuilt(SCRIPT, file([auto]), params({ flags: { spacingVars: true } }))).counts.WARN, 1);
});

test('unbound strokes fail unless a stroke style covers them', async () => {
  const r = await lint([frame('5:20', 'Card', [], { strokes: [solid(false)] })]);
  assert.deepEqual(details(r, 'unbound-paint'), ['stroke SOLID #000000']);
  assert.equal((await lint([frame('5:20', 'Card', [], { strokes: [solid(false)], strokeStyleId: 'S:line' })])).pass, true);
});

test('gradients fail unless every stop is bound', async () => {
  const stop = (bound) => ({ position: 0, color: { r: 0, g: 0, b: 0, a: 1 }, boundVariables: bound ? { color: alias } : {} });
  const grad = (b1, b2) => frame('5:21', 'Hero', [], { fills: [{ type: 'GRADIENT_LINEAR', visible: true, gradientStops: [stop(b1), stop(b2)] }] });
  assert.deepEqual(details(await lint([grad(true, false)]), 'unbound-paint'), ['fill GRADIENT_LINEAR']);
  assert.equal((await lint([grad(true, true)])).pass, true);
});

test('unbound paint detail carries the hex value, including opacity', async () => {
  const p = { ...solid(false), color: { r: 1, g: 0, b: 0 }, opacity: 0.5 };
  assert.deepEqual(details(await lint([frame('5:22', 'Card', [], { fills: [p] })]), 'unbound-paint'), ['fill SOLID #FF000080']);
});

test('unstyled text detail carries family, style and size', async () => {
  assert.deepEqual(details(await lint([text('5:23', 'Body', '')]), 'text-no-style'), ['no textStyleId (Inter Regular 16)']);
});

test('empty text falls back to the node text style', async () => {
  assert.equal((await lint([text('5:24', 'Empty', 'S:h1', undefined, [])])).pass, true);
  assert.equal((await lint([text('5:24', 'Empty', '', undefined, [])])).byRule['text-no-style'].count, 1);
});

test('uniform radius warns with its value unless bound', async () => {
  const card = (bv) => frame('5:25', 'Card', [], { cornerRadius: 8, topLeftRadius: 8, topRightRadius: 8, bottomLeftRadius: 8, bottomRightRadius: 8, boundVariables: bv });
  assert.deepEqual(details(await lint([card({})], { flags: ALL_FLAGS }), 'unbound-radius'), ['cornerRadius 8']);
  assert.equal((await lint([card({ cornerRadius: alias })], { flags: ALL_FLAGS })).counts.WARN, 0);
  assert.equal((await lint([card({ topLeftRadius: alias, topRightRadius: alias, bottomLeftRadius: alias, bottomRightRadius: alias })], { flags: ALL_FLAGS })).counts.WARN, 0);
});

test('mixed radius checks each non-zero corner', async () => {
  const card = (bv) => frame('5:26', 'Sheet', [], { cornerRadius: MIXED, topLeftRadius: 16, topRightRadius: 16, bottomLeftRadius: 0, bottomRightRadius: 0, boundVariables: bv });
  assert.equal((await lint([card({ topLeftRadius: alias, topRightRadius: alias })], { flags: ALL_FLAGS })).counts.WARN, 0);
  assert.deepEqual(details(await lint([card({ topLeftRadius: alias })], { flags: ALL_FLAGS }), 'unbound-radius'), ['topRightRadius 16']);
});

test('spacing detail carries values and covers wrap and grid gaps', async () => {
  const stack = frame('5:27', 'Stack', [], { layoutMode: 'VERTICAL', itemSpacing: 12, paddingTop: 8, boundVariables: { paddingTop: alias } });
  assert.deepEqual(details(await lint([stack], { flags: ALL_FLAGS }), 'unbound-spacing'), ['itemSpacing 12']);
  const wrap = frame('5:28', 'Chips', [], { layoutMode: 'HORIZONTAL', layoutWrap: 'WRAP', counterAxisSpacing: 8, boundVariables: {} });
  assert.deepEqual(details(await lint([wrap], { flags: ALL_FLAGS }), 'unbound-spacing'), ['counterAxisSpacing 8']);
  const grid = frame('5:29', 'Grid', [], { layoutMode: 'GRID', gridRowGap: 4, gridColumnGap: 6, boundVariables: { gridRowGap: alias } });
  assert.deepEqual(details(await lint([grid], { flags: ALL_FLAGS }), 'unbound-spacing'), ['gridColumnGap 6']);
});

test('effects: hidden ignored, styled needs bound color and radius or a style', async () => {
  const shadow = (bv, extra) => ({ type: 'DROP_SHADOW', visible: true, radius: 4, color: { r: 0, g: 0, b: 0, a: 0.2 }, offset: { x: 0, y: 2 }, boundVariables: bv, ...(extra || {}) });
  const card = (effects, extra) => frame('5:30', 'Card', [], { effects, ...(extra || {}) });
  const warns = async (node) => (await lint([node], { flags: ALL_FLAGS })).counts.WARN;
  assert.equal(await warns(card([shadow({}, { visible: false })])), 0);
  assert.equal(await warns(card([shadow({ radius: alias })])), 1);
  assert.equal(await warns(card([shadow({ offsetX: alias })])), 1);
  assert.equal(await warns(card([shadow({ radius: alias, color: alias })])), 0);
  assert.equal(await warns(card([shadow({})], { effectStyleId: 'S:e1' })), 0);
  assert.equal(await warns(card([{ type: 'LAYER_BLUR', visible: true, radius: 8, boundVariables: { radius: alias } }])), 0);
});

test('a wildcard exception clears every rule on that node', async () => {
  const r = await lint([frame('5:31', 'Card', [], { fills: [solid(false)], strokes: [solid(false)] })], { exceptions: [{ nodeId: '5:31', rule: '*' }] });
  assert.equal(r.pass, true);
  assert.equal(r.excepted, 2);
});

test('library detached copies resolve through one cached import per key', async () => {
  const libraryComponents = { kb: { id: 'L:1', type: 'COMPONENT', name: 'Button', children: buttonChildren() } };
  const copy = (id) => frame(id, 'Button', buttonChildren(), { detachedInfo: { type: 'library', componentKey: 'kb' } });
  const fig = file([copy('5:32'), copy('5:33'), frame('5:34', 'Other', [], { detachedInfo: { type: 'library', componentKey: 'gone' } })], { libraryComponents });
  const r = await runBuilt(SCRIPT, fig, params());
  assert.equal(r.byRule['detached-match'].count, 2);
  assert.deepEqual(details(r, 'detached-diverged'), ['source component unavailable']);
  assert.deepEqual(fig.calls.filter((c) => c.startsWith('import')), ['importComponentByKeyAsync:kb', 'importComponentByKeyAsync:gone']);
});

test('a PAGE root is loaded before it is walked', async () => {
  const fig = file([text('5:35', 'Title', 'S:h1')]);
  const r = await runBuilt(SCRIPT, fig, params({ rootIds: ['1:0'] }));
  assert.deepEqual(fig.calls, ['loadAsync:1:0']);
  assert.ok(r.nodesChecked >= 3);
});

test('missing root throws', async () => {
  await assert.rejects(runBuilt(SCRIPT, file([]), params({ rootIds: ['nope'] })), /Node not found/);
});

// Clipping: Screen (5:1) is top-level, so it acts as the viewport and may clip.
const SHADOW = { type: 'DROP_SHADOW', visible: true, radius: 16, spread: 0, offset: { x: 0, y: 4 }, color: { r: 0, g: 0, b: 0, a: 0.2 } };
const at = (x, y, width, height) => ({ absoluteBoundingBox: { x, y, width, height } });
const card = (id, x, extra) => frame(id, 'Card', [], { ...at(x, 16, 100, 50), effects: [SHADOW], ...(extra || {}) });
const list = (children, clipsContent) => frame('5:20', 'List', children, { ...at(0, 0, 100, 82), clipsContent });

test('a shadow cut off by a clipping container fails and names the container', async () => {
  const r = await lint([list([card('5:21', 0)], true)]);
  assert.equal(r.pass, false);
  assert.equal(r.byRule['clipped-effect'].items[0].id, '5:21');
  assert.deepEqual(details(r, 'clipped-effect'), ['clipped by "List" (5:20): left 16px, right 16px, bottom 4px']);
});

test('the same shadow passes when the container does not clip', async () => {
  assert.equal((await lint([list([card('5:21', 0)], false)])).pass, true);
});

test('the top-level screen frame may clip shadows at the device edge', async () => {
  const r = await lint([card('5:21', 0)]);
  assert.equal(r.pass, true);
});

test('a card that itself overflows the clip (carousel) is content clipping, not an effect issue', async () => {
  assert.equal((await lint([list([card('5:21', 60)], true)])).pass, true);
});

test('an instance shadow inherited from its component is still checked against outside clips', async () => {
  const inst = instance('5:22', 'Card', [], { ...at(0, 16, 100, 50), effects: [SHADOW] });
  const r = await lint([list([inst], true)]);
  assert.deepEqual(r.byRule['clipped-effect'].items.map((i) => i.id), ['5:22']);
});

test('an approved clip is excepted', async () => {
  const r = await lint([list([card('5:21', 0)], true)], { exceptions: [{ nodeId: '5:21', rule: 'clipped-effect' }] });
  assert.equal(r.pass, true);
  assert.equal(r.excepted, 1);
});

test('a top-level component root is not a viewport: it clips for every instance', async () => {
  const comp = { id: '9:5', type: 'COMPONENT', name: 'Tile', clipsContent: true, ...at(0, 0, 100, 82), children: [card('9:6', 0)] };
  const f = makeFigma({ pages: [{ id: '1:0', type: 'PAGE', name: 'P', children: [comp] }] });
  const r = await runBuilt(SCRIPT, f, params({ rootIds: ['9:5'] }));
  assert.deepEqual(r.byRule['clipped-effect'].items.map((i) => i.id), ['9:6']);
});

// Stroke weights: Icon (9:10) is a 24px component with a 2px stroke.
const vector = (id, weight, extra) => ({
  id, name: 'Path', type: 'VECTOR', fills: [], strokes: [solid(true)], strokeWeight: weight,
  fillStyleId: '', strokeStyleId: '', effects: [], ...(extra || {}),
});
const iconMain = () => ({ id: '9:10', type: 'COMPONENT', name: 'Icon', width: 24, height: 24, children: [frame('9:11', 'Glyph', [vector('9:12', 2)])] });
const icon = (id, size, weight, fields) => instance(id, 'Icon', [frame(`${id}g`, 'Glyph', [vector(`${id}v`, weight)])], {
  width: size, height: size, mainComponentId: '9:10',
  overrides: fields ? [{ id: `${id}v`, overriddenFields: fields }] : [],
});
const iconFile = (children) => makeFigma({ pages: [{ id: '1:0', type: 'PAGE', name: 'P', children: [iconMain(), ...children] }] });
const lintIn = (children, root, extra) => runBuilt(SCRIPT, iconFile(children), params({ rootIds: [root], ...(extra || {}) }));

test('an icon stroke rescaled with the instance fails and says what to restore', async () => {
  const r = await lintIn([frame('5:1', 'Screen', [icon('5:40', 16, 4 / 3, ['strokeWeight'])])], '5:1');
  assert.equal(r.pass, false);
  assert.equal(r.byRule['scaled-stroke'].items[0].id, '5:40v');
  assert.equal(r.byRule['scaled-stroke'].items[0].path, 'Screen / Icon / Glyph / Path');
  assert.deepEqual(details(r, 'scaled-stroke'), ["strokeWeight 1.33 is the component's 2 scaled to 67% with the layer; set it back to 2"]);
});

test('an icon resized with its stroke weight kept passes', async () => {
  assert.equal((await lintIn([frame('5:1', 'Screen', [icon('5:40', 16, 2)])], '5:1')).pass, true);
  assert.equal((await lintIn([frame('5:1', 'Screen', [icon('5:40', 32, 2, ['strokeWeight'])])], '5:1')).pass, true);
});

test('a deliberate stroke override that does not follow the size passes', async () => {
  const r = await lintIn([frame('5:1', 'Screen', [icon('5:40', 16, 1.5, ['strokeWeight'])])], '5:1');
  assert.equal(r.pass, true);
  assert.equal(r.counts.WARN, 0);
});

test('a stroke-only override is not linted for its inherited paint', async () => {
  const inst = icon('5:40', 24, 2, ['strokeWeight']);
  inst.children[0].children[0].strokes = [solid(false)];
  assert.equal((await lintIn([frame('5:1', 'Screen', [inst])], '5:1')).pass, true);
});

test('an icon rescaled inside another component fails there, before it reaches every instance', async () => {
  const badge = { id: '9:20', type: 'COMPONENT', name: 'Badge', children: [icon('9:21', 32, 8 / 3, ['strokeWeight'])] };
  const r = await lintIn([badge], '9:20');
  assert.deepEqual(details(r, 'scaled-stroke'), ["strokeWeight 2.67 is the component's 2 scaled to 133% with the layer; set it back to 2"]);
});

test('a raw vector with an off-grid stroke warns, an approved one is excepted', async () => {
  const r = await lintIn([frame('5:1', 'Screen', [vector('5:42', 4 / 3), vector('5:43', 1.5)])], '5:1');
  assert.equal(r.pass, true);
  assert.deepEqual(r.byRule['odd-stroke'].items.map((i) => i.id), ['5:42']);
  const e = await lintIn([frame('5:1', 'Screen', [icon('5:40', 16, 4 / 3, ['strokeWeight'])])], '5:1', { exceptions: [{ nodeId: '5:40v', rule: 'scaled-stroke' }] });
  assert.equal(e.pass, true);
});
