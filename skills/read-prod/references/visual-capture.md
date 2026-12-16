# Visual capture ladder

Use the highest rung that works. **If a rung fails twice, drop to the next one and say so in the report.** Don't debug the user's build environment.

Save captures to the session scratchpad and record the method used.

## 1. User-provided screenshots
Use them as they are. Ask for them only if the user offered.

## 2. Live URL
- Chrome automation (`mcp__claude-in-chrome__*`): set the viewport to the conventions frame size, navigate, screenshot.
- Playwright, only if it's already installed (`npx --no-install playwright --version` succeeds; never download it):
  `npx --no-install playwright screenshot --viewport-size=390,844 <url> <out.png>`

## 3. Run the app

**Flutter, preferring web:**
```bash
flutter build web --release
```
Start `python3 -m http.server 8765 --bind 127.0.0.1 --directory build/web` with the Bash tool's `run_in_background`. Wait until `curl -sf http://127.0.0.1:8765 >/dev/null` succeeds, then:
```bash
npx --no-install playwright screenshot --viewport-size=390,844 "http://127.0.0.1:8765/#/<route>" shot.png
```
Without Playwright, screenshot that address with Chrome automation instead. Stop the server afterwards.

If the app needs a backend or auth to reach the screen, skip ahead.

**iOS simulator:**
```bash
xcrun simctl list devices booted     # need a booted device
flutter run -d <deviceId>             # or the Xcode scheme for native apps
xcrun simctl io booted screenshot shot.png
```
`flutter run` doesn't return: start it with `run_in_background`, wait for `Flutter run key commands` in its output, then capture.

**Android emulator:**
```bash
adb devices
flutter run -d <emulatorId>
adb exec-out screencap -p > shot.png
```
`flutter run` doesn't return: start it with `run_in_background`, wait for `Flutter run key commands` in its output, then capture.

**React / Next:** `npm run dev`, then rung 2 against `localhost`.

**SwiftUI / Compose:** build and run on a simulator or emulator as above (`xcodebuild` / `./gradlew installDebug`), then capture.

Navigating to a deep screen in a running app is often impossible without auth or data. Capture what you can reach and fall back for the rest.

## 4. Code only
No visual reference. The report must say `Visual check: code-only`.
