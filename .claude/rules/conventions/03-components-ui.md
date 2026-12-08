---
paths:
  - "packages/ui/src/{components,core,hooks,layouts,modules,primitives,providers,recipes,server,structure,utilities}/**"
---

## 3. Components: `ui` source

3.3 One directory per unit: `<name>.tsx`, `<name>-<part>.tsx` (sub-components), `use-<name>-<hook>.ts` (hooks), `context.ts`, `slots.ts`, `types.ts`, `variants.ts`, and `index.ts` (the barrel, re-exports only).
[`packages/ui/REFERENCE.md`](../../../packages/ui/REFERENCE.md) §3 shows the full layout.
`component-filename-boundary.test.ts` and `module-filename-boundary.test.ts` gate the names in `ui`.
The `engine/` folder of a module is a pure core, with no `'use client'` and no barrel.
It has no runtime import of React, Motion, dnd-kit, or Floating UI, and no runtime import of a file of the module outside `engine/`.
In `modules/chart/engine`, which also holds the React shell of the charts, the rule applies to the pure files that the gate lists.
`engine-purity-boundary.test.ts` holds the rule.

3.6 Composition is compound components over context.
The root owns state and provides it through `context.ts`; behavior-bearing sub-components consume it (`useTabsContext`, `useCollapseContext`).
An inert slot, whose whole body is an element, recipe classes, and a prop spread, uses `createSlot` (`utilities/create-slot.ts`).
The panel surfaces (Dialog, Sheet, Drawer) build their shared slot family with `createPanel` (`primitives/panel`).
`children` is plain `ReactNode` everywhere: state reaches descendants through context (`useComboboxQuery`), never through render-function children on a root.
Reserve render functions for per-item callbacks where a parent passes data back (a list's item renderer, `VirtualOptions`).

3.8 Components in `ui` split into static and client tiers; ambient styling crosses the boundary through the DOM, never through React context ([`packages/ui/REFERENCE.md`](../../../packages/ui/REFERENCE.md) §2).
`static-component-boundary.test.ts` gates the static tier.

3.9 Spread order decides what a consumer can override.
The load-bearing structural attributes come after `{...props}`: `role`, `tabIndex`, `type`, widget ARIA state, and the resolved wiring of the §7.2 cascade.
Then a stray prop cannot drop a row out of roving, turn a button into a form submit, or clobber a bound field.
`switch.tsx` is the example for the cascade.
Presentational attributes stay open to override, and `className` merges through `cn`.

A `data-slot` anchor binds by who reads it.
The library selects some anchors itself, through a roving `itemSelector` or a kata `has-[]` rule.
A leaf writes such an anchor after the spread and locks it, as `accordion-trigger.tsx` does.
Every other leaf writes its anchor before the spread, so a wrapper can re-anchor the leaf it renders.
Write the anchor as the native `data-slot` attribute at each layer, never `dataSlot`.
The [`no-camel-case-data-slot`](../../../.biome/plugins/no-camel-case-data-slot.grit) Biome plugin gates it.

A key that holds a handler or an object needs both sides, and a spread position keeps only one.
So the component destructures the key and resolves it.
A handler composes through `composeEventHandlers`: the consumer's handler runs first, and its `preventDefault()` cancels the component's handler.
A `style` object merges: `props.style` spreads in first, then the keys that carry the behavior of the component.
`menu-item-utilities.ts` is the example for a handler, and `slider.tsx` for a `style` object.

A `ref` is such a key.
The component destructures it and joins it to its own ref through the `useComposedRefs` of Motion (`motion/react`).
Then the consumer ref and the internal ref both get the node, as in `tab-list.tsx`.

A JSX `key` comes before each spread.
The [`no-key-after-spread`](../../../.biome/plugins/no-key-after-spread.grit) Biome plugin holds the rule.

Pass `checkForDefaultPrevented: false` in three cases only.
The first is the activation that the component exists to perform.
The second is a roving keyboard model, which no consumer switches off.
The third is the wiring that keeps the state of the component true.
Examples are the touched mark and the value of a form field, the end of a gesture, and an event the browser cannot cancel.
React's synthetic `preventDefault()` marks even an event that cannot be canceled, so the default would let a consumer switch that wiring off.

Side behavior, such as a preload or a pause on hover, keeps the default.

`spread-order-boundary.test.ts` gates the position rules and the internal `ref`.
It also finds a `style` or a DOM handler that an element writes while its spread still carries that key.
The `no-hand-composed-handler` Biome plugin gates a handler composed by hand inside JSX.

3.10 A behavior that many components share has one home in `ui`.
A component calls the home and never writes its own copy.
A second component can need a behavior that one component holds.
Then move the behavior to a home, and add a row with its gate to this table.
Before you write a helper, search `core`, `hooks`, `utilities`, and the table.
A gate holds each home:

| Behavior | Home | Gate |
|---|---|---|
| A horizontal arrow key that steps through the reading order, which swaps in RTL | `logicalArrowKey` in `hooks/a11y/logical-arrow.ts`; `useA11yRoving` applies it | `logical-arrow-boundary.test.ts` |
| The cursor for the span of a drag | `hooks/use-drag-cursor.ts` (`useDragCursor`, `useDragCursorHold`, `holdDragCursor`) | `drag-cursor-boundary.test.ts` |
| A keyboard reorder: the APG lift. dnd-kit moves an item only for the pointer, so each `useSortableContext` call passes `keyboard: 'lift'` | `useKeyboardLifted` in `hooks/use-keyboard-lifted.ts` | `drag-keyboard-boundary.test.ts` |
| The Escape that cancels a live gesture, which holds the top of the layer stack | `claimEscape` in `utilities/layer-stack.ts` | `drag-keyboard-boundary.test.ts` |
| The stacking of a `Mark` while it travels: its item goes under the other items, or its ring goes over them | `kasane.travel` in `recipes/kiso/kasane/travel.ts` | `mark-travel-stacking-boundary.test.ts` |
| The grab cursors of a surface that the reader drags | `hannou.grab` in `recipes/kiso/hannou/cursor.ts` | `grab-cursor-boundary.test.ts` |
| The stop of the scroll chain on the block axis, for a scroller of an overlay or of chrome only (§5.17) | `narabi.overscroll` in `recipes/kiso/narabi/overscroll.ts` | `overscroll-boundary.test.ts` |
| A gap between the hosts of a hit area that is also the touch gap of each `TouchTarget` | The `touch-gap-x`, `touch-gap-y`, and `touch-gap` utilities in `core/touch/gap.ts` write the gap and `--touch-target-gap-*` from one stop. A container whose hosts have padding around them writes the two apart | `touch-gap-boundary.test.ts` |
| A grid of hosts of a hit area whose cells touch, with a pitch of at least 44px on a coarse pointer | The `touch-pitch` utility in `core/touch/pitch.ts`. A row of a list that acts, or of a tree, takes `touch-pitch-row` from the same file | `touch-pitch-boundary.test.ts`, and `touch-targets.test.ts` in the docs build suite |
| A box that scrolls, with no padding of its own, whose content can put a host of a hit area on its bottom edge | The `touch-scroll` utility in `core/touch/scroll.ts` | `touch-scroll-boundary.test.ts` |
| A box that scrolls, with the fade on the edge that has more content behind it, on either axis | On the inline axis, `omote.rail` in `recipes/kiso/omote/rail.ts`. On the block axis, the `scroll-fade-block` utility, as the menu viewport writes it. The `scroll-fade-inline` and `scroll-fade-block` utilities in `core/scroll/fade.ts` draw the fade in CSS, with no script | `inline-scroll-boundary.test.ts` |
| The stored settings of the reader on the root element of a page (§3.13) | `rootMarks` and `markRoot` in `ui/server`. The docs server and `markHtml` in `shared/server` write them. No shipped file renders a script with inline source | `inline-script-boundary.test.ts` |
| Whether the page has hydrated, for a value that only the browser can read (§3.13) | `useHydrated` in `ui/hooks`, and `useToday` for the day of the reader. A store that changes after hydration keeps its own subscription and its server snapshot | `hydration-gate-boundary.test.ts` |
| The text of a date in the server markup, which the date data of the JavaScript engine writes (§3.13) | `formatDateText` in `ui/server` writes it, and `DateTime` shows the `DateText`. In the browser, `DateTime`, `useDateFormat`, the labels of `Calendar`, the value of `DatePicker`, and the date labels of a chart wait for hydration. `DateTime` formats with `Intl` and the native `Date`, so no runtime import of `@internationalized/date` is in its module graph | `date-text-boundary.test.ts`, `date-time-boundary.test.ts` |
| The entry window of a group of marks: the `data-entry` attribute in which the CSS entry (`@starting-style`) of each first mark acts, until no entry transition runs | `useEntryWindow` in `hooks/use-entry-window.ts`, which opens only for a group that the client mounts. The shared entry classes are `ugoki.mark.entry` | `entry-window-boundary.test.ts` |
| The reduced-motion setting of the reader | `usePrefersReducedMotion` in `ui/hooks` for a reader in the render, and `usePrefersReducedMotionReader` for a reader in an effect or a handler | `no-motion-reduced-motion-hook` |
| A number that a module of the shell of a page animates, such as a height or the progress of a travel. `animate()` of Motion always brings its timeline, which can play a sequence and animate an element, into the chunk of the module | `animateNumber` in `utilities/animate-number.ts` | `bundle-budget.test.ts` in the docs build suite |
| An element that Motion animates | `m` from `primitives/motion/motion-elements`, under a `MotionRoot` from `primitives/motion`. An HTML `m` element is `inert` while it exits under `AnimatePresence`, and `useA11yRoving` skips each item under an `inert` ancestor | `no-full-motion-component` |
| A boolean ARIA state or `data-*` attribute | `ariaAttr` and `dataAttr` in `ui/core` | `no-hand-written-bool-attr` |
| A React context, in the required mode (it throws when no provider encloses the reader) or the optional mode (it gives a default) | `createContext` in `core/create-context.ts` | `no-react-create-context` |
| A focus that the library moves, with the focus ring that the last input and the target ask for | `focusFromInput` in `primitives/focus/focus-from-input.ts` | `no-bare-focus-call` |
| The focus of a disclosure panel that closes, or leaves the tree, while a control inside it has the focus: it goes to the trigger | `useFocusPanelReturn` in `primitives/focus/use-focus-panel-return.ts`. The panel element takes the ref that the hook returns | `focus-panel-return-boundary.test.ts` |
| A value held inside a range | `clamp` in `utilities/clamp.ts` | `no-hand-written-clamp` |
| The fold of a text for a search: no accents, and lower case, so that "cafe" finds "Café" | `foldText` in `core/fold-text.ts`. An app imports it from `ui/core` | `no-hand-written-fold` |
| A style flush, so that a CSS transition starts from the current style (§10.7) | `forceStyleFlush` in `utilities/force-style-flush.ts` | `no-unused-layout-read` |
| A key press or a click that holds Ctrl, Meta, or Alt, which is for the browser | `hasBrowserModifier` in `utilities/modifier-keys.ts` | `browser-modifier-boundary.test.ts` |
| The text that a control shows or speaks, in the language of the reader | `primitives/intl`: a unit defines its messages with `defineMessages` and reads them through `useIntl`, or renders `IntlMessage` in a static leaf. Only `primitives/intl` imports FormatJS. `src/primitives/intl/lang/en.json` holds the English catalog, which `pnpm intl` writes, and each other file in that folder holds one translation. A number that a person reads or hears goes through `formatNumber`, or fills `{count, number}` in a message. Each `defaultMessage` is a string literal in an object literal, because each build precompiles the messages | `no-formatjs-import-outside-intl`, `intl-catalog-boundary.test.ts`, `intl-coverage-boundary.test.ts`, `intl-precompile-boundary.test.ts` |
| A primary press, which starts a gesture or acts as a plain click. On macOS a Ctrl-click with the primary button is the secondary click, so it is not a primary press | `isPrimaryPress` in `utilities/primary-press.ts` | `primary-press-boundary.test.ts` |
| The touch rule of a surface that a finger drags along one axis. It keeps the pan of the other axis, so a swipe along that axis scrolls the page from each part of it. Its drag starts only when its gate gives `drag`: past the slop of a tap, and more along its axis. Chromium gives a pan to the page with the same test before that slop ends, so it cannot cancel a drag that has started. WebKit on iOS scrolls the page along the other axis while a drag runs, unless the surface cancels the touch moves of its drag. Only a drag along both axes takes `touch-none` | `hannou.drag` in `recipes/kiso/hannou/drag.ts`. The press: `useTouchAxis` in `primitives/touch/use-touch-axis.ts` runs the whole press of an element, such as a track or a grip. `createAxisGate` in `primitives/touch/touch-axis-intent.ts` gives the intent of one press. A larger gesture reads it, and so does a board or a group of handles that owns the press. A handle whose press keeps its default action reads it too, such as a splitter that a mouse click focuses. The element of a `useTouchAxis` surface takes the `ref` that the hook returns, as `holdRef`. Its test reads `touchMoveCanceled` during a finger drag. The element of a `createAxisGate` surface takes `holdTouchScroll` of the same file as its ref | `touch-axis-boundary.test.ts` |

An arrow key on a physical axis, such as a color slider track or a map cursor, stays physical.
The logical-arrow gate lists each such file with its reason.

A focus that waits for an animation goes through `delayFocus` in `primitives/focus/focus-delay.ts`.
The caller gives its callback to the event that ends the animation: the end of a Motion animation, the promise of `animate`, or a `transitionend`.
Do not wait on a timer or on a count of frames.
The length of an animation changes with the motion setting and with the device.

3.11 Each part that has an open state stamps a boolean `data-open` while it is open.
Such parts are a trigger and the content that it opens.
A part that can be disabled also stamps `data-disabled` while it is disabled.
Use `dataAttr` from `ui/core` (§3.10).
A consumer then styles the state of each disclosure with the same selector.
A step state that has more than two values, such as the `data-state` of a Stepper step, is not an open state.
Content that stays on screen for an exit animation drops `data-open` when the close starts.
An `m` element of the library does this while it exits.
A node that a parent holds at its last open props takes the attribute from an effect, as `FloatingSurface` does.

The disclosure sweep in `sweeps/capabilities.test.tsx` reads the two attributes.
`disclosure-state-boundary.test.ts` makes sure that each barreled component with an open state has a subject in the sweep, or an exemption with a reason.
