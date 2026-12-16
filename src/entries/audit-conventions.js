const PARAMS = __PARAMS__;
figma.skipInvisibleInstanceChildren = true;
const page = await figma.getNodeByIdAsync(PARAMS.pageId);
if (!page || page.type !== 'PAGE') throw new Error(`Page not found: ${PARAMS.pageId}`);
await page.loadAsync();
const screens = [];
for (const n of page.children) {
  if (n.type === 'FRAME') screens.push(n);
  else if (n.type === 'SECTION') for (const c of n.children || []) if (c.type === 'FRAME') screens.push(c);
}
const sample = screens.slice(0, PARAMS.sample || 12);
const sizes = {}, layout = {}, topChildren = {}, bottomChildren = {}, spacing = {}, padding = {}, radius = {};
const bump = (o, k) => { o[k] = (o[k] || 0) + 1; };
const structure = [];
for (const s of sample) {
  bump(sizes, `${Math.round(s.width)}x${Math.round(s.height)}`);
  bump(layout, s.layoutMode || 'NONE');
  const kids = s.children || [];
  const labels = [];
  for (const k of kids.slice(0, 10)) labels.push(await label(k));
  if (kids[0]) bump(topChildren, labels[0]);
  if (kids.length > 1) bump(bottomChildren, await label(kids[kids.length - 1]));
  structure.push([s.name, labels]);
  walk(s, true);
}
return {
  kind: 'conventions',
  pageId: page.id,
  pageName: page.name,
  screensTotal: screens.length,
  screensSampled: sample.map((s) => [s.id, s.name]),
  sizes, layout, topChildren, bottomChildren, spacing, padding, radius,
  structure,
};

// Instances are counted as children but never entered: their layout belongs to the component.
// The screen's own spacing and padding count; its radius (device corners) does not.
function walk(n, isScreen) {
  if ('layoutMode' in n && n.layoutMode && n.layoutMode !== 'NONE') {
    if (n.itemSpacing) bump(spacing, n.itemSpacing);
    for (const p of [n.paddingTop, n.paddingRight, n.paddingBottom, n.paddingLeft]) if (p) bump(padding, p);
  }
  if (!isScreen && typeof n.cornerRadius === 'number' && n.cornerRadius > 0) bump(radius, n.cornerRadius);
  for (const c of n.children || []) if (c.type !== 'INSTANCE') walk(c, false);
}

async function label(n) {
  if (n.type !== 'INSTANCE') return `${n.type}:${n.name}`;
  let main = null;
  try { main = await n.getMainComponentAsync(); } catch (e) { main = null; }
  // A variant's own name is "Prop=Value"; the set name is what identifies it.
  const name = main ? (main.parent && main.parent.type === 'COMPONENT_SET' ? main.parent.name : main.name) : n.name;
  return `INSTANCE:${name}`;
}
