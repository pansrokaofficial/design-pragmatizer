'use strict';
// Stroke weights for the scaled-stroke and odd-stroke lint rules. rescale() and the Scale tool multiply
// stroke weights by the scale factor: a 2px icon stroke rescaled from 24 to 16 becomes 1.333px.
// resize() and size variants keep the designed weight.

const NO_SCALE_TOL = 0.02; // a size ratio within 2% of 1 is not a resize
const RATIO_TOL = 0.03; // a stroke ratio within 3% of the size ratio was scaled along with it
const GRID = 0.25;

// The size ratio a stroke weight was multiplied by along with its layer, or null.
// scales: the layer's size ratios to its main component, per axis.
function strokeScale(weight, refWeight, scales) {
  if (!(weight > 0) || !(refWeight > 0) || Math.abs(weight - refWeight) < 0.01) return null;
  const ratio = weight / refWeight;
  for (const s of scales || []) {
    if (!Number.isFinite(s) || s <= 0 || Math.abs(s - 1) <= NO_SCALE_TOL) continue;
    if (Math.abs(ratio - s) <= RATIO_TOL * s) return s;
  }
  return null;
}

// Whether a weight is off the 0.25px grid by more than 0.01px, as scaled weights (1.333, 2.667) usually are.
function offGrid(weight) {
  if (!(weight > 0)) return false;
  return Math.abs(weight - Math.round(weight / GRID) * GRID) > 0.01;
}

if (typeof module !== 'undefined') module.exports = { strokeScale, offGrid };
