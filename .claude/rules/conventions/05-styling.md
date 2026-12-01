---
paths:
  - "packages/ui/src/{components,core,hooks,layouts,modules,primitives,providers,recipes,server,structure,utilities}/**"
  - "apps/*/{app,src}/**"
  - "packages/shared/src/**"
  - "**/*.css"
---

## 5. Styling

This file is §5 of [CONVENTIONS.md](../../../CONVENTIONS.md). Keep the number of each clause, because other files cite it.

5.1 Tailwind v4 utilities, composed with `cn()` via `ui/core` (clsx + tailwind-merge). Do not write `@apply` or `@utility` in a stylesheet. A custom utility comes from a Tailwind plugin in `core/`, as the density and the touch gap utilities do.

5.2 Visual variants come from a component's recipe, consumed through its props.

5.3 Spacing, sizing, and color use the named scale and palette tokens, not magic pixel or hex values. The ring-compensated formula `calc(--spacing(v)-1px)` has one home, the ring utilities in `core/density/utilities.ts`. A class reaches it through `p-ring-*` and its relatives. The [`no-inline-spacing-calc`](../../../.biome/plugins/no-inline-spacing-calc.grit) Biome plugin holds the rule in `ui`. A class in the shape `p-{ma}`, `m-{ma}`, or `gap-{ma}`, such as `p-md`, is not a Tailwind utility. Map each stop of the spacing scale (`Ma`) to a native class (`p-3`, `gap-2`) through a static `Record<Ma, string>`. The [`no-renamed-spacing-utility`](../../../.biome/plugins/no-renamed-spacing-utility.grit) Biome plugin holds the rule in `ui`.

5.4 An app renders a link with `Link` from `ui/link`, not with `next/link`. `UIProvider` registers `next/link` under it, so client navigation stays. Biome's `noRestrictedImports` holds the rule in `apps`. An app renders an image with `next/image`, not with `<img>`. Biome's `noImgElement` holds that rule outside `ui`.

5.5 In `ui`, a ramp is the one place that writes a value for each density step, for example `density-p-[1,2,3,4,5]`. A ramp has five values, from `xs` to `xl`, and it lives in `recipes/kiso/dan/`. `src/core/density/geometry.ts` gives the formula of each ramp. A kata makes the size scale of its component from its ramps with `defineScale`, and exports it. The component types its `size` prop with `ScaleStep`, and its skeleton takes the same scale. A JS reader resolves its step with `useDensityStep`, and reads a value at the step with `rampValue` or `geometry.ts`. Do not pick or clamp a step by hand. `density-geometry.test.ts`, `size-scale-boundary.test.ts`, and `browser/geometry/size-steps.test.tsx` hold the rule.

5.6 An app, the docs app of `ui`, and `shared` write no `gap-*` or `space-*` class. A layout with a gap is a structure unit (Flex, Stack, Columns, or Split), and its `gap` prop steps with density. A class has the same length at each step. `app-gap-boundary.test.ts` holds the rule.

5.7 In Places, an icon-only `Button` uses `variant="bare"`, so each icon button of the app has the same look. An `IconButton` there takes `variant="bare"` or no `variant`. The [`require-bare-icon-button`](../../../.biome/plugins/require-bare-icon-button.grit) Biome plugin holds the rule.

An icon-only control in `ui` is an `IconButton`. A `pressed`, `defaultPressed`, or `onPressedChange` prop makes it a toggle, which sets `aria-pressed`. Without one of them, it is an action, such as Close or Remove, and it sets no `aria-pressed`. A toggle keeps one accessible name, and `aria-pressed` gives its state.

5.8 In `ui`, a class on the inline axis uses a logical side, not a physical side. Examples are `ms-`, `pe-`, `start-`, `border-s`, `rounded-e`, and `text-start`. A class string with an `rtl:` sibling states each direction itself. A site that is physical on purpose carries a suppression with its reason. The [`no-physical-side`](../../../.biome/plugins/no-physical-side.grit) Biome plugin holds the rule.

5.9 In `ui`, a component whose layout changes at a viewport breakpoint takes that axis as a `Responsive<T>` prop, as the structure units do. Its default names size classes through `adaptive`, such as `adaptive({ compact: 'vertical', medium: 'horizontal' })`, and never a breakpoint. `SIZE_CLASSES` in `utilities/responsive.ts` ties `compact` to the base, `medium` to `sm`, and `expanded` to `lg`. The kata writes the unprefixed classes of each value once, in a table: a responsive axis in a unit, or `resolveVariant` outside one. Each value of a table, and each compound rule that reads the axis, writes the same properties on the same selectors. A JS reader that must agree with the layout reads the prop with `useResponsiveValue`. Each class in `ui` is mobile-first, so do not write a viewport `max-*:` prefix. A container query, such as `@max-sm/name:`, stays legal. `responsive-variants.test.ts` and `mobile-first-boundary.test.ts` hold the rules.

5.10 In `ui`, a part that shows a state or an edge only with a background or a box-shadow keeps a paint under forced colors. Kiso owns each ring, so a kata, a component, or a module writes no ring width with no gate. It takes an edge from `sen.ring` (`default`, `inset`, or `line[width]`) and a focus ring from `sen.focus`. A row whose control has the focus takes `sen.focus.within`. A gap around an element, such as the gap of an Avatar group, is an outline, not a ring. A part that has no ring takes one entry of `sen.forced`. A fill or a bar that shows a value or a selection takes `mark`. A grip or a bar that the reader sees only as its background takes `shape`. A surface or a track takes `outline`. A ring behind another gate, such as `data-active`, writes the four outline classes behind that gate. A fallback writes `outline-solid`, not a bare `outline`. Only an invalid ring keeps a mark under forced colors (`forced.invalid`). `forced-colors-boundary.test.ts`, `recipes/forced-colors.test.ts`, and `browser/forced/forced-colors-indicators.test.tsx` hold the rule. A browser case of forced colors goes in `browser/forced/`, and does not emulate forced colors.

5.11 In `ui`, a panel that swaps or opens in place does not change the width of its host. Examples are the panels of Accordion, Collapse, `CurrentContents`, and Stepper. Each such panel takes `contain-inline-size`, so the host width comes from the host and not from the panel. A new surface of this kind does the same. `panel-width.test.tsx` in the browser suite holds the rule.

5.12 In an app and in `shared`, muted text is `<Text tone="muted">`, with `as="span"` inside a line. A part that is not text, such as an icon or the class of a component, takes the same rung: `text-zinc-500 dark:text-zinc-400`. A part of ui keeps its own ink, such as the description of a list row, which sits on a hover wash. No text is fainter than the muted rung, because the muted rung is the lightest ink that keeps the AA contrast on the page surface. The neutral palette is zinc, as in ui. The [`no-faint-text-color`](../../../.biome/plugins/no-faint-text-color.grit) Biome plugin finds a lighter zinc rung in the light mode and a `gray` class.

5.13 An icon comes from `lucide-react` by its own name, the name that the site of lucide shows, not an old name such as `AlertTriangle`. The `Icon` form of a name, such as `MapIcon`, is correct only where the own name hides a global, such as `Map`. In `ui`, a file gives the icon to `Glyph` (`<Glyph icon={X} />`) or to `Icon`, and never renders it as a tag. An app can replace each icon of `ui` through `<UIProvider icons>`. Thus add the name of a new icon of `ui` to `GlyphIconName` in `primitives/glyph/types.ts`. The apps and the docs render the icon as a tag. Each action has one icon: `Pencil` to edit, `Trash` to delete, and `Settings` for settings. The X close of a panel header comes from its `closable` prop. `glyph-boundary.test.ts`, `icon-name-boundary.test.ts`, and `panel-close-boundary.test.ts` hold the rules.

5.14 An element that rests in view does not fade its opacity, because WebKit can move it by a device pixel during the fade. A state change on a resting element, such as a disabled dim, takes effect at once (`hannou.disabled`). A part that must ease in or out changes its scale or its color, not its opacity. Do not use `will-change` to keep a fade on one layer (#4273). `resting-fade-boundary.test.ts` holds the rule, and lists each file whose opacity transition is on a part that eases.

5.15 A component does not calculate contrast at run time to choose a color. It takes a fixed look whose contrast holds for each input, such as a white mark with a black outline. A test proves the ratio with the contrast utilities, such as `contrastRatio`, `readableInk`, and `WCAG_NON_TEXT` (#4265).
