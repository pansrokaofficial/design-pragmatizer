'use strict';
const RULES = {
  'unbound-paint': 'FAIL',
  'text-no-style': 'FAIL',
  'detached-match': 'FAIL',
  'raw-match': 'FAIL',
  'clipped-effect': 'FAIL',
  'scaled-stroke': 'FAIL',
  'detached-diverged': 'ASK',
  'unbound-spacing': 'WARN',
  'unbound-radius': 'WARN',
  'unstyled-effect': 'WARN',
  'odd-stroke': 'WARN',
};

function hasStyle(id) {
  return typeof id === 'string' && id.length > 0;
}

function paintBound(p) {
  if (p.type === 'SOLID') return !!(p.boundVariables && p.boundVariables.color);
  if (p.type && p.type.indexOf('GRADIENT') === 0) {
    return (p.gradientStops || []).every((st) => st.boundVariables && st.boundVariables.color);
  }
  return true;
}

function px2(n) {
  return String(Math.round(n * 100) / 100);
}

function evaluate(snapshots, ctx) {
  const c = ctx || {};
  const flags = c.flags || {};
  const limit = c.limit || 25;
  const excepted = new Set((c.exceptions || []).map((e) => `${e.nodeId}|${e.rule}`));
  const byRule = {};
  const counts = { FAIL: 0, ASK: 0, WARN: 0 };
  let exceptedCount = 0;
  const add = (rule, s, detail) => {
    if (excepted.has(`${s.id}|${rule}`) || excepted.has(`${s.id}|*`)) { exceptedCount++; return; }
    const level = RULES[rule];
    const r = (byRule[rule] = byRule[rule] || { level, count: 0, items: [] });
    r.count++;
    counts[level]++;
    if (r.items.length < limit) r.items.push({ id: s.id, path: s.path, detail });
  };
  for (const s of snapshots) {
    for (const p of s.paints || []) {
      const styled = p.prop === 'fill' ? s.fillStyle : s.strokeStyle;
      if (!p.bound && !styled) add('unbound-paint', s, `${p.prop} ${p.type}${p.value ? ` ${p.value}` : ''}`);
    }
    if (s.type === 'TEXT' && !(s.text && s.text.styled)) add('text-no-style', s, s.text && s.text.font ? `no textStyleId (${s.text.font})` : 'no textStyleId');
    if (s.detached) {
      if (s.detached.matches === true) add('detached-match', s, `detached from ${s.detached.componentId}`);
      else add('detached-diverged', s, s.detached.componentId ? `differs from ${s.detached.componentId}` : 'source component unavailable');
    }
    if (s.rawMatch) add('raw-match', s, `matches component ${s.rawMatch.componentName}`);
    if (s.clipped) {
      const sides = Object.keys(s.clipped.sides).map((k) => `${k} ${s.clipped.sides[k]}px`).join(', ');
      add('clipped-effect', s, `clipped by "${s.clipped.clipName}" (${s.clipped.clipId}): ${sides}`);
    }
    if (s.stroke && s.stroke.scale) {
      const w = px2(s.stroke.ref);
      add('scaled-stroke', s, `strokeWeight ${px2(s.stroke.weight)} is the component's ${w} scaled to ${Math.round(s.stroke.scale * 100)}% with the layer; set it back to ${w}`);
    } else if (s.stroke && s.stroke.odd) {
      add('odd-stroke', s, `strokeWeight ${px2(s.stroke.weight)} is off the 0.25px grid, likely scaled with the layer`);
    }
    if (flags.spacingVars && s.spacing && s.spacing.unbound.length) add('unbound-spacing', s, s.spacing.unbound.join(', '));
    if (flags.radiusVars && s.radius && s.radius.unbound) add('unbound-radius', s, s.radius.detail || 'cornerRadius');
    if (flags.effectStyles && s.effects && s.effects.present && !s.effects.styled) add('unstyled-effect', s, 'effects');
  }
  return { pass: counts.FAIL === 0 && counts.ASK === 0, counts, excepted: exceptedCount, nodesChecked: snapshots.length, byRule };
}
if (typeof module !== 'undefined') module.exports = { RULES, hasStyle, paintBound, evaluate };
