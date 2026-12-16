---
name: read-prod
description: Use when Figma must reflect production - a repo, a running app, a URL or screenshots - after the audit and before building. Turns the screens or flows the user named into per-screen specs (structure, components, tokens, copy, states, reference image) mapped onto the Figma file's assets.
---

# Reading prod

## Scope

Read only the screens and flows the user named. Don't scan the whole app unless asked. If the scope is unclear, ask which screens or flows, once.

## From a repo

1. **Detect the framework** and load its reference:

   | Marker | Reference |
   |---|---|
   | `pubspec.yaml` | [flutter.md](references/flutter.md) |
   | `package.json` + Tailwind or CSS vars | [react-tailwind.md](references/react-tailwind.md) |
   | `*.xcodeproj` / `Package.swift` with SwiftUI | [swiftui.md](references/swiftui.md) |
   | `build.gradle(.kts)` with Compose | [compose.md](references/compose.md) |

   Anything else: apply the same three steps by analogy.
2. **Tokens.** Find the theme sources the reference lists. For each code token used by the in-scope screens:
   - Look it up in the repo mapping (`dp mapping-path <fileKey> <repoDir>`).
   - Not mapped → resolve its literal value and run `dp match <fileKey> color|spacing|radius|text …`. An `exact` result becomes a new mapping line. `snap` or `ask` is handled by `build`. Semantic tokens often alias primitives with the same value, so check `alternatives` too: when several are exact, map to the one whose name matches the code token's role (`textSecondary` → `color/text/secondary`), not the primitive.
   - Append confirmed pairs to the mapping file, one per line: `<code token> → <figma name> | <figma id>`.
3. **Screens.** Find each screen's route or entry and trace it into an outline: sections → widgets/components → props → token refs → copy. Shared app widgets map to Figma components by name, structure and props (grep `inventory.md`).
4. **States.** List the code-level states (empty, loading, error, disabled, etc.). Ask which to render unless the user already said.

## Visual reference

Get the best reference available by following [visual-capture.md](references/visual-capture.md). Record which method succeeded. It goes in the report.

## Output: one spec per screen (keep it in your working notes, not in chat)

```
Screen: <name>   Route/entry: <file:line>   Reference: <image path | none>
Frame: <W×H from conventions>
Sections:
  1. <Section> - component <Figma name|id> (variant props) | or raw: <layout>, gap <token>, padding <token>
     - Text "<copy>" → text style <name>, color <token>
     - …
States to render: <list>
Unmapped values: <value → dp match verdict>
```
