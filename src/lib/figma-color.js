'use strict';
function rgbaToHex({ r, g, b, a = 1 }) {
  const p = (v) => Math.round(v).toString(16).padStart(2, '0').toUpperCase();
  return '#' + p(r) + p(g) + p(b) + (a < 1 ? p(a * 255) : '');
}

function figmaToHex({ r, g, b, a = 1 }) {
  return rgbaToHex({ r: r * 255, g: g * 255, b: b * 255, a });
}
if (typeof module !== 'undefined') module.exports = { rgbaToHex, figmaToHex };
