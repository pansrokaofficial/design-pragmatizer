'use strict';
// Geometry for the clipped-effect lint rule. Boxes are Figma Rects ({ x, y, width, height });
// extents are edges ({ left, top, right, bottom }) in the same absolute page coordinates.

// The area a node's visible drop shadows (glows included) and layer blurs paint into, or null if none
// reach past the node. Inner shadows and background blurs stay inside the node.
function effectExtent(box, effects) {
  let ext = null;
  for (const e of effects || []) {
    if (!e || e.visible === false) continue;
    let reach = 0;
    let ox = 0;
    let oy = 0;
    if (e.type === 'DROP_SHADOW') {
      reach = (e.radius || 0) + (e.spread || 0);
      ox = e.offset ? e.offset.x || 0 : 0;
      oy = e.offset ? e.offset.y || 0 : 0;
    } else if (e.type === 'LAYER_BLUR') {
      reach = e.radius || 0;
    } else {
      continue;
    }
    const r = {
      left: box.x + ox - reach, top: box.y + oy - reach,
      right: box.x + box.width + ox + reach, bottom: box.y + box.height + oy + reach,
    };
    ext = ext || { left: box.x, top: box.y, right: box.x + box.width, bottom: box.y + box.height };
    ext = {
      left: Math.min(ext.left, r.left), top: Math.min(ext.top, r.top),
      right: Math.max(ext.right, r.right), bottom: Math.max(ext.bottom, r.bottom),
    };
  }
  return ext;
}

// Pixels by which an extent sticks out of a clip box, per side; sides within `tol` are ignored. Null if none.
function overflow(ext, clip, tol) {
  const t = tol || 0;
  const sides = {
    left: clip.x - ext.left,
    top: clip.y - ext.top,
    right: ext.right - (clip.x + clip.width),
    bottom: ext.bottom - (clip.y + clip.height),
  };
  const out = {};
  for (const k of Object.keys(sides)) if (sides[k] > t) out[k] = Math.round(sides[k] * 10) / 10;
  return Object.keys(out).length ? out : null;
}

// Whether a node box lies inside a clip box, within `tol`.
function contains(clip, box, tol) {
  const t = tol || 0;
  return box.x >= clip.x - t && box.y >= clip.y - t
    && box.x + box.width <= clip.x + clip.width + t
    && box.y + box.height <= clip.y + clip.height + t;
}
if (typeof module !== 'undefined') module.exports = { effectExtent, overflow, contains };
