'use strict';
const { hexToRgba, rgbToLab, deltaE2000 } = require('./color.js');

const TOLERANCE = { colorDeltaE: 3, exactDeltaE: 0.5, number: 2, textSize: 1 };
const round2 = (n) => Math.round(n * 100) / 100;

function matchColor(hex, candidates) {
  const target = hexToRgba(hex);
  const tLab = rgbToLab(target);
  const scored = candidates
    .map((c) => {
      const rgba = hexToRgba(c.hex);
      return { ...c, distance: round2(deltaE2000(tLab, rgbToLab(rgba))), alphaEqual: Math.abs(rgba.a - target.a) < 0.01 };
    })
    .sort((x, y) => x.distance - y.distance);
  const within = scored.filter((s) => s.alphaEqual && s.distance <= TOLERANCE.colorDeltaE);
  const best = within[0] || scored[0] || null;
  let verdict = 'ask';
  if (best && best.alphaEqual && best.distance <= TOLERANCE.exactDeltaE) verdict = 'exact';
  else if (best && best.alphaEqual && best.distance <= TOLERANCE.colorDeltaE) verdict = 'snap';
  return { verdict, best, alternatives: (within.length ? within : scored).slice(1, 4) };
}

// observed: values the file's screens already use (spec §6.4). When given, a snap must land on one of them.
function matchNumber(value, candidates, observed) {
  const scored = candidates
    .map((c) => ({ ...c, distance: Math.abs(c.value - value) }))
    .sort((a, b) => a.distance - b.distance);
  const best = scored[0] || null;
  const result = { verdict: 'ask', best, alternatives: scored.slice(1, 4) };
  if (best && best.distance === 0) result.verdict = 'exact';
  else if (best && best.distance <= TOLERANCE.number) {
    if (!observed || !observed.length || observed.indexOf(best.value) !== -1) result.verdict = 'snap';
    else result.reason = 'not on observed scale';
  }
  return result;
}

function lineHeightPx(lh, size) {
  if (lh === undefined || lh === null || lh === 'AUTO') return null;
  if (typeof lh === 'number') return lh;
  const m = String(lh).match(/^([\d.]+)(px|%)?$/);
  if (!m) return null;
  return m[2] === '%' ? (Number(m[1]) / 100) * size : Number(m[1]);
}

function lineHeightDistance(styleLh, specLh, size) {
  if (specLh === undefined || specLh === null) return 0;
  const a = lineHeightPx(styleLh, size);
  const b = lineHeightPx(specLh, size);
  if (a === null || b === null) return a === b ? 0 : 1000;
  return Math.abs(a - b);
}

function matchText(spec, styles) {
  const scored = styles
    .filter((s) => s.family === spec.family && s.style === spec.style)
    .map((s) => ({ ...s, distance: Math.abs(s.size - spec.size), lhDistance: lineHeightDistance(s.lineHeight, spec.lineHeight, s.size) }))
    .sort((a, b) => a.distance - b.distance || a.lhDistance - b.lhDistance);
  const best = scored[0] || null;
  let verdict = 'ask';
  if (best && best.distance === 0 && best.lhDistance === 0) verdict = 'exact';
  else if (best && best.distance <= TOLERANCE.textSize) verdict = 'snap';
  return { verdict, best, alternatives: scored.slice(1, 4) };
}
if (typeof module !== 'undefined') module.exports = { TOLERANCE, matchColor, matchNumber, matchText, lineHeightPx };
