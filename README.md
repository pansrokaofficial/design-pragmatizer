![Design Pragmatizer](docs/images/logo.png)

# Make Claude Code follow your design system in Figma.

A plugin that gets Claude to design with **your** components, colors and text styles, then check its own work.

![Two versions of a Trip summary screen in Figma, from a sample ferry app. Before: an outdated screen whose sidebar lists hex codes such as 0F2A36 and 102B38. After: the updated screen, whose sidebar lists named variables such as color/text/primary.](docs/images/before-after.png)

> 🧱 **You need a design system first.** At least the foundations: color variables, text styles and a few components.

## ✨ Two ways to use it

**It starts by itself.** No commands to learn, no special prompts. Ask Claude for Figma work the way you always do:

| Use it to | For example |
|---|---|
| 🎨 **Vibe design** | "Design an empty state for the Departures screen." |
| 🔄 **Bring prod to Figma** | "Bring the Trip summary screen from prod to Figma." |

Just add a link to your Figma file.

**Reads prod from:** Flutter · React with Tailwind · SwiftUI · Jetpack Compose · a running app · a URL · screenshots

## 🚀 Install

**You need:**
- A Figma design file that has your design system, or uses it as a library
- A Figma account that can edit that file
- [Claude Code](https://code.claude.com/docs) and Node 20 or newer

**1. Add Figma's official plugin** and connect your account:

```
/plugin install figma@claude-plugins-official
```

**2. Add design-pragmatizer:**

```
/plugin marketplace add pansrokaofficial/design-pragmatizer
/plugin install design-pragmatizer@design-pragmatizer
```

**3. Restart Claude Code.** That's it. From now on, the plugin steps in whenever you ask for Figma design work.

## ⚙️ How it works

| Step | What Claude does |
|---|---|
| **1. Learn** | Looks at what's in your design system |
| **2. Read** | Finds the screen in prod, if you're bringing one over |
| **3. Build** | Uses your components, colors and text styles |
| **4. Check** | Finds what doesn't follow your system, and fixes it |
| **5. Report** | Tells you what it used and what it changed |

## 🔍 What it fixes

- Colors that aren't from your design system
- Text without one of your text styles
- Look-alikes of a component you already have
- Shadows that get cut off
- Icon lines that got thinner or thicker when resized

Smaller things, like spacing with no variable, are listed in the report.

## 🙋 When it asks you

| Claude finds | You choose |
|---|---|
| A value that isn't in your system | Add it, use the closest one, or keep it as an exception |
| A screen that already exists | Change it, or build a new one next to it |
| Something that repeats but isn't a component | Make it a component, or leave it |
| A detached component that looks different | Keep it, or fix it |

It remembers the exceptions you approve.

## 🔒 Privacy

- **Your notes stay on your computer,** in `~/.design-pragmatizer`. No server, no analytics.
- **Claude and Figma still see your work,** as they do without the plugin.
- **What it runs:** a short note to Claude when a session starts, a small script on your computer, and scripts in your Figma file through Figma's plugin.
- **Claude may open or run your app** to take a screenshot of it.

## 💬 More

[Report a problem](https://github.com/pansrokaofficial/design-pragmatizer/issues) · [Security](SECURITY.md) · [MIT license](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
