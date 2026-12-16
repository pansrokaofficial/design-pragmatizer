'use strict';
function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

function fingerprintOf(entries) {
  const lines = entries.map((e) => `${e.kind}|${e.id}|${e.name}${e.digest === undefined ? '' : `|${e.digest}`}`).sort();
  const counts = {};
  for (const e of entries) counts[e.kind] = (counts[e.kind] || 0) + 1;
  return { hash: fnv1a(lines.join('\n')), counts };
}
if (typeof module !== 'undefined') module.exports = { fnv1a, fingerprintOf };
