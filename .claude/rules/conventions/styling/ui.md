---
paths:
  - "packages/ui/src/{components,core,hooks,layouts,modules,plot,primitives,providers,recipes,server,structure,utilities}/**"
  - "packages/ui/**/*.css"
---

## 5. Styling: `ui` source

5.5 In `ui`, a density ramp in `recipes/kiso/dan/` is the one place that writes a value for each step.
A kata makes its size scale from ramps with `defineScale`, and a JS reader resolves its step with `useDensityStep`.
Do not pick or clamp a step by hand (`density-geometry.test.ts`, `size-scale-boundary.test.ts`, `size-axes-boundary.test.ts`).

5.8 In `ui`, a class on the inline axis uses a logical side (`ms-`, `pe-`, `start-`), not a physical side (`no-physical-side`).

5.9 In `ui`, a layout that changes at a breakpoint takes a `Responsive<T>` prop with an `adaptive` default that names size classes, not breakpoints.
Classes are mobile-first, so do not write a viewport `max-*:` prefix (`responsive-variants-boundary.test.ts`, `mobile-first-boundary.test.ts`).

5.10 In `ui`, a part that shows a state or an edge only with a background or a box-shadow keeps a paint under forced colors.
Kiso owns each ring: take an edge from `sen.ring`, a focus ring from `sen.focus`, and a forced-colors paint from `sen.forced`.
`forced-colors-boundary.test.ts`, `dark-focus-color-boundary.test.ts`, and the browser cases in `browser/forced/` hold the rule.

5.11 In `ui`, a panel that swaps or opens in place takes `contain-inline-size`, so it does not change the width of its host (`panel-width.test.tsx`).

5.16 An icon-only control in `ui` is an `IconButton`, and a `pressed` prop makes it a toggle with one accessible name.

5.17 In `ui`, a scroller of an overlay or of chrome contains its overscroll (`narabi.overscroll.contain`), and an in-flow scroller keeps the default.
`overscroll-boundary.test.ts` and the overscroll browser tests hold the rule.
