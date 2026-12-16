const PARAMS = __PARAMS__;
const BUDGET = PARAMS.budgetBytes || 40000;
const MAX_ALIAS_DEPTH = 10;
const collections = await figma.variables.getLocalVariableCollectionsAsync();
if (!PARAMS.collectionId) {
  return {
    kind: 'collections',
    rows: collections.map((c) => [c.id, c.name, c.modes.map((m) => [m.modeId, m.name]), c.variableIds.length, c.defaultModeId]),
  };
}
const col = collections.find((c) => c.id === PARAMS.collectionId);
if (!col) throw new Error(`Collection not found: ${PARAMS.collectionId}`);
const variableCache = new Map();
const collectionCache = new Map();
const offset = PARAMS.offset || 0;
const rows = [];
let bytes = 0;
let i = offset;
for (; i < col.variableIds.length; i++) {
  const v = await getVariable(col.variableIds[i]);
  if (!v) continue;
  const values = [];
  for (const m of col.modes) values.push(await compactValue(v.valuesByMode[m.modeId], v.resolvedType, m.name));
  const row = [v.name, v.id, v.resolvedType, v.scopes, values];
  const size = JSON.stringify(row).length;
  if (rows.length > 0 && bytes + size > BUDGET) break;
  rows.push(row);
  bytes += size;
}
return { kind: 'variables', collectionId: col.id, offset, next: i < col.variableIds.length ? i : null, rows };

function isAlias(val) {
  return !!val && typeof val === 'object' && val.type === 'VARIABLE_ALIAS';
}

function plainValue(val, type) {
  if (val === undefined) return null;
  if (type === 'COLOR' && val && typeof val === 'object') return figmaToHex(val);
  return val;
}

// Aliases become ['@<id>', <target name or null>, <resolved value or null>].
async function compactValue(val, type, modeName) {
  if (!isAlias(val)) return plainValue(val, type);
  const target = await getVariable(val.id);
  return ['@' + val.id, target ? target.name : null, await resolveIn(target, modeName, 0)];
}

// Follows the alias chain. In each collection, use the mode with the source mode's name, else the default mode.
async function resolveIn(v, modeName, depth) {
  if (!v || depth > MAX_ALIAS_DEPTH) return null;
  const c = await getCollection(v.variableCollectionId);
  if (!c) return null;
  const mode = c.modes.find((m) => m.name === modeName);
  const val = v.valuesByMode[mode ? mode.modeId : c.defaultModeId];
  if (isAlias(val)) return resolveIn(await getVariable(val.id), modeName, depth + 1);
  return plainValue(val, v.resolvedType);
}

async function cached(cache, id, load) {
  if (!cache.has(id)) {
    let found = null;
    try { found = await load(id); } catch (e) { found = null; }
    cache.set(id, found);
  }
  return cache.get(id);
}
function getVariable(id) { return cached(variableCache, id, (x) => figma.variables.getVariableByIdAsync(x)); }
function getCollection(id) { return cached(collectionCache, id, (x) => figma.variables.getVariableCollectionByIdAsync(x)); }
