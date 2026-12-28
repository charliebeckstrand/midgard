---
paths:
  - "packages/ui/src/{components,core,hooks,layouts,modules,plot,primitives,providers,recipes,server,structure,utilities}/**"
  - "apps/*/{app,src}/**"
  - "packages/shared/src/**"
  - "**/*.css"
---

## 5. Styling

The clauses for the source of `ui` only are in [`ui.md`](ui.md).
The clauses for the apps, `shared`, and the docs app only are in [`apps.md`](apps.md).

5.1 Tailwind v4 utilities, composed with `cn()` from `ui/core`.
Do not write `@apply` or `@utility`; a custom utility comes from a Tailwind plugin in `core/`.

5.2 Visual variants come from a component's recipe, consumed through its props.

5.3 Spacing, sizing, and color use the named scale and palette tokens, not magic pixel or hex values (`no-inline-spacing-calc`, `no-renamed-spacing-utility`).

5.13 An icon comes from `lucide-react` by its current name.
In `ui`, an icon goes through `Glyph` or `Icon` and its name goes in `GlyphIconName`, so an app can replace it.
Each action has one icon: `Pencil` to edit, `Trash` to delete, and `Settings` for settings.
`glyph-boundary.test.ts`, `icon-name-boundary.test.ts`, and `panel-close-boundary.test.ts` hold the rules.

5.14 An element that rests in view does not fade its opacity, because WebKit can move it by a device pixel (`resting-fade-boundary.test.ts`).

5.15 A component does not calculate contrast at run time to choose a color.
It takes a fixed look whose contrast holds for each input, and a test proves the ratio with the contrast utilities.

5.18 The icon of an icon button at the end of a row ends at the edge of the content.
Thus it is in line with a picture, a field, or the X close of a panel.
Give the button `variant="flush"`, whose padding takes no room, and put the `lg` gap between two of them.
The padding of each button goes into that gap, so the row also has `density-set-[0.5,1,1.5,2,2.5]/[--touch-target-gap-x]`.
A button inside a frame of its own, such as the affix of a field or a toolbar with a border, stays `bare` or `plain`.
Do not write a margin to line up one icon with another.
