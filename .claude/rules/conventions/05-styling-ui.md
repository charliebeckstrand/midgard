---
paths:
  - "packages/ui/src/{components,core,hooks,layouts,modules,plot,primitives,providers,recipes,server,structure,utilities}/**"
  - "packages/ui/**/*.css"
---

## 5. Styling: `ui` source

5.5 In `ui`, a ramp is the one place that writes a value for each density step, for example `density-p-[1,2,3,4,5]`.
A ramp has five values, from `xs` to `xl`, and it lives in `recipes/kiso/dan/`.
`src/core/density/geometry.ts` gives the formula of each ramp.
A kata makes the size scale of its component from its ramps with `defineScale`, and exports it.
The component types its `size` prop with `ScaleStep`, and its skeleton takes the same scale.
A JS reader resolves its step with `useDensityStep`, and reads a value at the step with `rampValue` or `geometry.ts`.
Do not pick or clamp a step by hand.
`density-geometry.test.ts`, `size-scale-boundary.test.ts`, and `browser/geometry/size-steps.test.tsx` hold the rule.
`size-axes-boundary.test.ts` holds the list of `size` axes of `size-steps.test.tsx` equal to the API data of the docs, so that the browser test reads each axis.

5.8 In `ui`, a class on the inline axis uses a logical side, not a physical side.
Examples are `ms-`, `pe-`, `start-`, `border-s`, `rounded-e`, and `text-start`.
A class string with an `rtl:` sibling states each direction itself.
A site that is physical on purpose carries a suppression with its reason.
The [`no-physical-side`](../../../.biome/plugins/no-physical-side.grit) Biome plugin holds the rule.

5.9 In `ui`, a component whose layout changes at a viewport breakpoint takes that axis as a `Responsive<T>` prop, as the structure units do.
Its default names size classes through `adaptive`, such as `adaptive({ compact: 'vertical', medium: 'horizontal' })`, and never a breakpoint.
`SIZE_CLASSES` in `utilities/responsive.ts` ties `compact` to the base, `medium` to `sm`, and `expanded` to `lg`.
The kata writes the unprefixed classes of each value once, in a table: a responsive axis in a unit, or `resolveVariant` outside one.
Each value of a table, and each compound rule that reads the axis, writes the same properties on the same selectors.
A JS reader that must agree with the layout reads the prop with `useResponsiveValue`.
Each class in `ui` is mobile-first, so do not write a viewport `max-*:` prefix.
A container query, such as `@max-sm/name:`, stays legal.
`responsive-variants-boundary.test.ts` and `mobile-first-boundary.test.ts` hold the rules.

5.10 In `ui`, a part that shows a state or an edge only with a background or a box-shadow keeps a paint under forced colors.
Kiso owns each ring, so a kata, a component, or a module writes no ring width with no gate.
It takes an edge from `sen.ring` (`default`, `inset`, or `line[width]`) and a focus ring from `sen.focus`.
A recipe that paints its own focus mark gives each focus class in `focus-600` a `dark:` class in `focus-500` with the same variants.
It writes no focus class in blue.
`dark-focus-color-boundary.test.ts` holds the rule.
A row whose control has the focus takes `sen.focus.within`.
A gap around an element, such as the gap of an Avatar group, is an outline, not a ring.
A part that has no ring takes one entry of `sen.forced`.
A fill or a bar that shows a value or a selection takes `mark`.
A grip or a bar that the reader sees only as its background takes `shape`.
A surface or a track takes `outline`.
A mark over an image, such as a highlight on the page of a PdfViewer, also takes `image`.
Forced colors do not change the image under the mark.
A ring behind another gate, such as `data-active`, writes the four outline classes behind that gate.
A fallback writes `outline-solid`, not a bare `outline`.
Only an invalid ring keeps a mark under forced colors (`forced.invalid`).
`forced-colors-boundary.test.ts`, `recipes/forced-colors.test.ts`, and `browser/forced/forced-colors-indicators.test.tsx` hold the rule.
A browser case of forced colors goes in `browser/forced/`, and does not emulate forced colors.

5.11 In `ui`, a panel that swaps or opens in place does not change the width of its host.
Examples are the panels of Accordion, Collapse, `CurrentContents`, and Stepper.
Each such panel takes `contain-inline-size`.
`panel-width.test.tsx` in the browser suite holds the rule.

5.16 An icon-only control in `ui` is an `IconButton`.
A `pressed`, `defaultPressed`, or `onPressedChange` prop makes it a toggle, which sets `aria-pressed`.
Without one, it is an action, such as Close.
A toggle keeps one accessible name, and `aria-pressed` gives its state.

5.17 In `ui`, a scroller of an overlay or of chrome contains its overscroll (`narabi.overscroll.contain`).
Examples are the scroll regions of a popover, a dialog, a sheet, a toast, the sidebar, and `narabi.fit`.
A scroll at the end of such a region does not move on to the page.
Thus, on iOS, it does not start pull-to-refresh, which closes the overlay.
An in-flow scroller keeps the default `overscroll-behavior` on the block axis.
Examples are Grid, Kanban, Dashboard, the chat transcript, PdfViewer, and ColumnPicker.
Thus a wheel that the scroller cannot use, at its end or with no overflow, scrolls the page.
In the browser suite, `overlay-overscroll-contain.test.tsx` holds the rule for the bodies of the modal overlays.
`column-picker-scroll.test.tsx` holds it for ColumnPicker.
`overscroll-boundary.test.ts` keeps each class or style that stops the scroll chain on the block axis in `narabi.overscroll`.
Thus a scroller that contains its overscroll names the rule in its kata, and an in-flow scroller cannot add `overscroll-contain` alone.
