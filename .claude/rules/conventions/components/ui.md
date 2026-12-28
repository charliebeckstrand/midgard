---
paths:
  - "packages/ui/src/{components,core,hooks,layouts,modules,plot,primitives,providers,recipes,server,structure,utilities}/**"
---

## 3. Components: `ui` source

3.3 One directory per unit, in the layout that [`packages/ui/REFERENCE.md`](../../../../packages/ui/REFERENCE.md) §3 shows (`component-filename-boundary.test.ts`, `module-filename-boundary.test.ts`).
The `engine/` folder of a module is a pure core, with no `'use client'` and no barrel.
It has no runtime import of React or of the module outside `engine/` (`engine-purity-boundary.test.ts`).

3.6 Composition is compound components over context.
The root owns state and provides it through `context.ts`, and the sub-components consume it.
An inert slot uses `createSlot`, and a panel surface uses `createPanel`.
`children` is plain `ReactNode`; keep render functions for per-item callbacks, such as an item renderer.

3.8 Components in `ui` split into static and client tiers ([`packages/ui/REFERENCE.md`](../../../../packages/ui/REFERENCE.md) §2, `static-component-boundary.test.ts`).
Ambient styling crosses the boundary through the DOM, never through React context.

3.9 Spread order decides what a consumer can override.
Structural attributes come after `{...props}`: `role`, `tabIndex`, `type`, widget ARIA state, and the wiring of the §7.2 cascade.
Presentational attributes stay open, and `className` merges through `cn`.
A `data-slot` anchor that the library selects goes after the spread, and each other anchor goes before it, so a wrapper can re-anchor the leaf.

A handler, a `style` object, and a `ref` merge with the consumer value: `composeEventHandlers`, a style spread, and `useComposedRefs`.
Pass `checkForDefaultPrevented: false` only for the main activation, a roving keyboard model, or the wiring that keeps the state true.
`spread-order-boundary.test.ts`, `no-camel-case-data-slot`, `no-key-after-spread`, and `no-hand-composed-handler` hold the rules, and their headers give the cases.

3.10 A behavior that many components share has one home in `ui`.
Before you write a helper, search `core`, `hooks`, `utilities`, and this table.
When a second component needs a behavior that one component holds, move it to a home and add a row:

| Behavior | Home | Gate |
|---|---|---|
| Arrow keys in reading order (RTL) | `logicalArrowKey`, through `useA11yRoving` | `logical-arrow-boundary.test.ts` |
| The cursor of a drag | `hooks/use-drag-cursor.ts` | `drag-cursor-boundary.test.ts` |
| A keyboard reorder (APG lift) | `useKeyboardLifted` | `drag-keyboard-boundary.test.ts` |
| Escape that cancels a gesture | `claimEscape` in `utilities/layer-stack.ts` | `drag-keyboard-boundary.test.ts` |
| The stacking of a `Mark` in travel | `kasane.travel` | `mark-travel-stacking-boundary.test.ts` |
| Grab cursors | `hannou.grab` | `grab-cursor-boundary.test.ts` |
| The release of a Space that lifts or drops an item | `useSortableSpace` | `file-upload-grid.test.tsx` |
| The moves of a sortable item with no drag (WCAG 2.5.7) | `MenuMoveGrip`, or `MenuMoveSurface` for an item with no grip, in `components/menu/menu-move.tsx` | `floating-ui/menu-move-grip.test.tsx`, `file-upload-grid.test.tsx` |
| Stop of the scroll chain (§5.17) | `narabi.overscroll` | `overscroll-boundary.test.ts` |
| Touch gap between hit areas | `touch-gap-*` in `core/touch/gap.ts` | `touch-gap-boundary.test.ts` |
| A grid of hit areas at 44px pitch | `touch-pitch` in `core/touch/pitch.ts` | `touch-pitch-boundary.test.ts` |
| A scroller with a hit area on its edge | `touch-scroll` in `core/touch/scroll.ts` | `touch-scroll-boundary.test.ts` |
| A scroll fade | `omote.rail`, `scroll-fade-block` | `inline-scroll-boundary.test.ts` |
| A container query that agrees with `clientWidth` | `clientWidthFrom` | `client-width-from-boundary.test.ts` |
| A rule for one direction of the text (RTL) | the `rtl:` and `ltr:` variants, `directionRules` in `core/direction/variants.ts` | `direction-variant-boundary.test.ts` |
| Stored settings on the root element (§3.13) | `rootMarks`, `markRoot` in `ui/server` | `inline-script-boundary.test.ts` |
| A value that only the browser can read (§3.13) | `useHydrated`, `useToday` | `hydration-gate-boundary.test.ts` |
| Date text in server markup (§3.13) | `formatDateText`, `DateTime` | `date-text-boundary.test.ts`, `date-time-boundary.test.ts` |
| A formatter of dates that many calls share | `dateFormatter` in `utilities/date-formatter.ts` | `date-text.test.ts` |
| The entry window of a group of marks (`data-entry`, `@starting-style`) | `useEntryWindow`, `ugoki.mark.entry` | `entry-window-boundary.test.ts` |
| The reduced-motion setting | `usePrefersReducedMotion`, `usePrefersReducedMotionReader` | `no-motion-reduced-motion-hook` |
| A number that a shell module animates | `animateNumber` | `bundle-budget.test.ts` |
| An element that Motion animates | `m` under a `MotionRoot` | `no-full-motion-component` |
| The slide of an overlay panel or a toast, and the dim under a panel | `createPanelTravel` in `primitives/panel/panel-travel.ts` | `motion/panel-travel.test.tsx` |
| A boolean ARIA or `data-*` attribute | `ariaAttr`, `dataAttr` | `no-hand-written-bool-attr` |
| A React context | `createContext` in `core/create-context.ts` | `no-react-create-context` |
| A focus that the library moves | `focusFromInput` | `no-bare-focus-call` |
| The focus of a button that disables | `useButtonHeldFocus` in `components/button/use-button-held-focus.ts` | `button.test.tsx`, `lightbox.test.tsx` |
| Focus return from a closing panel | `useFocusPanelReturn` | `focus-panel-return-boundary.test.ts` |
| Focus out of a region that hides in the document, as at a breakpoint | `useFocusHide` | `layout-offcanvas-focus.test.tsx` |
| Plain text in an affix slot that describes the control | `useControlAffixText` in `components/control/use-control-affix-text.tsx` | `control-affix-text-boundary.test.ts` |
| The skip link of a layout (WCAG 2.4.1) | `ButtonSkip` in `components/button/button-skip.tsx` | `button-skip.test.tsx` |
| A button of a layout that shows only with the focus | `ButtonReveal` in `components/button/button-reveal.tsx` | `sidebar-open-navigation.test.tsx` |
| A value inside a range | `clamp` | `no-hand-written-clamp` |
| The number of a data cell, or of a text that stands for one | `parseNumeric`, `parseNumberText` in `utilities/parse-numeric.ts` | `parse-numeric.test.ts` |
| Text folded for search | `foldText` | `no-hand-written-fold` |
| A style flush (§10.7) | `forceStyleFlush` | `no-unused-layout-read` |
| A press with Ctrl, Meta, or Alt | `hasBrowserModifier` | `browser-modifier-boundary.test.ts` |
| The auto-repeat of a held Enter or Space | `isHeldActivation` | `keyboard-lift-escape.test.ts`, `use-sortable-sensors-held-key.test.tsx` |
| The highlight of a list whose focus stays on an input | `useVirtualHighlight` in `hooks/a11y/use-virtual-highlight.ts` | `use-virtual-highlight.test.tsx` |
| The rows that PageUp and PageDown move | `pageRows`, through the `paging` option of `useA11yRoving` | `page-rows-boundary.test.ts` |
| Text in the language of the reader | `primitives/intl` (`defineMessages`, `useIntl`, `formatNumber`) | `no-formatjs-import-outside-intl`, `intl-*-boundary.test.ts` |
| A primary press | `isPrimaryPress` | `primary-press-boundary.test.ts` |
| A drag along one axis | `hannou.drag`, `useTouchAxis`, `createAxisGate` | `touch-axis-boundary.test.ts` |
| The scroller of a long list in a scroll region | `findRegionScroller` in `primitives/virtual/context.ts` | `region-scroller-boundary.test.ts` |
| The scroll margin of a windowed list that does not own its scroller | `useVirtualScrollMargin` in `primitives/virtual/use-virtual-scroll-margin.ts` | `virtual-scroll-margin-boundary.test.ts` |
| Content in the clear hole of a chart (fit or hide) | `ChartHole` in `modules/chart/engine/chart-hole.tsx` | `chart-hole-boundary.test.ts` |
| The keyboard reveal of a title that takes no focus | `useKeyboardFocusWithin` | `dashboard-title-truncate-tooltip.test.tsx`, `kanban-column-title-truncate-tooltip.test.tsx` |
| A message that a blur shows, but not a value that it commits | `afterPress` in `utilities/after-press.ts` | `floating-ui/blur-press.test.tsx`, `coarse/blur-tap.test.tsx` |
| No message for the blur of a panel that closes | `usePortalClosed` in `primitives/portal/use-portal-closed.ts` | `floating-motion/use-portal-closed.test.tsx` |
| A half-typed entry on a blur of the window | `isWindowBlur` in `utilities/is-window-blur.ts` | `is-window-blur.test.tsx` |
| The place of a value that comes back into a multiple choice | `useToggleOrder` in `hooks/use-toggle-order.ts` | `use-toggle-order.test.ts` |
| A write to a native field that React must see | `setNativeValue` in `utilities/set-native-value.ts` | `form-early-edits.test.tsx`, `slider.test.tsx` |
| One sound at a time (a play pauses the other) | `claimSound` in `utilities/sounding-playback.ts` | `audio.test.tsx`, `highlight-speech.test.tsx` |

A focus that waits for an animation goes through `delayFocus` and the event that ends the animation, never a timer or a frame count.

3.11 Each part that has an open state stamps `data-open` while it is open, and a part that can be disabled stamps `data-disabled`, through `dataAttr`.
`disclosure-state-boundary.test.ts` and the disclosure sweep hold the rule.
