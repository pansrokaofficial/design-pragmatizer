'use strict';
const SCOPES = { spacing: ['GAP', 'ALL_SCOPES'], radius: ['CORNER_RADIUS', 'ALL_SCOPES'] };

function empty(fileKey) {
  return { fileKey, updatedAt: null, collections: {}, textStyles: [], paintStyles: [], effectStyles: [], components: {}, libraries: [], conventions: {} };
}

function dedupe(list, keyOf) {
  const seen = new Set();
  return list.filter((x) => (seen.has(keyOf(x)) ? false : seen.add(keyOf(x))));
}

function ingest(data, payload) {
  const d = JSON.parse(JSON.stringify(data));
  d.updatedAt = new Date().toISOString();
  switch (payload.kind) {
    case 'collections':
      for (const [id, name, modes, count, defaultModeId] of payload.rows) {
        d.collections[id] = {
          name, modes: modes.map(([mid, mname]) => ({ id: mid, name: mname })), defaultModeId: defaultModeId || null, count,
          variables: d.collections[id] ? d.collections[id].variables : [],
        };
      }
      break;
    case 'variables': {
      const c = d.collections[payload.collectionId];
      if (!c) throw new Error(`Ingest collections before variables (${payload.collectionId})`);
      if (!payload.offset) c.variables = [];
      for (const [name, id, type, scopes, values] of payload.rows) c.variables.push({ name, id, type, scopes, values });
      break;
    }
    case 'textStyles':
    case 'paintStyles':
    case 'effectStyles': {
      const rows = payload.kind === 'textStyles'
        ? payload.rows.map(([name, id, family, style, size, lineHeight, letterSpacing]) => ({ name, id, family, style, size, lineHeight, letterSpacing }))
        : payload.rows.map(([name, id, summary]) => ({ name, id, summary }));
      d[payload.kind] = payload.offset ? d[payload.kind].concat(rows) : rows;
      break;
    }
    case 'components': {
      const rows = payload.rows.map(([name, key, id, type, variants]) => ({ name, key, id, type, variants }));
      const prev = d.components[payload.pageId];
      d.components[payload.pageId] = { pageName: payload.pageName, rows: payload.offset && prev ? prev.rows.concat(rows) : rows };
      break;
    }
    case 'pages':
      break;
    case 'library':
      d.libraries = dedupe(d.libraries.concat(payload.rows.map(([name, key, type, library]) => ({ name, key, type, library }))), (x) => x.key);
      break;
    case 'conventions':
      d.conventions[payload.pageId] = payload;
      break;
    default:
      throw new Error(`Unknown payload kind: ${payload.kind}`);
  }
  return d;
}

function allVariables(d) {
  const out = [];
  for (const c of Object.values(d.collections)) for (const v of c.variables) out.push(v);
  return out;
}

// Audits emit aliases as ['@<id>', <targetName|null>, <resolved value|null>], resolved per mode in Figma.
function isAliasTuple(value) {
  return Array.isArray(value) && typeof value[0] === 'string' && value[0][0] === '@';
}

function resolve(d, value, depth) {
  if (isAliasTuple(value)) return value[2] === undefined ? null : value[2];
  // Legacy caches stored bare '@<id>' strings; follow them through the first mode.
  const n = depth || 0;
  if (typeof value !== 'string' || value[0] !== '@' || n > 10) return value;
  const target = allVariables(d).find((v) => v.id === value.slice(1));
  return target ? resolve(d, target.values[0], n + 1) : null;
}

// The named mode if the collection has it, otherwise the collection's default mode.
function modeIndex(c, modeName) {
  let idx = modeName ? c.modes.findIndex((m) => m.name === modeName) : -1;
  if (idx < 0) idx = c.modes.findIndex((m) => m.id === c.defaultModeId);
  return idx < 0 ? 0 : idx;
}

function colorCandidates(d, modeName) {
  const out = [];
  for (const c of Object.values(d.collections)) {
    const idx = modeIndex(c, modeName);
    for (const v of c.variables) {
      if (v.type !== 'COLOR') continue;
      const hex = resolve(d, v.values[idx]);
      if (typeof hex === 'string' && hex[0] === '#') out.push({ name: v.name, id: v.id, hex, source: `variable:${c.name}` });
    }
  }
  for (const s of d.paintStyles) {
    if (/^#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$/.test(s.summary)) out.push({ name: s.name, id: s.id, hex: s.summary, source: 'paintStyle' });
  }
  return out;
}

function numberCandidates(d, kind) {
  const out = [];
  for (const c of Object.values(d.collections)) {
    const idx = modeIndex(c);
    for (const v of c.variables) {
      if (v.type !== 'FLOAT' || !v.scopes.some((s) => SCOPES[kind].includes(s))) continue;
      const value = resolve(d, v.values[idx]);
      if (typeof value === 'number') out.push({ name: v.name, id: v.id, value });
    }
  }
  return out;
}

const OBSERVED_KEYS = { spacing: ['spacing', 'padding'], radius: ['radius'] };

function observedScale(d, kind) {
  const values = new Set();
  for (const c of Object.values(d.conventions || {})) {
    for (const k of OBSERVED_KEYS[kind] || []) for (const v of Object.keys(c[k] || {})) values.add(Number(v));
  }
  return Array.from(values).filter((v) => !Number.isNaN(v)).sort((a, b) => a - b);
}

function flags(d) {
  return {
    spacingVars: numberCandidates(d, 'spacing').length > 0,
    radiusVars: numberCandidates(d, 'radius').length > 0,
    effectStyles: d.effectStyles.length > 0,
  };
}

function componentsByName(d) {
  const out = {};
  for (const page of Object.values(d.components)) for (const r of page.rows) if (!out[r.name]) out[r.name] = r.id;
  return out;
}

function displayValue(d, value) {
  if (isAliasTuple(value)) return `→${value[1] || value[0].slice(1)}`;
  if (typeof value === 'string' && value[0] === '@') {
    const target = allVariables(d).find((v) => v.id === value.slice(1));
    return target ? `→${target.name}` : `→${value.slice(1)}`;
  }
  return String(value);
}

function renderMarkdown(d) {
  const L = [`# Figma inventory - ${d.fileKey}`, `Updated: ${d.updatedAt}`, '', 'Grep this file; do not load it whole.', '', '## Variables'];
  for (const c of Object.values(d.collections)) {
    L.push('', `### ${c.name} (modes: ${c.modes.map((m) => m.name).join(', ')})`);
    for (const v of c.variables) {
      L.push(`${v.name} | ${v.id} | ${v.type} | ${v.values.map((val, i) => `${c.modes[i] ? c.modes[i].name : i} ${displayValue(d, val)}`).join(' · ')}`);
    }
  }
  L.push('', '## Text styles');
  for (const s of d.textStyles) L.push(`${s.name} | ${s.id} | ${s.family} ${s.style} ${s.size}/${s.lineHeight}/${s.letterSpacing}`);
  L.push('', '## Paint styles');
  for (const s of d.paintStyles) L.push(`${s.name} | ${s.id} | ${s.summary}`);
  L.push('', '## Effect styles');
  for (const s of d.effectStyles) L.push(`${s.name} | ${s.id} | ${s.summary}`);
  L.push('', '## Components');
  for (const p of Object.values(d.components)) {
    L.push('', `### ${p.pageName}`);
    for (const r of p.rows) L.push(`${r.name} | ${r.key} | ${r.id} | ${r.type}${r.variants ? `: ${r.variants}` : ''}`);
  }
  L.push('', '## Library assets');
  for (const l of d.libraries) L.push(`${l.name} | ${l.key} | ${l.type} | ${l.library}`);
  L.push('', '## Observed conventions (raw)');
  for (const c of Object.values(d.conventions)) {
    L.push('', `### ${c.pageName} (${c.screensSampled.length}/${c.screensTotal} screens sampled)`);
    for (const k of ['sizes', 'layout', 'topChildren', 'bottomChildren', 'spacing', 'padding', 'radius']) {
      L.push(`${k}: ${Object.entries(c[k] || {}).map(([a, b]) => `${a}×${b}`).join(', ')}`);
    }
  }
  return L.join('\n') + '\n';
}
if (typeof module !== 'undefined') module.exports = { empty, ingest, resolve, colorCandidates, numberCandidates, observedScale, flags, componentsByName, renderMarkdown };
