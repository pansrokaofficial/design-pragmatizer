const PARAMS = __PARAMS__;
const BUDGET = PARAMS.budgetBytes || 40000;
if (PARAMS.kind === 'TEXT') {
  return page('textStyles', await figma.getLocalTextStylesAsync(), (s) => [s.name, s.id, s.fontName.family, s.fontName.style, s.fontSize, fmtLineHeight(s.lineHeight), fmtLetterSpacing(s.letterSpacing)]);
}
if (PARAMS.kind === 'PAINT') {
  return page('paintStyles', await figma.getLocalPaintStylesAsync(), (s) => [s.name, s.id, summarizePaints(s.paints)]);
}
if (PARAMS.kind === 'EFFECT') {
  return page('effectStyles', await figma.getLocalEffectStylesAsync(), (s) => [s.name, s.id, summarizeEffects(s.effects)]);
}
throw new Error(`Unknown kind: ${PARAMS.kind} (expected TEXT, PAINT or EFFECT)`);

function page(kind, styles, toRow) {
  const offset = PARAMS.offset || 0;
  const rows = [];
  let bytes = 0;
  let i = offset;
  for (; i < styles.length; i++) {
    const row = toRow(styles[i]);
    const size = JSON.stringify(row).length;
    if (rows.length > 0 && bytes + size > BUDGET) break;
    rows.push(row);
    bytes += size;
  }
  return { kind, offset, next: i < styles.length ? i : null, rows };
}

function round(n) { return Math.round(n * 100) / 100; }
function fmtLineHeight(lh) {
  if (lh.unit === 'AUTO') return 'AUTO';
  return lh.unit === 'PIXELS' ? `${round(lh.value)}px` : `${round(lh.value)}%`;
}
function fmtLetterSpacing(ls) {
  return ls.unit === 'PIXELS' ? `${round(ls.value)}px` : `${round(ls.value)}%`;
}
function summarizePaints(paints) {
  return paints
    .map((p) => (p.type === 'SOLID' ? figmaToHex({ r: p.color.r, g: p.color.g, b: p.color.b, a: p.opacity === undefined ? 1 : p.opacity }) : p.type))
    .join(' + ');
}
function summarizeEffects(effects) {
  return effects
    .map((e) => [e.type, e.radius === undefined ? '' : e.radius, e.offset ? `${e.offset.x},${e.offset.y}` : '', e.color ? figmaToHex(e.color) : '']
      .filter((x) => x !== '')
      .join(' '))
    .join(' + ');
}
