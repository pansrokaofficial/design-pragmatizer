---
name: build
description: Use after the audit, once per Figma build task (not per call), whenever you create or modify nodes in a Figma design file. Enforces component-first building, binds every fill, stroke and text node to the file's variables and styles in the same call, snaps or asks on unmatched values, and governs updates to existing screens.
---

# Building with the system

Load `figma:figma-use` before every `use_figma` call, plus `figma:figma-generate-design` for visible changes and `figma:figma-generate-library` for new components. They cover the API. This skill covers the rules. Mutating calls pass `skillNames: "figma-use,figma-generate-design"`.

Requires a fresh audit cache for this file. If you got here without running `audit`, run it first.

## Order of preference for every element

1. **An existing component instance** (local, or imported from a library by key). Set variants and properties; keep overrides minimal.
2. **A known composition** from `conventions.md`: frame size, top and bottom scaffolding instances, section stacking, spacing rhythm.
3. **A raw node with every property bound:**
   - fills and strokes → color variable (`setBoundVariableForPaint`) or paint style
   - text → `textStyleId` (and fills bound)
   - padding, gap and radius → spacing/radius variables when they exist (`setBoundVariable`)
   - effects → effect style when one exists
   - `createFrame()`, `createRectangle()` and `createText()` start with a default solid fill (white, grey, black). Handle it in the same call: bind it, or set `fills = []` on layout-only frames.

## Don't clip shadows

`createFrame()` and `createComponent()` start with `clipsContent = true`, which cuts off any shadow, glow or blur that reaches past the frame. In the same call that creates a frame or component, set `clipsContent = false`. Keep clipping on only where it is the point, and say so in a comment in the script:
- the top-level screen frame (the device viewport)
- scroll areas and carousels, where content runs past the edge
- image or media crops, and rounded-corner masks

When updating an existing screen, turning off a clip that cuts a shadow counts as bringing the frame up to the rules. Lint's `clipped-effect` catches what slips through.

## Keep stroke weights when resizing

`rescale()` (like the Scale tool, K) multiplies stroke weights by the scale factor. Shrink a 24px icon with a 2px stroke to 16px and the stroke becomes 1.33px, so it looks too thin; scale it up and it looks too heavy. The icon set's stroke weight stays the same at every size. To change the size of an icon, or of anything with strokes:
1. Use the component's size variant or size property, if it has one.
2. Otherwise `resize(w, h)`. It keeps stroke weights, and vectors constrained to `SCALE` (as icon glyphs usually are) resize with the frame.
3. If the glyph doesn't follow the frame, `rescale()`, then put the stroke weights back in the same call:
   ```js
   const stroked = [node].concat(node.findAll(() => true)).filter((n) => typeof n.strokeWeight === 'number' && n.strokes.some((p) => p.visible !== false));
   const weights = stroked.map((n) => n.strokeWeight);
   node.rescale(16 / node.width);
   stroked.forEach((n, i) => { n.strokeWeight = weights[i]; });
   ```

Never `rescale()` an icon, or a frame that contains icons or stroked shapes, without step 3. Inside a component this matters most, since the change reaches every instance. To fix a stroke that was already scaled, set it back to the main component's weight (lint's `scaled-stroke` detail gives it). Lint's `scaled-stroke` and `odd-stroke` catch what slips through.

## Same-pass rule

The `use_figma` call that creates a node sets **all** of its bindings. Never create text without setting `textStyleId` in the same script. Never leave "colors now, styles later".

Every build script returns the page ID and root node IDs it touched, plus counts of what it reused: `{ pageId, rootIds, instancesCreated, textStyled, variablesBound }` (instances created, text nodes given a `textStyleId`, properties bound to variables).

## Values with no exact token

Run `dp match <fileKey> color <hex> [--mode <mode>]`, `dp match <fileKey> spacing|radius <n>` or `dp match <fileKey> text --family … --style … --size … [--line-height …]`. See [matching.md](references/matching.md). `--style` is the font style as Figma spells it (`Semi Bold`), not a text-style name. Skip `dp match spacing` when the file has no FLOAT variables scoped to `GAP` / `ALL_SCOPES`, and `dp match radius` when it has none scoped to `CORNER_RADIUS` / `ALL_SCOPES`: use the conventions value unbound and don't ask.

`dp match` only knows the file's local variables and styles. If the file uses a library (fingerprint `counts.libraryCollection` > 0, or few local variables) and a value comes back `ask`, first call `search_design_system` for the value's role (e.g. "text secondary", "surface", "spacing 16"). Bind the library variable or style you find (`importVariableByKeyAsync` / `importStyleByKeyAsync`) before asking. Never create a local token that duplicates a library one.

Resolve values before the first write: list every color, spacing, radius and text value the build needs that isn't already a known token, run all `dp match` calls in one Bash command (one per line), and ask every `ask` in one message grouped by type. Then build, so each node is created with its final binding. Record hardcode answers with `dp exception` right after the node exists, using the ID the build script returned.

- `exact` → use it.
- `snap` → use `best`, and log `value → token (distance)` for the report.
- `ask` → collect these and ask **once per mismatch type**. Offer three choices: create a token, hardcode it as a logged exception (`dp exception <fileKey> add <nodeId> <rule> <reason>`: `unbound-paint` for colors, `text-no-style` for text; spacing and radius hardcodes are only WARNs and need no exception), or snap to `<nearest>` anyway.

If the user picks **create a token**, give it explicit scopes (figma-use Rule 16), then re-run `audit-variables` for that collection and ingest it so later `dp match` calls see it.

In a sync, append each snap you used and each answered `ask` to the repo mapping file (`<code token> → <figma name> | <figma id>`).

When several candidates are within tolerance, prefer the semantic token (e.g. `color/text/secondary`) over a primitive (`grey/800`), and the one whose scope fits the property.

## Missing components

If prod or the request needs an element that appears several times and has no component, say so: "X appears N times, there's no component." Then:
- **Approved:** build it with `figma:figma-generate-library` (variants, bound tokens, text styles), re-run the component audit for that page, and use instances.
- **Declined:** build a fully bound one-off and log it as a component candidate.

## Updating existing screens

1. Unless the user already said, ask: **edit in place** (keeps node IDs, prototype links and comments) or **new frame beside it** (named `<name> - <YYYY-MM-DD>`). In a sync, put a short diff first (prod spec vs current frame, 3–8 lines); in a design request, one line describing the change is enough.
2. Either way, bring the **whole touched frame** up to the rules: rebind legacy hardcoded values, swap raw copies of components for instances, add text styles.
3. **Detached instances:** a 1:1 match with its component → replace with an instance plus overrides. A structural difference → ask whether it's an intentional edge case. Yes → `dp exception <fileKey> add <nodeId> detached-diverged <reason>`. No → fix it.

## Placement

New screens go on the page and section where `conventions.md` shows similar screens, positioned clear of existing frames. If the user named a place, use that.

## Output for the next step

Keep, for linting and the report:
- the root node IDs of every created or touched frame
- the snap log
- created tokens and components
- exceptions added
- counts from each build script's return, next to the node IDs: instances created, text nodes given a `textStyleId`, properties bound to variables
- drift: things prod has that Figma can't express
