---
paths:
  - "packages/ui/src/{components,core,hooks,layouts,modules,primitives,providers,recipes,server,structure,utilities}/**"
  - "apps/*/{app,src}/**"
  - "packages/shared/src/**"
  - "**/*.css"
---

## 5. Styling

The clauses for the source of `ui` only are in [`05-styling-ui.md`](05-styling-ui.md).
The clauses for the apps, `shared`, and the docs app only are in [`05-styling-apps.md`](05-styling-apps.md).

5.1 Tailwind v4 utilities, composed with `cn()` via `ui/core` (clsx + tailwind-merge).
Do not write `@apply` or `@utility` in a stylesheet.
A custom utility comes from a Tailwind plugin in `core/`, as the density and the touch gap utilities do.

5.2 Visual variants come from a component's recipe, consumed through its props.

5.3 Spacing, sizing, and color use the named scale and palette tokens, not magic pixel or hex values.
The ring-compensated formula `calc(--spacing(v)-1px)` has one home, the ring utilities in `core/density/utilities.ts`.
A class reaches it through `p-ring-*` and its relatives.
The [`no-inline-spacing-calc`](../../../.biome/plugins/no-inline-spacing-calc.grit) Biome plugin holds the rule in `ui`.
A class in the shape `p-{ma}`, `m-{ma}`, or `gap-{ma}`, such as `p-md`, is not a Tailwind utility.
Map each stop of the spacing scale (`Ma`) to a native class (`p-3`, `gap-2`) through a static `Record<Ma, string>`.
The [`no-renamed-spacing-utility`](../../../.biome/plugins/no-renamed-spacing-utility.grit) Biome plugin holds the rule in `ui`.

5.13 An icon comes from `lucide-react` by its own name, the name that the site of lucide shows, not an old name such as `AlertTriangle`.
The `Icon` form of a name, such as `MapIcon`, is correct only where the own name hides a global, such as `Map`.
In `ui`, a file gives the icon to `Glyph` (`<Glyph icon={X} />`) or to `Icon`, and never renders it as a tag.
An app can replace each icon of `ui` through `<UIProvider icons>`.
Thus add the name of a new icon of `ui` to `GlyphIconName` in `primitives/glyph/types.ts`.
The apps and the docs render the icon as a tag.
Each action has one icon: `Pencil` to edit, `Trash` to delete, and `Settings` for settings.
The X close of a panel header comes from its `closable` prop.
`glyph-boundary.test.ts`, `icon-name-boundary.test.ts`, and `panel-close-boundary.test.ts` hold the rules.

5.14 An element that rests in view does not fade its opacity, because WebKit can move it by a device pixel during the fade.
A state change on a resting element, such as a disabled dim, takes effect at once (`hannou.disabled`).
A part that eases in or out can fade its opacity, such as a veil that shows on a hover.
Do not add `will-change` to a resting element to keep a fade.
An opacity that a gesture sets on each frame is not a transition, so its layer can take `will-change`.
An example is the swipe-to-close dim of `Lightbox`.
`resting-fade-boundary.test.ts` holds the rule in `ui`.
It lists each file whose opacity transition is on a part that eases in or out, with the reason.

5.15 A component does not calculate contrast at run time to choose a color.
It takes a fixed look whose contrast holds for each input, such as a white mark with a black outline.
A test proves the ratio with the contrast utilities, such as `contrastRatio`, `readableInk`, and `WCAG_NON_TEXT` (#4265).
