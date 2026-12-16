# Flutter

## Where tokens live
- `lib/**/theme*.dart`, `lib/**/app_theme.dart`: `ThemeData(...)`, `ColorScheme(...)`, `TextTheme(...)`
- Custom token classes: `AppColors`, `AppSpacing`, `AppRadius`, `AppTextStyles`, `*Tokens` (`grep -rn "static const" lib/ | grep -i "color\|spacing\|radius\|text"`)
- `ThemeExtension<T>` subclasses: semantic tokens read via `Theme.of(context).extension<T>()!`
- Generated code: `lib/gen/colors.gen.dart` (flutter_gen), `*.g.dart`

## Value conversion
- `Color(0xAARRGGBB)` → hex `#RRGGBB`, plus `AA` as alpha (`0xFF3A3A3A` → `#3A3A3A`; `0x803A3A3A` → `#3A3A3A80`)
- `Colors.black54` etc. → look up the Material constant (black54 = `#0000008A`)
- `.withOpacity(x)` / `.withValues(alpha: x)` → alpha `x`
- `EdgeInsets.all(16)`, `.symmetric(horizontal: 16, vertical: 8)`, `.fromLTRB(...)` → padding (logical px = Figma px)
- `SizedBox(height: 12)` between children of a `Column` → item spacing 12 when used consistently
- `BorderRadius.circular(12)` → radius 12
- `FontWeight.w400/500/600/700` → Figma style `Regular / Medium / Semi Bold / Bold` (verify names against the file's text styles)
- `TextStyle(height: 1.5, fontSize: 16)` → line height 24px; `letterSpacing` is in px

## Finding screens
- Routers: `GoRouter(routes: [...])`, `MaterialApp(routes: {...})`, `onGenerateRoute`, `auto_route` `@RoutePage()`
- Files: `lib/**/screens/*_screen.dart`, `*_page.dart`, `*_view.dart`
- `Scaffold(appBar: …, body: …, bottomNavigationBar: …)` maps directly onto the scaffolding in conventions.md

## Shared widgets → Figma components
- Look in `lib/**/widgets/`, `lib/**/components/`, `lib/ui/`
- Constructor params usually map onto variant props (`AppButton(variant: ButtonVariant.primary, size: ButtonSize.m)` → `Variant=Primary, Size=M`)

## States
- `FutureBuilder` / `StreamBuilder` (`ConnectionState.waiting`, `hasError`), Riverpod `AsyncValue.when(data:, loading:, error:)`, Bloc `BlocBuilder` state classes, `if (items.isEmpty)` branches
