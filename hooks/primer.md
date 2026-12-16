<design-pragmatizer>
design-pragmatizer is installed. It keeps Figma work on the file's own design system.

Before any `use_figma` call that creates or modifies nodes in a Figma design file (not FigJam or Slides), and whenever the user asks to make Figma match code, a repo, a running app or production, invoke the Skill `design-pragmatizer:start` first.

It does not change how you discuss design ideas with the user. It governs how things get built in Figma: reuse the file's variables, styles, components and conventions, and lint before claiming done.
</design-pragmatizer>
