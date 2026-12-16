'use strict';
const MIXED = Symbol('mixed');

function walkCollect(node, pred) {
  const out = [];
  const walk = (n) => {
    for (const c of n.children || []) {
      if (pred(c)) out.push(c);
      walk(c);
    }
  };
  walk(node);
  return out;
}

function makeFigma(opts) {
  const o = opts || {};
  const pages = o.pages || [];
  const collections = o.collections || [];
  const variables = o.variables || [];
  const libraryComponents = o.libraryComponents || {};
  // Library variables/collections are reachable by id but are not "local".
  const allVariables = variables.concat(o.libraryVariables || []);
  const allCollections = collections.concat(o.libraryCollections || []);
  const index = new Map();
  const root = { id: '0:0', type: 'DOCUMENT', name: 'Document', children: pages };
  const register = (n, parent) => {
    n.parent = parent || null;
    index.set(n.id, n);
    for (const c of n.children || []) register(c, n);
  };
  register(root, null);
  // Every call that matters for page loading or imports is recorded, e.g. 'loadAsync:1:0'.
  const calls = [];
  // Like Figma, only the first page starts loaded; searching a page before loading it throws.
  const loaded = new Set(pages.slice(0, 1).map((p) => p.id));
  const assertLoaded = (n) => {
    for (const p of n.type === 'DOCUMENT' ? pages : n.type === 'PAGE' ? [n] : []) {
      if (!loaded.has(p.id)) throw new Error(`Page not loaded: ${p.id}. Call page.loadAsync() first.`);
    }
  };
  for (const n of index.values()) {
    n.findAllWithCriteria = ({ types }) => { assertLoaded(n); return walkCollect(n, (c) => types.includes(c.type)); };
    n.findAll = (pred) => { assertLoaded(n); return walkCollect(n, pred || (() => true)); };
    if (n.type === 'PAGE') n.loadAsync = async () => { calls.push(`loadAsync:${n.id}`); loaded.add(n.id); };
    if (n.type === 'INSTANCE' && !n.getMainComponentAsync) {
      n.getMainComponentAsync = async () => (n.mainComponentId ? index.get(n.mainComponentId) || null : null);
    }
  }
  const figma = {
    mixed: MIXED,
    root,
    calls,
    currentPage: pages[0] || null,
    // The use_figma tool rejects this one, unlike a regular Figma plugin.
    async loadAllPagesAsync() { throw new Error('in loadAllPagesAsync: "loadAllPagesAsync" is not a supported API'); },
    async setCurrentPageAsync(p) { calls.push(`setCurrentPageAsync:${p.id}`); loaded.add(p.id); figma.currentPage = p; },
    async getNodeByIdAsync(id) { return index.get(id) || null; },
    async importComponentByKeyAsync(key) {
      calls.push(`importComponentByKeyAsync:${key}`);
      if (!libraryComponents[key]) throw new Error('Component not published');
      return libraryComponents[key];
    },
    async getLocalTextStylesAsync() { return o.textStyles || []; },
    async getLocalPaintStylesAsync() { return o.paintStyles || []; },
    async getLocalEffectStylesAsync() { return o.effectStyles || []; },
    // Only present when the test passes teamLibrary, like a plugin without team-library access.
    ...(o.teamLibrary ? { teamLibrary: o.teamLibrary } : {}),
    variables: {
      async getLocalVariableCollectionsAsync() { return collections; },
      async getLocalVariablesAsync() { return variables; },
      async getVariableByIdAsync(id) { return allVariables.find((v) => v.id === id) || null; },
      async getVariableCollectionByIdAsync(id) { return allCollections.find((c) => c.id === id) || null; },
    },
  };
  return figma;
}

const solid = (bound) => ({
  type: 'SOLID', visible: true, color: { r: 0, g: 0, b: 0 },
  boundVariables: bound ? { color: { type: 'VARIABLE_ALIAS', id: 'VariableID:1:1' } } : {},
});

const frame = (id, name, children, extra) => ({
  id, name, type: 'FRAME', fills: [], strokes: [], fillStyleId: '', strokeStyleId: '', effectStyleId: '',
  layoutMode: 'NONE', effects: [], detachedInfo: null, children: children || [], ...(extra || {}),
});

// segments: override the styled segments; pass [] for an empty text node.
const text = (id, name, textStyleId, fills, segments) => {
  const f = fills || [solid(true)];
  const font = { fontName: { family: 'Inter', style: 'Regular' }, fontSize: 16 };
  return {
    id, name, type: 'TEXT', fills: f, strokes: [], fillStyleId: '', strokeStyleId: '', effects: [], textStyleId, ...font,
    getStyledTextSegments: () => segments || [{ textStyleId, fills: f, fillStyleId: '', ...font }],
  };
};

const instance = (id, name, children, extra) => ({
  id, name, type: 'INSTANCE', fills: [], strokes: [], fillStyleId: '', strokeStyleId: '', effectStyleId: '',
  layoutMode: 'NONE', effects: [], overrides: [], children: children || [], ...(extra || {}),
});

module.exports = { MIXED, makeFigma, solid, frame, text, instance };
