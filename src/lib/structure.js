'use strict';
function childSignature(n) {
  const type = n.type === 'COMPONENT' ? 'FRAME' : n.type;
  const kids = n.children || [];
  const inner = kids.length && n.type !== 'INSTANCE' ? `(${kids.map(childSignature).join(',')})` : '';
  return `${type}:${n.name}${inner}`;
}

function structureSignature(node) {
  return (node.children || []).map(childSignature).join(',');
}
if (typeof module !== 'undefined') module.exports = { structureSignature };
