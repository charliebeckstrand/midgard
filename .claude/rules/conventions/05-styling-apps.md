---
paths:
  - "apps/*/{app,src}/**"
  - "packages/shared/src/**"
  - "packages/ui/src/docs/**"
---

## 5. Styling: apps, `shared`, and the docs app

5.4 An app renders a link with `Link` from `ui/link`, not with `next/link`.
`UIProvider` registers `next/link` under it, so client navigation stays.
Biome's `noRestrictedImports` holds the rule in `apps`.
An app renders an image with `next/image`, not with `<img>`.
Biome's `noImgElement` holds that rule outside `ui`.

5.6 An app, the docs app of `ui`, and `shared` write no `gap-*` or `space-*` class.
A layout with a gap is a structure unit (Flex, Stack, Columns, or Split), and its `gap` prop steps with density.
A class has the same length at each step.
`app-gap-boundary.test.ts` holds the rule.

5.7 In Places, an icon-only `Button` uses `variant="bare"`.
An `IconButton` there takes `variant="bare"` or no `variant`.
The [`require-bare-icon-button`](../../../.biome/plugins/require-bare-icon-button.grit) Biome plugin holds the rule.

5.12 In an app and in `shared`, muted text is `<Text tone="muted">`, with `as="span"` inside a line.
A part that is not text, such as an icon or the class of a component, takes the same rung: `text-zinc-500 dark:text-zinc-400`.
A part of ui keeps its own ink, such as the description of a list row, which sits on a hover wash.
No text is fainter than the muted rung.
The neutral palette is zinc, as in ui.
The [`no-faint-text-color`](../../../.biome/plugins/no-faint-text-color.grit) Biome plugin finds a lighter zinc rung in the light mode and a `gray` class.
