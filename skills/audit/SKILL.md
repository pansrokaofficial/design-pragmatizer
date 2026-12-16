---
name: audit
description: Use at the start of any Figma design or sync task, before building, to inventory the file's variables, text/paint/effect styles, components, library assets and screen conventions. Uses a fingerprint and a global per-file cache, so repeat sessions are cheap.
---

# Auditing a Figma file

No Figma writes happen until this skill has produced a fresh cache for the file.

`dp` = `node <plugin-root>/scripts/dp.js` (plugin root = two directories above this skill's base directory).

## Running a script

Every script in `scripts/` is a complete `use_figma` body. Read the file, replace the literal `__PARAMS__` with a JSON object, and pass the result as `code` to `use_figma` (with `skillNames: "figma-use"`). Then pipe the JSON it returns into `dp`:

```bash
dp ingest <fileKey> <<'JSON'
<paste the use_figma return value exactly>
JSON
```

## Steps

1. **File key.** From `figma.com/design/<fileKey>/…` (for a branch URL, `…/branch/<branchKey>/…`, use the branchKey).
2. **Fingerprint.** Run [fingerprint.js](scripts/fingerprint.js) with `{"fileKey":"<fileKey>"}`, then pipe the result to `dp fingerprint <fileKey> check`.
   - `fresh` → run only step 3.4 (library search) for element categories this task needs that `inventory.md` doesn't list yet, then go to step 4.
   - `stale` → run `dp reset <fileKey>`, then step 3.
3. **Full audit.** Make the independent `use_figma` calls in parallel, in one message. Then ingest the results one `dp ingest` at a time, never in parallel: each run rewrites `inventory.json`, and parallel runs silently drop data. Order: the collection list before any variables page; for every paged result, offset 0 first, then each next in order.
   1. [audit-variables.js](scripts/audit-variables.js) with `{}` → collection list. Then one call per collection with `{"collectionId":"…","offset":0}`. While `next` isn't null, call again with `"offset": next`.
   2. [audit-styles.js](scripts/audit-styles.js) three times: `{"kind":"TEXT","offset":0}`, `{"kind":"PAINT","offset":0}`, `{"kind":"EFFECT","offset":0}`. While `next` isn't null, call again with the same kind and `"offset": next`.
   3. [audit-components.js](scripts/audit-components.js) with `{}` → pages. Then one call per page with `{"pageId":"…"}`, following `next` the same way.
   4. **Libraries:** call `search_design_system` for the element categories this task needs (e.g. button, input, list item, nav bar, card). Ingest as `{"kind":"library","rows":[[name, key, type, libraryName], …]}`.
   5. **Conventions:** choose the 1–3 pages that hold product screens (most top-level frames at device sizes). Run [audit-conventions.js](scripts/audit-conventions.js) with `{"pageId":"…"}` for each and ingest. Then write `<cache-dir>/conventions.md` (`dp cache-dir <fileKey>`) using the template below.
   6. Pipe the fingerprint result to `dp fingerprint <fileKey> save`.
4. **Use the cache.** Don't load `inventory.md` whole. Grep it (e.g. `grep -i "surface" <cache-dir>/inventory.md`) whenever you need an asset. Read `conventions.md` in full; it's short.
5. **Repo mapping** (sync flow only). `dp mapping-path <fileKey> <repoDir>` gives the code↔Figma mapping file for this repo. Read it if it exists.

## conventions.md template

```markdown
# Conventions - <file name>
- Screen frames: <W×H most common> (<device>), <layout mode>
- Top of screen: <instance name, e.g. Status Bar>; bottom: <e.g. Tab Bar / Home Indicator>
- Section stacking: <e.g. Header → Content (vertical auto-layout) → CTA>
- Spacing rhythm: <values seen, most common first> (map to spacing variables where they exist)
- Padding: <values>; radius: <values>
- Screens live on page "<page>", grouped in sections by flow: <yes/no>
```

## Large files

If the fingerprint's `counts` add up to more than ~1500 (variables + styles + components + component sets), you may hand steps 3–6 to whatever helper agent mechanism this environment provides, giving it this skill's path and the fileKey. Afterwards, work only from greps of the cache.

## Failures

- `use_figma` unavailable, or access denied → stop and tell the user. Never build without an audit.
- `dp` reports a corrupt cache, or an ingest error → `dp reset <fileKey>` and run the full audit again. Except: if `dp` says `exceptions.json` is corrupt, fix that file by hand as the message says. An `Ingest collections before variables` error only means order: ingest the collection list, then retry.
