# Matching rules

| Kind | Exact | Snap | Ask |
|---|---|---|---|
| Color | ΔE2000 ≤ 0.5 and same alpha | ΔE2000 ≤ 3 and same alpha | anything else, including any alpha difference |
| Spacing / radius | equal | within ±2px of a scoped variable whose value is on the observed scale | further away, or off the observed scale (`reason: "not on observed scale"`) |
| Text | same family + style, same size and line height | same family + style, size ±1 | different family or weight, or size off by more than 1 |

`dp match` covers local variables and local paint/text styles only; library tokens are found with `search_design_system`.

Check each kind on its own. If the file has no FLOAT variables scoped to `GAP` / `ALL_SCOPES`, don't run `dp match spacing` and don't ask: use the conventions value unbound. If it has none scoped to `CORNER_RADIUS` / `ALL_SCOPES`, do the same for `dp match radius`.

Tolerances live in `src/lib/match.js` (`TOLERANCE`). Spacing uses FLOAT variables scoped `GAP` or `ALL_SCOPES`. Radius uses `CORNER_RADIUS` or `ALL_SCOPES`.

When conventions have been audited, the observed scale is every spacing and padding value (for spacing) or radius value (for radius) seen on the sampled screens. A snap must also land on that scale; otherwise `dp match` asks. With no conventions in the cache, any scoped variable within tolerance snaps.

## Modes

Colors are matched against each collection's default mode unless you pass `--mode <name>` (a collection without that mode falls back to its default). Aliases are resolved per mode inside Figma, so an alias's value is the one its target has in the same-named mode. When prod defines light and dark, match each value against its own mode.

## Conventions are not tokens

A spacing value seen in `conventions.md` but backed by no variable is a convention: follow it, but the value stays unbound. Lint reports that as a WARN only when spacing variables exist.

## Batching questions

Group `ask` results by type before asking, for example:

> 3 colors have no token: #3A3A3A (nearest color/text/secondary, ΔE 4.1), … Create tokens, hardcode as exceptions, or snap to the nearest?
