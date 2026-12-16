# React / Tailwind / CSS variables

## Where tokens live
- Tailwind v3: `tailwind.config.{js,ts}` → `theme` / `theme.extend` (colors, spacing, borderRadius, fontSize, boxShadow)
- Tailwind v4: `@theme { --color-*: …; --spacing: …; }` in the main CSS file
- CSS custom properties: `:root { --… }` and `[data-theme=dark]` / `.dark { --… }` in `globals.css`, `tokens.css`
- Design-token packages: `tokens.json`, Style Dictionary output, `@org/design-tokens`

## Value conversion
- Tailwind spacing: `p-4` = 1rem = 16px (default scale 0.25rem per step); v4 uses `--spacing` × n
- `text-sm` = 14px/20px, `text-base` = 16px/24px (check the config for overrides)
- `rounded-lg` = 8px (default), `rounded-xl` = 12px
- `hsl(var(--primary))`, `oklch(...)`, `rgb(...)` → convert to hex before `dp match`
- `rem` × 16 = px unless the root font size is changed

## Finding screens
- Next.js app router: `app/**/page.tsx`; pages router: `pages/**/*.tsx`
- React Router: `createBrowserRouter([...])` / `<Route path=…>`
- Layout wrappers (`layout.tsx`, `<AppShell>`) give the scaffolding

## Shared components → Figma components
- `components/ui/*` (shadcn), `src/components/**`. `cva()` variants map onto Figma variant props.

## States
- `isLoading` / `isPending` / `error` from React Query or SWR, `<Suspense fallback>`, empty-array branches, `disabled` props
