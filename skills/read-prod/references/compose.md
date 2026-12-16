# Jetpack Compose

## Where tokens live
- `ui/theme/Color.kt`, `Theme.kt` (`lightColorScheme(...)` / `darkColorScheme(...)`), `Type.kt` (`Typography(...)`), `Shape.kt`
- Custom tokens via `staticCompositionLocalOf` (`LocalSpacing`, `LocalAppColors`)

## Value conversion
- `Color(0xFF3A3A3A)` → `#3A3A3A` (ARGB, same as Flutter)
- `dp` = Figma px at 1×; `sp` = text px
- `Modifier.padding(16.dp)`, `Arrangement.spacedBy(12.dp)` → padding and gap
- `RoundedCornerShape(12.dp)` → radius
- `FontWeight.SemiBold` → Semi Bold; `TextStyle(lineHeight = 24.sp)`

## Finding screens
- `NavHost { composable("route") { … } }`, files `*Screen.kt`; `Scaffold(topBar=, bottomBar=)` gives the scaffolding

## Shared composables → Figma components
- `ui/components/`, `designsystem/`. Parameters and enums map onto variant props.

## States
- `@Preview` functions (often one per state), `UiState` sealed classes (`Loading`, `Success`, `Error`, `Empty`)
