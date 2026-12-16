---
name: start
description: Use before any Figma write (a use_figma call that creates or modifies nodes) and whenever the user asks to design something in Figma or to make Figma reflect code, a repo, a running app or production. Routes the work through audit, prod reading, building, lint and report so it reuses the file's variables, text styles, components and screen conventions. Not for FigJam, Slides, or creating the design system itself.
---

# Using design-pragmatizer

Everything built in Figma must come from the file's own design system. This skill decides which steps apply and makes sure none are skipped.

## What this plugin does NOT change

The conversation about *what* to design (intent, ideas, layout options, critique) stays exactly as it would be without this plugin. Do not add creative questions, options or process. This plugin only governs *how* things get built in Figma.

The only design-system questions this plugin may add (clarifying an unclear sync scope is part of the request, not one of these):
1. A value has no matching token (snap, create a token, or hardcode as an exception?)
2. Prod has a widget with no component (build a component?)
3. An existing screen changed (edit in place, or new frame beside it?)
4. A detached instance differs from its component (intentional edge case?)
5. Which code states (empty, loading, error…) to put in Figma, if the user didn't say

## Preconditions (check first)

- **Figma MCP:** `use_figma` and `get_screenshot` must be available. If they're deferred, load them with one `ToolSearch` call that names `use_figma`, `get_screenshot` and `search_design_system` (the audit needs it). If the server isn't connected, stop and tell the user. Never build blind.
- **Official Figma skills:** load `figma:figma-use` before every `use_figma` call. Load `figma:figma-generate-design` before visible changes and `figma:figma-generate-library` before creating components. If these skills don't exist, tell the user to run `/plugin install figma@claude-plugins-official` and stop.
- **CLI:** `dp` means `node <plugin-root>/scripts/dp.js`. `<plugin-root>` is two directories above this skill's base directory.

## Choose the flow

| Request | Flow |
|---|---|
| Design or change something in Figma | `audit` → `build` → `lint` → `report` |
| Make Figma match code, a repo, a running app or prod | `audit` → `read-prod` → `build` → `lint` → `report` |
| Read-only (inspect, screenshot, explain) | None of this applies |
| FigJam, Slides, or building the design system itself (tokens/styles/components as the deliverable) | None of this applies |

Invoke each skill with the Skill tool when you reach that step (`design-pragmatizer:<name>`). Each one hands you the input for the next.

## Verbosity

Work quietly. The audit, lint and checks are tool calls whose output is your evidence. Don't paste inventories or checklists into chat. The user sees questions only when there's a real decision to make, plus the final report.

## Red flags

| Thought | Reality |
|---|---|
| "Tiny change, skip the audit" | The fingerprint is one call and the cache makes it cheap. Audit. |
| "I'll apply text styles in a second pass" | Same-pass rule: a node gets all its bindings in the call that creates it. |
| "No token matches, I'll hardcode it" | Run `dp match`. Snap within tolerance, otherwise ask. |
| "A quick frame is faster than finding the component" | Component first. Raw frames matching a component fail lint. |
| "The screenshot looks right, so I'm done" | Done means a passing lint result, then a screenshot, then the report. |
| "The user is in a hurry, I'll skip lint" | Lint is one call. Skipping it is how text styles got lost before. |
