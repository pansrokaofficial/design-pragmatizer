const PARAMS = __PARAMS__;
const BUDGET = PARAMS.budgetBytes || 40000;
if (!PARAMS.pageId) {
  return { kind: 'pages', rows: figma.root.children.map((p) => [p.id, p.name]) };
}
const page = await figma.getNodeByIdAsync(PARAMS.pageId);
if (!page || page.type !== 'PAGE') throw new Error(`Page not found: ${PARAMS.pageId}`);
await page.loadAsync();
const all = page
  .findAllWithCriteria({ types: ['COMPONENT_SET', 'COMPONENT'] })
  .filter((n) => !(n.type === 'COMPONENT' && n.parent && n.parent.type === 'COMPONENT_SET'));
const offset = PARAMS.offset || 0;
const rows = [];
let bytes = 0;
let i = offset;
for (; i < all.length; i++) {
  const n = all[i];
  const row = [n.name, n.key, n.id, n.type === 'COMPONENT_SET' ? 'set' : 'component', n.type === 'COMPONENT_SET' ? variantProps(n) : ''];
  const size = JSON.stringify(row).length;
  if (rows.length > 0 && bytes + size > BUDGET) break;
  rows.push(row);
  bytes += size;
}
return { kind: 'components', pageId: page.id, pageName: page.name, offset, next: i < all.length ? i : null, rows };

function variantProps(set) {
  const props = {};
  for (const child of set.children || []) {
    for (const pair of child.name.split(',')) {
      const [k, v] = pair.split('=').map((s) => (s === undefined ? s : s.trim()));
      if (!k || v === undefined) continue;
      if (!props[k]) props[k] = [];
      if (props[k].indexOf(v) === -1) props[k].push(v);
    }
  }
  return Object.keys(props).map((k) => `${k}=${props[k].join('|')}`).join('; ');
}
