const PARAMS = __PARAMS__;
const SPACING_OVERRIDES = ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'itemSpacing', 'counterAxisSpacing'];
const LINTED_OVERRIDES = SPACING_OVERRIDES.concat([
  'fills', 'strokes', 'fillStyleId', 'strokeStyleId', 'textStyleId', 'effects', 'effectStyleId',
  'cornerRadius', 'topLeftRadius', 'topRightRadius', 'bottomLeftRadius', 'bottomRightRadius',
]);
const TEXT_OVERRIDES = ['characters', 'fontName', 'fontSize'];
const STROKE_WEIGHTS = ['strokeWeight', 'strokeTopWeight', 'strokeRightWeight', 'strokeBottomWeight', 'strokeLeftWeight'];
const CORNERS = ['topLeftRadius', 'topRightRadius', 'bottomLeftRadius', 'bottomRightRadius'];
const CLIP_TOLERANCE = 1;
const importCache = new Map();
const snapshots = [];
for (const rootId of PARAMS.rootIds || []) {
  const root = await figma.getNodeByIdAsync(rootId);
  if (!root) throw new Error(`Node not found: ${rootId}`);
  if (root.type === 'PAGE') await root.loadAsync();
  await visit(root, root.name);
}
return evaluate(snapshots, { flags: PARAMS.flags || {}, exceptions: PARAMS.exceptions || [], limit: PARAMS.limit || 25 });

async function visit(node, path) {
  if (node.type === 'INSTANCE') return visitInstance(node, path);
  snapshots.push(await snapshot(node, path));
  for (const child of node.children || []) await visit(child, `${path} / ${child.name}`);
}

// Component internals are trusted. The instance root is checked only for the fields overridden on it
// (inherited values can't be fixed without detaching); overridden layers inside it are checked in full.
async function visitInstance(inst, path) {
  const overrides = inst.overrides || [];
  const own = overrides.find((o) => o.id === inst.id);
  snapshots.push(await snapshot(inst, path, { inInstance: true, fields: own ? own.overriddenFields : [] }));
  for (const o of overrides) {
    if (o.id === inst.id) continue;
    const n = await figma.getNodeByIdAsync(o.id);
    if (!n) continue;
    const full = o.overriddenFields.some((f) => LINTED_OVERRIDES.indexOf(f) !== -1 || (n.type === 'TEXT' && TEXT_OVERRIDES.indexOf(f) !== -1));
    // A layer whose only lintable override is its stroke weight is checked for that alone.
    const strokeOnly = !full && n.type !== 'TEXT' && o.overriddenFields.some((f) => STROKE_WEIGHTS.indexOf(f) !== -1);
    if (!full && !strokeOnly) continue;
    snapshots.push(await snapshot(n, pathInside(inst, n, path), { inInstance: true, fields: strokeOnly ? STROKE_WEIGHTS : undefined }));
  }
}

function pathInside(inst, node, instPath) {
  const names = [];
  for (let n = node; n && n !== inst && n.id !== inst.id; n = n.parent) names.unshift(n.name);
  return [instPath].concat(names).join(' / ');
}

// opts.fields: when set, only aspects whose properties appear in it are checked.
async function snapshot(node, path, opts) {
  const o = opts || {};
  const want = (props) => !o.fields || props.some((f) => o.fields.indexOf(f) !== -1);
  const s = {
    id: node.id, path, type: node.type, paints: [],
    fillStyle: hasStyle(node.fillStyleId), strokeStyle: hasStyle(node.strokeStyleId),
    text: null, detached: null, rawMatch: null, clipped: null, stroke: null,
    spacing: { unbound: [] }, radius: { unbound: false }, effects: { present: false, styled: false },
  };

  for (const prop of ['fills', 'strokes']) {
    const paints = node[prop];
    if (!Array.isArray(paints) || !want([prop, prop === 'fills' ? 'fillStyleId' : 'strokeStyleId'])) continue;
    for (const p of paints) if (p.visible !== false) s.paints.push(paintSnapshot(prop === 'fills' ? 'fill' : 'stroke', p));
  }

  if (node.type === 'TEXT') {
    const segs = node.getStyledTextSegments(['textStyleId', 'fills', 'fillStyleId', 'fontName', 'fontSize']);
    if (segs.length === 0) {
      // Empty text has no segments; the node's own style is what new characters will get.
      s.text = { styled: hasStyle(node.textStyleId), font: fontLabel(node.fontName, node.fontSize) };
    } else {
      const unstyled = segs.find((g) => !hasStyle(g.textStyleId));
      s.text = { styled: !unstyled, font: unstyled ? fontLabel(unstyled.fontName, unstyled.fontSize) : null };
    }
    s.paints = s.paints.filter((p) => p.prop !== 'fill');
    s.fillStyle = false;
    for (const g of segs) {
      if (hasStyle(g.fillStyleId)) continue;
      for (const p of g.fills || []) if (p.visible !== false) s.paints.push(paintSnapshot('fill', p));
    }
  }

  // Detached and raw-match checks do not apply inside instances.
  const plainFrame = !o.inInstance && node.type === 'FRAME';
  if (plainFrame && node.detachedInfo) {
    const comp = await resolveDetached(node.detachedInfo);
    s.detached = { componentId: comp ? comp.id : null, matches: comp ? structureSignature(node) === structureSignature(comp) : null };
  } else if (plainFrame && PARAMS.componentsByName && PARAMS.componentsByName[node.name]) {
    const comp = await componentForCompare(PARAMS.componentsByName[node.name]);
    if (comp && (node.children || []).length && structureSignature(node) === structureSignature(comp)) {
      s.rawMatch = { componentId: comp.id, componentName: node.name };
    }
  }

  const bv = node.boundVariables || {};
  if (want(SPACING_OVERRIDES) && node.layoutMode && node.layoutMode !== 'NONE') {
    const keys = ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'itemSpacing'];
    if (node.layoutWrap === 'WRAP') keys.push('counterAxisSpacing');
    if (node.layoutMode === 'GRID') keys.push('gridRowGap', 'gridColumnGap');
    for (const k of keys) {
      if (typeof node[k] === 'number' && node[k] !== 0 && !bv[k]) s.spacing.unbound.push(`${k} ${node[k]}`);
    }
  }
  const checkRadius = want(['cornerRadius'].concat(CORNERS));
  if (checkRadius && node.cornerRadius === figma.mixed) {
    const loose = CORNERS.filter((k) => typeof node[k] === 'number' && node[k] > 0 && !bv[k]);
    if (loose.length) s.radius = { unbound: true, detail: loose.map((k) => `${k} ${node[k]}`).join(', ') };
  } else if (checkRadius && typeof node.cornerRadius === 'number' && node.cornerRadius > 0) {
    if (!bv.cornerRadius && !CORNERS.some((k) => bv[k])) s.radius = { unbound: true, detail: `cornerRadius ${node.cornerRadius}` };
  }
  const effects = Array.isArray(node.effects) && want(['effects', 'effectStyleId']) ? node.effects.filter((e) => e.visible !== false) : [];
  if (effects.length) {
    s.effects = { present: true, styled: hasStyle(node.effectStyleId) || effects.every(effectBound) };
  }
  if (want(STROKE_WEIGHTS)) s.stroke = await strokeCheck(node, o.inInstance);
  // Clipping comes from the frames around a node, so an instance's inherited effects are checked too;
  // layers inside an instance are the component's business.
  if (!o.inInstance || node.type === 'INSTANCE') s.clipped = clippedBy(node);
  return s;
}

// The nearest clipping ancestor that cuts off this node's shadows, glows or layer blur.
// A top-level frame (directly on a page or in a section) is the screen's viewport and may clip.
// A node that itself overflows a clip (carousel, scroll area) is content clipping and is skipped.
function clippedBy(node) {
  if (node.visible === false || !node.absoluteBoundingBox || !Array.isArray(node.effects)) return null;
  const box = node.absoluteBoundingBox;
  const ext = effectExtent(box, node.effects);
  if (!ext) return null;
  for (let a = node.parent; a && a.type !== 'PAGE' && a.type !== 'DOCUMENT'; a = a.parent) {
    if (a.clipsContent !== true || !a.absoluteBoundingBox) continue;
    if (a.type === 'FRAME' && a.parent && (a.parent.type === 'PAGE' || a.parent.type === 'SECTION')) continue;
    const clip = a.absoluteBoundingBox;
    if (!contains(clip, box, CLIP_TOLERANCE)) continue;
    const sides = overflow(ext, clip, CLIP_TOLERANCE);
    if (sides) return { clipId: a.id, clipName: a.name, sides };
  }
  return null;
}

// A stroke weight that was scaled along with its layer. Inside an instance it is compared with the same
// layer in the main component: scaled-stroke when it changed by the instance's own size ratio. Elsewhere,
// or when the main component can't be read, a weight off the 0.25px grid is flagged as odd.
async function strokeCheck(node, inInstance) {
  if (typeof node.strokeWeight !== 'number' || !Array.isArray(node.strokes) || !node.strokes.some((p) => p.visible !== false)) return null;
  const weight = node.strokeWeight;
  const c = inInstance ? await counterpart(node) : null;
  const ref = c && typeof c.ref.strokeWeight === 'number' ? c.ref.strokeWeight : null;
  if (ref !== null) {
    if (Math.abs(weight - ref) < 0.01) return null;
    const scale = strokeScale(weight, ref, [c.owner.width / c.main.width, c.owner.height / c.main.height]);
    if (scale) return { weight, ref, scale };
  }
  return offGrid(weight) ? { weight, odd: true } : null;
}

// The same layer in the main component of the nearest instance that contains it (or of the node itself
// if it is an instance). Instances can't change structure, so the child-index path from the owner applies.
async function counterpart(node) {
  let owner = node;
  const steps = [];
  while (owner.type !== 'INSTANCE') {
    const parent = owner.parent;
    if (!parent || !parent.children) return null;
    const id = owner.id;
    steps.unshift(parent.children.findIndex((ch) => ch.id === id));
    owner = parent;
  }
  const main = await owner.getMainComponentAsync();
  if (!main || !(main.width > 0) || !(main.height > 0)) return null;
  let ref = main;
  for (const i of steps) {
    ref = ref.children && ref.children[i];
    if (!ref) return null;
  }
  return { ref, owner, main };
}

function paintSnapshot(prop, p) {
  const value = p.type === 'SOLID' && p.color ? figmaToHex({ r: p.color.r, g: p.color.g, b: p.color.b, a: p.opacity === undefined ? 1 : p.opacity }) : null;
  return { prop, type: p.type, bound: paintBound(p), value };
}

function fontLabel(fontName, fontSize) {
  if (!fontName || typeof fontName !== 'object' || typeof fontSize !== 'number') return null;
  return `${fontName.family} ${fontName.style} ${fontSize}`;
}

// An effect is tokenized when its blur radius and (if it has one) its color are bound.
function effectBound(e) {
  const b = e.boundVariables || {};
  return !!b.radius && (!e.color || !!b.color);
}

async function resolveDetached(info) {
  if (info.type === 'local') {
    try { return await figma.getNodeByIdAsync(info.componentId); } catch (e) { return null; }
  }
  // Importing pulls the library component into the file; do it at most once per key.
  if (!importCache.has(info.componentKey)) {
    importCache.set(info.componentKey, figma.importComponentByKeyAsync(info.componentKey).catch(() => null));
  }
  return importCache.get(info.componentKey);
}

async function componentForCompare(id) {
  const n = await figma.getNodeByIdAsync(id);
  if (!n) return null;
  if (n.type === 'COMPONENT_SET') return n.defaultVariant || (n.children && n.children[0]) || null;
  return n;
}
