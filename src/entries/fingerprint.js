const PARAMS = __PARAMS__;
const entries = [];
// Digests are only hashed, never returned, so value edits mark the cache stale without bloating the result.
const digest = (v) => fnv1a(JSON.stringify(v === undefined ? null : v));
for (const c of await figma.variables.getLocalVariableCollectionsAsync()) entries.push({ kind: 'collection', id: c.id, name: c.name });
for (const v of await figma.variables.getLocalVariablesAsync()) {
  entries.push({ kind: 'variable', id: v.id, name: v.name, digest: digest([v.valuesByMode, v.scopes, v.resolvedType]) });
}
for (const s of await figma.getLocalTextStylesAsync()) {
  entries.push({ kind: 'textStyle', id: s.id, name: s.name, digest: digest([s.fontName, s.fontSize, s.lineHeight, s.letterSpacing]) });
}
for (const s of await figma.getLocalPaintStylesAsync()) entries.push({ kind: 'paintStyle', id: s.id, name: s.name, digest: digest(s.paints) });
for (const s of await figma.getLocalEffectStylesAsync()) entries.push({ kind: 'effectStyle', id: s.id, name: s.name, digest: digest(s.effects) });
// use_figma doesn't support figma.loadAllPagesAsync(), so load the pages one by one.
for (const page of figma.root.children) {
  await page.loadAsync();
  for (const n of page.findAllWithCriteria({ types: ['COMPONENT', 'COMPONENT_SET'] })) {
    if (n.type === 'COMPONENT_SET') {
      entries.push({ kind: 'componentSet', id: n.id, name: n.name, digest: digest((n.children || []).map((c) => c.name)) });
    } else {
      entries.push({ kind: 'component', id: n.id, name: n.name });
    }
  }
}
for (const p of figma.root.children) entries.push({ kind: 'page', id: p.id, name: p.name });
// Enabled libraries change what can be bound; skip silently where the team library API is unavailable.
try {
  for (const c of await figma.teamLibrary.getAvailableLibraryVariableCollectionsAsync()) {
    entries.push({ kind: 'libraryCollection', id: c.key, name: c.name, digest: c.libraryName });
  }
} catch (e) {
  // no team library access
}
const fp = fingerprintOf(entries);
return { fileKey: PARAMS.fileKey || null, hash: fp.hash, counts: fp.counts };
