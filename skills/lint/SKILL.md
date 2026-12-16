---
name: lint
description: Use after building or modifying anything in Figma and before saying the work is done. Runs the bundled lint script on every touched frame; completion requires zero FAILs and zero unanswered ASKs, or user-approved exceptions.
---

# Linting Figma changes

## Run

1. `dp lint-params <fileKey> <rootNodeId> [<rootNodeId>…]` prints a JSON object.
2. Read [lint.js](scripts/lint.js), replace `__PARAMS__` with that JSON, and run it with `use_figma` (`skillNames: "figma-use"`). Group root IDs by page and run one lint call per page, in parallel in one message. In each, add `await figma.setCurrentPageAsync(await figma.getNodeByIdAsync("<pageId>"));` right after `const PARAMS` (have build scripts return the page ID with the root IDs). The gate needs every call to pass. To compare a detached copy with its library source, lint may import that library component into the file (once per component).

## Read the result

```json
{ "pass": false, "counts": {"FAIL": 2, "ASK": 1, "WARN": 3}, "excepted": 0, "nodesChecked": 84,
  "byRule": { "text-no-style": {"level": "FAIL", "count": 2, "items": [{"id": "…", "path": "Screen / Card / Title", "detail": "…"}]} } }
```

| Rule | Level | Fix |
|---|---|---|
| `unbound-paint` | FAIL | Bind to a variable or paint style (`dp match` if unsure) |
| `text-no-style` | FAIL | Apply the matching text style (`dp match … text`) |
| `detached-match` | FAIL | Replace with an instance of the component, plus overrides |
| `raw-match` | FAIL | Replace with an instance of the named component |
| `clipped-effect` | FAIL | A frame inside the screen clips a shadow, glow or layer blur; `detail` names it and how far the effect is cut. Set `clipsContent = false` on that frame (or give it room with padding). If the clip is deliberate (carousel, scroll area, media crop), ask. Yes → `dp exception <fileKey> add <id> clipped-effect <reason>`. |
| `scaled-stroke` | FAIL | A stroke inside an instance was scaled along with the instance (`rescale()` or the Scale tool), so the icon looks too thin or too heavy. `detail` gives the component's weight: set `strokeWeight` back to it. If the different weight is deliberate, ask. Yes → `dp exception <fileKey> add <id> scaled-stroke <reason>`. |
| `detached-diverged` | ASK | Ask whether it's an intentional edge case. Yes → `dp exception <fileKey> add <id> detached-diverged <reason>`. No → fix it. |
| `unbound-spacing` / `unbound-radius` / `unstyled-effect` | WARN | Bind if a token fits; otherwise list it in the report |
| `odd-stroke` | WARN | A stroke weight off the 0.25px grid (1.33, 2.67): usually a raw vector or a component's own layer that was scaled. Set it to the weight the icon set uses, or list it in the report |

Items are capped at 25 per rule, while `count` is exact. Fix in batches and re-run until `pass` is `true`.

## Gate

You may not say the work is done, finished, complete or ready until the **latest** lint run returned `"pass": true`. A hardcode the user explicitly approved is recorded with `dp exception … add <id> <rule> <reason>` so lint treats it as excepted.

Components are trusted: whatever an instance inherits unchanged from its main component is not checked. Lint checks only overrides: the fields overridden on the instance itself, and every layer inside it whose fills, strokes, stroke weight, styles, effects, spacing, radius or text was overridden. A layer whose only override is its stroke weight is checked for `scaled-stroke` alone. Fix a finding by fixing the override; don't detach instances or edit component internals to satisfy lint. The one exception is `clipped-effect`: an instance's own shadow is always checked, inherited or not, because the clip comes from the frames around it.

`clipped-effect` ignores clipping by a top-level frame (directly on a page or in a section), since that is the screen edge, and a node that itself sticks out of the clipping frame (content running past a carousel or scroll edge). A top-level component is not a screen: its clip shows up in every instance.

## Then verify visually

`get_screenshot` each touched frame. Compare it against the reference image from `read-prod`, if there is one. A layout or content mismatch → back to `build`, then lint again.
