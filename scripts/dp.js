#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { fnv1a } = require('../src/lib/hash.js');
const { matchColor, matchNumber, matchText } = require('../src/lib/match.js');
const { hexToRgba } = require('../src/lib/color.js');
const { RULES } = require('../src/lib/lint-rules.js');
const { normalizeRemote } = require('../src/lib/repo.js');
const inv = require('../src/lib/inventory.js');

function fail(msg) {
  process.stderr.write(msg + '\n');
  process.exit(1);
}
function out(v) {
  process.stdout.write((typeof v === 'string' ? v : JSON.stringify(v, null, 2)) + '\n');
}
function home() {
  return process.env.DP_HOME || path.join(os.homedir(), '.design-pragmatizer');
}
function cacheDir(fileKey) {
  if (!fileKey || !/^[A-Za-z0-9]+$/.test(fileKey)) fail(`Invalid fileKey: ${fileKey}`);
  const d = path.join(home(), 'cache', fileKey);
  fs.mkdirSync(path.join(d, 'mappings'), { recursive: true });
  return d;
}
function readJson(p, fallback) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return fallback; }
}
function writeJson(p, v) {
  fs.writeFileSync(p, JSON.stringify(v, null, 2) + '\n');
}
function writeAtomic(p, text) {
  fs.writeFileSync(p + '.tmp', text);
  fs.renameSync(p + '.tmp', p);
}
// Runs fn while holding <dir>/.lock. fn must not call fail(): process.exit would skip the release.
function withLock(dir, fn) {
  const lock = path.join(dir, '.lock');
  const deadline = Date.now() + 10000;
  for (;;) {
    try {
      fs.mkdirSync(lock);
      break;
    } catch (e) {
      if (e.code !== 'EEXIST') fail(`Cannot lock ${dir}: ${e.message}`);
      // An ingest takes well under a second, so a lock older than 30s was left by a killed run.
      let age = 0;
      try { age = Date.now() - fs.statSync(lock).mtimeMs; } catch (err) { continue; }
      if (age > 30000) {
        fs.rmSync(lock, { recursive: true, force: true });
        continue;
      }
      if (Date.now() >= deadline) fail(`Timed out waiting for ${lock}. If no other dp ingest is running, retry: a lock older than 30s is cleared automatically.`);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
    }
  }
  try { return fn(); } finally { fs.rmdirSync(lock); }
}
function stdinJson() {
  const raw = fs.readFileSync(0, 'utf8');
  try { return JSON.parse(raw); } catch (e) { return fail(`stdin is not valid JSON: ${e.message}`); }
}
function loadInventory(fk) {
  const data = readJson(path.join(cacheDir(fk), 'inventory.json'), null);
  if (!data) fail('No inventory cached for this file. Run the audit first (audit skill).');
  return data;
}
function readExceptions(fk) {
  const p = path.join(cacheDir(fk), 'exceptions.json');
  if (!fs.existsSync(p)) return { p, list: [] };
  try {
    const list = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (!Array.isArray(list)) throw new Error('expected a JSON array');
    return { p, list };
  } catch (e) {
    return fail(`${p} is corrupt (${e.message}). It holds user-approved exceptions: fix it by hand rather than deleting it.`);
  }
}
function parseFlags(args) {
  const o = { _: [] };
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith('--')) {
      const v = args[i + 1];
      if (v === undefined || v.startsWith('--')) fail(`${args[i]} needs a value`);
      o[args[i].slice(2)] = v;
      i++;
    } else o._.push(args[i]);
  }
  return o;
}
function num(v, what) {
  const n = Number(v);
  if (v === undefined || String(v).trim() === '' || !Number.isFinite(n)) fail(`${what} is not a number: ${v}`);
  return n;
}
function repoId(dir) {
  let ident;
  try {
    ident = normalizeRemote(execFileSync('git', ['-C', dir, 'remote', 'get-url', 'origin'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  } catch (e) {
    ident = path.resolve(dir);
  }
  return fnv1a(ident);
}

const USAGE = [
  'usage: dp <command>',
  '  cache-dir <fileKey>',
  '  repo-id [dir]',
  '  mapping-path <fileKey> [repoDir]',
  '  fingerprint <fileKey> check|save   < fingerprint-result.json',
  '  reset <fileKey>',
  '  ingest <fileKey>                   < audit-result.json',
  '  match <fileKey> color <hex> [--mode <modeName>]',
  '  match <fileKey> spacing|radius <number>',
  '  match <fileKey> text --family F --style S --size N [--line-height 24px|150%]',
  '  lint-params <fileKey> <rootNodeId...>',
  '  exception <fileKey> add <nodeId> <rule|*> <reason...>',
  '  exception <fileKey> list',
].join('\n');

const commands = {
  'cache-dir': ([fk]) => out(cacheDir(fk)),
  'repo-id': ([dir]) => out(repoId(dir || process.cwd())),
  'mapping-path': ([fk, dir]) => out(path.join(cacheDir(fk), 'mappings', `${repoId(dir || process.cwd())}.md`)),
  fingerprint: ([fk, action]) => {
    const dir = cacheDir(fk);
    const p = path.join(dir, 'fingerprint.json');
    if (action !== 'check' && action !== 'save') return fail(USAGE);
    const incoming = stdinJson();
    const hash = incoming && incoming.hash;
    if (!(typeof hash === 'string' && /^[0-9a-f]{8}$/.test(hash))) return fail('fingerprint call failed: no valid hash in input');
    if (action === 'check') {
      const cur = readJson(p, null);
      const inventoryOk = readJson(path.join(dir, 'inventory.json'), null) !== null;
      return out(cur && cur.hash === hash && inventoryOk ? 'fresh' : 'stale');
    }
    writeJson(p, { hash, counts: incoming.counts, savedAt: new Date().toISOString() });
    return out('saved');
  },
  reset: ([fk]) => {
    const dir = cacheDir(fk);
    for (const f of ['inventory.json', 'inventory.md', 'fingerprint.json']) fs.rmSync(path.join(dir, f), { force: true });
    out('reset');
  },
  ingest: ([fk]) => {
    const dir = cacheDir(fk);
    const p = path.join(dir, 'inventory.json');
    const payload = stdinJson();
    // Each ingest is read-modify-write of inventory.json: serialize them and never leave a half-written file.
    const error = withLock(dir, () => {
      let next;
      try { next = inv.ingest(readJson(p, inv.empty(fk)), payload); } catch (e) { return e.message; }
      writeAtomic(p, JSON.stringify(next, null, 2) + '\n');
      writeAtomic(path.join(dir, 'inventory.md'), inv.renderMarkdown(next));
      return null;
    });
    if (error) return fail(error);
    out('ok');
  },
  match: ([fk, kind, ...rest]) => {
    const data = loadInventory(fk);
    const o = parseFlags(rest);
    if (kind === 'color') {
      try { hexToRgba(o._[0]); } catch (e) { return fail(e.message); }
      return out(matchColor(o._[0], inv.colorCandidates(data, o.mode)));
    }
    if (kind === 'spacing' || kind === 'radius') {
      return out(matchNumber(num(o._[0], kind), inv.numberCandidates(data, kind), inv.observedScale(data, kind)));
    }
    if (kind === 'text') {
      return out(matchText({ family: o.family, style: o.style, size: num(o.size, '--size'), lineHeight: o['line-height'] }, data.textStyles));
    }
    return fail(USAGE);
  },
  'lint-params': ([fk, ...rootIds]) => {
    if (!rootIds.length) fail(USAGE);
    const data = loadInventory(fk);
    const exceptions = readExceptions(fk).list.map((e) => ({ nodeId: e.nodeId, rule: e.rule }));
    out(JSON.stringify({ rootIds, componentsByName: inv.componentsByName(data), flags: inv.flags(data), exceptions, limit: 25 }));
  },
  exception: ([fk, action, nodeId, rule, ...reason]) => {
    const { p, list } = readExceptions(fk);
    if (action === 'list') return out(list);
    if (action === 'add' && nodeId && rule && reason.length) {
      if (rule !== '*' && !Object.prototype.hasOwnProperty.call(RULES, rule)) {
        return fail(`Unknown rule: ${rule} (expected * or one of ${Object.keys(RULES).join(', ')})`);
      }
      list.push({ nodeId, rule, reason: reason.join(' '), approvedAt: new Date().toISOString() });
      writeJson(p, list);
      return out('added');
    }
    return fail(USAGE);
  },
};

const [cmd, ...args] = process.argv.slice(2);
if (!commands[cmd]) fail(USAGE);
commands[cmd](args);
