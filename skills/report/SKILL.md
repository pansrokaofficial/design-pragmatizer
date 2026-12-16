---
name: report
description: Use as the final step of any design-pragmatizer flow, after lint and the screenshot check (also when lint is still blocked), to give the user the one compact report of what was reused, snapped, created, excepted and what drifted.
---

# Reporting

This is the only verbose output of the whole flow. Keep it compact, and leave out any line that has nothing to report.

```
Lint: <FAIL count> FAIL · <WARN count> WARN (<N> nodes checked, <E> excepted)
  WARN: <rule> - <path> (only if any)
Reused: <n> instances · <n> text styles · <n> variables (summed from the build scripts' returned counts; omit if not collected)
Snaps: <value> → <token> (Δ <distance>), …
Created: <tokens/components created, with who approved>
Exceptions: <node path> - <rule> - <reason>
Component candidates: <element> (×N, declined)
Drift: <prod things Figma couldn't express> · <legacy fixes applied in touched frames>
Visual check: <screenshots | browser | simulator | emulator | code-only>
```

Then link each touched frame (`https://www.figma.com/design/<fileKey>/?node-id=<id with : → ->`).

Never report success if the latest lint result wasn't `"pass": true`. In that case, report what's blocking instead.
