# SwiftUI

## Where tokens live
- `Assets.xcassets/**/*.colorset/Contents.json`: per appearance (`luminosity: dark`) components as 0–1 floats, 0–255 ints, or `0xRR` hex strings
- `extension Color { static let … }`, `extension Font { static let … }`, `enum Spacing { static let … }`
- Custom `ShapeStyle` / `ViewModifier` tokens (`.cardStyle()`)

## Value conversion
- Points = Figma px at 1×
- `.padding(16)`, `.padding(.horizontal, 16)`, `VStack(spacing: 12)` → padding and gap
- `.cornerRadius(12)` / `RoundedRectangle(cornerRadius: 12)` → radius
- `Font.system(size: 17, weight: .semibold)` → size 17, Semi Bold. Dynamic Type styles (`.body` = 17pt, `.headline` = 17pt semibold, `.caption` = 12pt) map to the file's text styles by name when present.

## Finding screens
- `NavigationStack` / `NavigationLink(destination:)`, `TabView`, `.sheet`, files named `*View.swift` / `*Screen.swift`

## Shared views → Figma components
- `Views/Components/`, `DesignSystem/`. Init params and enums map onto variant props.

## States
- `#Preview` / `PreviewProvider` blocks often enumerate states. Also `@State var isLoading`, `if items.isEmpty`, `.redacted(reason: .placeholder)`.
