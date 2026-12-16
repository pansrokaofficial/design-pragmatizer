'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync, spawn, spawnSync } = require('node:child_process');
const { mkdtempSync, mkdirSync, existsSync, readFileSync, writeFileSync, utimesSync } = require('node:fs');
const { join } = require('node:path');
const os = require('node:os');

const DP = join(__dirname, '..', 'scripts', 'dp.js');
const home = mkdtempSync(join(os.tmpdir(), 'dp-'));
const run = (args, input) => {
  const r = spawnSync(process.execPath, [DP, ...args], { input: input === undefined ? '' : input, env: { ...process.env, DP_HOME: home }, encoding: 'utf8' });
  return { code: r.status, out: r.stdout.trim(), err: r.stderr.trim() };
};
const FK = 'abcDEF123';

test('cache-dir creates the per-file dir and rejects bad keys', () => {
  const r = run(['cache-dir', FK]);
  assert.equal(r.code, 0);
  assert.ok(existsSync(join(r.out, 'mappings')));
  assert.equal(run(['cache-dir', '../etc']).code, 1);
});

test('repo-id is stable 8-hex', () => {
  const a = run(['repo-id', __dirname]).out;
  assert.match(a, /^[0-9a-f]{8}$/);
  assert.equal(run(['repo-id', __dirname]).out, a);
});

test('repo-id is the same for the ssh and https remotes of one repo', () => {
  const ids = ['git@github.com:Acme/App.git', 'https://github.com/Acme/App'].map((remote) => {
    const dir = mkdtempSync(join(os.tmpdir(), 'dp-repo-'));
    execFileSync('git', ['init', '-q', dir]);
    execFileSync('git', ['-C', dir, 'remote', 'add', 'origin', remote]);
    return run(['repo-id', dir]).out;
  });
  assert.match(ids[0], /^[0-9a-f]{8}$/);
  assert.equal(ids[0], ids[1]);
});

test('mapping-path points into mappings/<repo-id>.md', () => {
  const p = run(['mapping-path', FK, __dirname]).out;
  assert.ok(p.endsWith('.md'));
  assert.ok(p.includes(join('cache', FK, 'mappings')));
});

test('fingerprint check is stale until saved and inventory exists', () => {
  const fp = JSON.stringify({ hash: 'deadbeef', counts: { variable: 1 } });
  assert.equal(run(['fingerprint', FK, 'check'], fp).out, 'stale');
  assert.equal(run(['fingerprint', FK, 'save'], fp).out, 'saved');
  assert.equal(run(['fingerprint', FK, 'check'], fp).out, 'stale');
  run(['ingest', FK], JSON.stringify({ kind: 'collections', rows: [] }));
  assert.equal(run(['fingerprint', FK, 'check'], fp).out, 'fresh');
  assert.equal(run(['fingerprint', FK, 'check'], JSON.stringify({ hash: '0badf00d' })).out, 'stale');
});

test('fingerprint check and save reject input without a valid hash', () => {
  for (const action of ['check', 'save']) {
    for (const input of [{}, { hash: 'other' }, { hash: 12345678 }, { error: 'use_figma failed' }]) {
      const r = run(['fingerprint', FK, action], JSON.stringify(input));
      assert.equal(r.code, 1, `${action} accepted ${JSON.stringify(input)}`);
      assert.match(r.err, /fingerprint call failed: no valid hash in input/);
    }
  }
  assert.equal(run(['fingerprint', FK, 'check'], JSON.stringify({ hash: 'deadbeef' })).out, 'fresh');
});

test('fingerprint check treats an unreadable inventory as stale', () => {
  const dir = run(['cache-dir', FK]).out;
  writeFileSync(join(dir, 'inventory.json'), '{not json');
  assert.equal(run(['fingerprint', FK, 'check'], JSON.stringify({ hash: 'deadbeef' })).out, 'stale');
  run(['reset', FK]);
});

test('ingest writes inventory.json and inventory.md; bad JSON fails', () => {
  run(['ingest', FK], JSON.stringify({ kind: 'collections', rows: [['C1', 'Semantic', [['l', 'Light']], 1]] }));
  run(['ingest', FK], JSON.stringify({ kind: 'variables', collectionId: 'C1', offset: 0, rows: [['color/text/secondary', 'V2', 'COLOR', ['TEXT_FILL'], ['#3B3B3B']], ['space/4', 'V3', 'FLOAT', ['GAP'], [16]]] }));
  run(['ingest', FK], JSON.stringify({ kind: 'textStyles', rows: [['Body/M', 'S:t1', 'Inter', 'Regular', 16, '24px', '0%']] }));
  const dir = run(['cache-dir', FK]).out;
  assert.match(readFileSync(join(dir, 'inventory.md'), 'utf8'), /color\/text\/secondary/);
  assert.equal(run(['ingest', FK], 'not json').code, 1);
});

test('parallel ingests do not drop each other\'s data', async () => {
  const fk = 'parallelFK';
  const payloads = [
    { kind: 'collections', rows: [['C1', 'Semantic', [['l', 'Light']], 0]] },
    { kind: 'textStyles', rows: [['Body/M', 'S:t1', 'Inter', 'Regular', 16, '24px', '0%']] },
    { kind: 'paintStyles', rows: [['Brand', 'S:p1', '#FF0000']] },
    { kind: 'effectStyles', rows: [['Shadow', 'S:e1', 'DROP_SHADOW']] },
    { kind: 'components', pageId: '1:0', pageName: 'Components', rows: [['Button', 'k1', '1:2', 'COMPONENT', '']] },
  ];
  const codes = await Promise.all(payloads.map((p) => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [DP, 'ingest', fk], { env: { ...process.env, DP_HOME: home }, stdio: ['pipe', 'ignore', 'inherit'] });
    child.on('error', reject);
    child.on('close', resolve);
    child.stdin.end(JSON.stringify(p));
  })));
  assert.deepEqual(codes, [0, 0, 0, 0, 0]);
  const dir = run(['cache-dir', fk]).out;
  const data = JSON.parse(readFileSync(join(dir, 'inventory.json'), 'utf8'));
  assert.ok(data.collections.C1, 'collections lost');
  assert.equal(data.textStyles.length, 1, 'textStyles lost');
  assert.equal(data.paintStyles.length, 1, 'paintStyles lost');
  assert.equal(data.effectStyles.length, 1, 'effectStyles lost');
  assert.ok(data.components['1:0'], 'components lost');
  assert.ok(!existsSync(join(dir, '.lock')), 'lock left behind');
  assert.ok(!existsSync(join(dir, 'inventory.json.tmp')), 'temp file left behind');
});

test('ingest removes a stale lock older than 30s', () => {
  const fk = 'staleLockFK';
  const lock = join(run(['cache-dir', fk]).out, '.lock');
  mkdirSync(lock);
  const old = new Date(Date.now() - 60000);
  utimesSync(lock, old, old);
  const r = run(['ingest', fk], JSON.stringify({ kind: 'collections', rows: [] }));
  assert.equal(r.code, 0, r.err);
  assert.equal(r.out, 'ok');
  assert.ok(!existsSync(lock), 'lock left behind');
});

test('match color, spacing, text', () => {
  assert.equal(JSON.parse(run(['match', FK, 'color', '#3E3E3E']).out).verdict, 'snap');
  assert.equal(JSON.parse(run(['match', FK, 'spacing', '15']).out).best.name, 'space/4');
  assert.equal(JSON.parse(run(['match', FK, 'text', '--family', 'Inter', '--style', 'Regular', '--size', '16', '--line-height', '24']).out).verdict, 'exact');
  assert.equal(run(['match', FK, 'shape', '1']).code, 1);
});

test('match rejects bad input with a clean error', () => {
  const cases = [
    [['match', FK, 'color', 'zzz'], /Invalid hex color/],
    [['match', FK, 'spacing', 'abc'], /not a number/],
    [['match', FK, 'radius'], /not a number/],
    [['match', FK, 'text', '--family', 'Inter', '--style', 'Regular', '--size', 'big'], /not a number/],
    [['match', FK, 'text', '--family', 'Inter', '--style', 'Regular', '--size'], /--size needs a value/],
    [['match', FK, 'color', '#3E3E3E', '--mode'], /--mode needs a value/],
    [['match', FK, 'text', '--family', '--style', 'Regular', '--size', '16'], /--family needs a value/],
  ];
  for (const [args, msg] of cases) {
    const r = run(args);
    assert.equal(r.code, 1, args.join(' '));
    assert.match(r.err, msg, args.join(' '));
    assert.doesNotMatch(r.err, /\n\s+at /, `stack trace for ${args.join(' ')}`);
  }
});

test('exception add only accepts known rules or *', () => {
  const fk = 'ruleFK';
  const bad = run(['exception', fk, 'add', '5:7', 'unbound-paintt', 'typo']);
  assert.equal(bad.code, 1);
  assert.match(bad.err, /Unknown rule: unbound-paintt/);
  assert.equal(run(['exception', fk, 'add', '5:7', '*', 'approved', 'by', 'user']).out, 'added');
  assert.equal(run(['exception', fk, 'add', '5:8', 'unbound-radius', 'ok']).out, 'added');
});

test('corrupt exceptions.json fails loudly', () => {
  const fk = 'corruptFK';
  run(['ingest', fk], JSON.stringify({ kind: 'collections', rows: [] }));
  writeFileSync(join(run(['cache-dir', fk]).out, 'exceptions.json'), '[{oops');
  for (const args of [['lint-params', fk, '5:1'], ['exception', fk, 'list'], ['exception', fk, 'add', '5:7', '*', 'x']]) {
    const r = run(args);
    assert.equal(r.code, 1, args.join(' '));
    assert.match(r.err, /exceptions\.json is corrupt/, args.join(' '));
  }
});

test('match spacing asks when the snap target is off the observed scale', () => {
  const fk = 'observedFK';
  run(['ingest', fk], JSON.stringify({ kind: 'collections', rows: [['C1', 'Space', [['m', 'Value']], 1, 'm']] }));
  run(['ingest', fk], JSON.stringify({ kind: 'variables', collectionId: 'C1', offset: 0, rows: [['space/4', 'V3', 'FLOAT', ['GAP'], [16]]] }));
  assert.equal(JSON.parse(run(['match', fk, 'spacing', '15']).out).verdict, 'snap');
  run(['ingest', fk], JSON.stringify({ kind: 'conventions', pageId: '2:0', pageName: 'Screens', screensTotal: 1, screensSampled: [], spacing: { 8: 2 }, padding: { 24: 1 }, radius: {} }));
  const r = JSON.parse(run(['match', fk, 'spacing', '15']).out);
  assert.equal(r.verdict, 'ask');
  assert.equal(r.reason, 'not on observed scale');
});

test('exceptions add and list; lint-params includes them', () => {
  assert.equal(run(['exception', FK, 'add', '5:7', 'detached-diverged', 'empty', 'state', 'demo']).out, 'added');
  const list = JSON.parse(run(['exception', FK, 'list']).out);
  assert.equal(list[0].reason, 'empty state demo');
  const params = JSON.parse(run(['lint-params', FK, '5:1', '5:2']).out);
  assert.deepEqual(params.rootIds, ['5:1', '5:2']);
  assert.deepEqual(params.exceptions, [{ nodeId: '5:7', rule: 'detached-diverged' }]);
  assert.equal(params.flags.spacingVars, true);
  assert.equal(run(['lint-params', FK]).code, 1);
});

test('reset removes inventory and fingerprint but keeps exceptions', () => {
  run(['reset', FK]);
  const dir = run(['cache-dir', FK]).out;
  assert.ok(!existsSync(join(dir, 'inventory.json')));
  assert.ok(existsSync(join(dir, 'exceptions.json')));
});

test('unknown command prints usage', () => {
  const r = run(['nope']);
  assert.equal(r.code, 1);
  assert.match(r.err, /usage: dp/);
});
