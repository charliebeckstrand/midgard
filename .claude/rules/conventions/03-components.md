---
paths:
  - "packages/ui/src/{components,core,hooks,layouts,modules,primitives,providers,recipes,server,structure,utilities}/**"
  - "apps/*/{app,src}/**"
  - "packages/shared/src/**"
---

## 3. Components

This file is §3 of [CONVENTIONS.md](../../../CONVENTIONS.md). Keep the number of each clause, because other files cite it.

See [`packages/ui/REFERENCE.md`](../../../packages/ui/REFERENCE.md).

3.1 Compose from the design system (`ui`).

3.2 App-local components (`apps/<app>/src/components/<name>/`) hold feature logic (e.g. `<feature>-picker`, `<feature>-combobox`). Reusable presentation belongs in `ui`.

3.3 One directory per unit: `<name>.tsx`, `<name>-<part>.tsx` (sub-components), `use-<name>-<hook>.ts` (hooks), `context.ts`, `slots.ts`, `types.ts`, `variants.ts`, and `index.ts` (the barrel, re-exports only). [`packages/ui/REFERENCE.md`](../../../packages/ui/REFERENCE.md) §3 shows the full layout. `component-filename-boundary.test.ts` and `module-filename-boundary.test.ts` gate the names in `ui`.

3.4 Named exports only. Each file's PascalCase / `useCamelCase` export matches its filename. A hook has the stem of its file in its name, and `hook-file-boundary.test.ts` gives the stem rules of a unit and of a primitive. Biome's `noDefaultExport` pins the first rule outside the Next.js route files and the tool config files, whose loaders read a default export.

3.5 The barrel is the public surface. External consumers (apps, other packages) import the directory, never its internal files (§9).

Within `ui`, a unit imports from another unit by the rule of §9.3. A component of the other unit, its props, and each other name in its main file come through its barrel. Any other name, such as a context, a hook, a type, or a helper, comes from the file that declares it. So a shared cascade such as `useControl` or `useGlass` travels without the full surface of its component. The `no-deep-main-file-import` Biome plugin and `import-home-boundary.test.ts` gate this.

Each unit keeps its components in its main file and its part files. Each hook that it exports is in a `use-*` file, and a context and the hooks that read it are in `context.ts`. The `hooks/` tree, the docs app (`src/docs`), the apps, `auth`, and `shared` also keep each hook in a `use-*` file or a `context` file. A query hook of an app is in a `<feature>-queries.ts` file (§6.4). `hook-file-boundary.test.ts` and `app-hook-file-boundary.test.ts` gate the hook files.

3.6 Composition is compound components over context. The root owns state and provides it through `context.ts`; behavior-bearing sub-components consume it (`useTabsContext`, `useCollapseContext`). An inert slot, whose whole body is an element, recipe classes, and a prop spread, uses `createSlot` (`utilities/create-slot.ts`). The panel surfaces (Dialog, Sheet, Drawer) build their shared slot family with `createPanel` (`primitives/panel`). `children` is plain `ReactNode` everywhere: state reaches descendants through context (`useComboboxQuery`), never through render-function children on a root. Reserve render functions for per-item callbacks where a parent passes data back (a list's item renderer, `VirtualOptions`).

Context composition is for client components; static-tier components style descendants through DOM projections instead (§3.8).

3.7 Skeleton state is explicit. A skeleton-aware component exports `<Name>Skeleton` variants from its barrel. `createSkeleton` builds a variant whose silhouette follows one size or base axis. A variant whose silhouette follows another axis, such as a heading level or an item count, is written by hand. Compose the variants where the real components will render: a Suspense fallback, `loading.tsx`, or the `fallback` of a `Reveal`. When the client swaps a skeleton for the real component, use `Reveal`, not a conditional render. It crossfades the two layers and holds the box, so the swap has no hard cut and no layout shift. A skeleton that has the shape of the content, such as the outline of a map, then fades into the content in place.

A skeleton variant is a static leaf ([`packages/ui/REFERENCE.md`](../../../packages/ui/REFERENCE.md) §2). It reads no context, and it mirrors the explicit props of the real component. It adds no `data-slot` of its own; `placeholder` is the family anchor. Fixed silhouette dimensions live in the `kokkaku` layer (`recipes/kiso/kokkaku/<name>.ts`), and the kata wires them in as `skeleton:`. Inline display leaves and data-heavy compositions have no skeleton; `table` ships `TableLoading` instead. The skeleton sweep in `sweeps/capabilities.test.tsx` holds each variant to its silhouette.

A skeleton is `aria-hidden`, so the container that swaps it owns the loading signal. `Reveal` sets `aria-busy` on its root while it is loading, and the shared polite announcer speaks its `loadingLabel` prop. `TableLoading` sets `aria-busy` on its body. A Suspense fallback or a `loading.tsx` outside a `Reveal` must set `aria-busy` on a region of its own.

3.8 Components in `ui` split into static and client tiers; ambient styling crosses the boundary through the DOM, never through React context ([`packages/ui/REFERENCE.md`](../../../packages/ui/REFERENCE.md) §2). `static-component-boundary.test.ts` gates the static tier.

3.9 Spread order decides what a consumer can override. The load-bearing structural attributes come after `{...props}`: `role`, `tabIndex`, `type`, widget ARIA state, and the resolved wiring of the §7.2 cascade. Then a stray prop cannot drop a row out of roving, turn a button into a form submit, or clobber a bound field. `switch.tsx` is the example for the cascade. Presentational attributes stay open to override, and `className` merges through `cn`.

A `data-slot` anchor binds by who reads it. The library selects some anchors itself, through a roving `itemSelector` or a kata `has-[]` rule. A leaf writes such an anchor after the spread and locks it, as `accordion-trigger.tsx` does. Every other leaf writes its anchor before the spread, so a wrapper can re-anchor the leaf it renders. Write the anchor as the native `data-slot` attribute at each layer, never `dataSlot`. The [`no-camel-case-data-slot`](../../../.biome/plugins/no-camel-case-data-slot.grit) Biome plugin gates it.

A key that holds a handler or an object needs both sides, and a spread position keeps only one. So the component destructures the key and resolves it. A handler composes through `composeEventHandlers`: the consumer's handler runs first, and its `preventDefault()` cancels the component's handler. A `style` object merges: `props.style` spreads in first, then the keys that carry the behavior of the component. `menu-item-utilities.ts` is the example for a handler, and `slider.tsx` for a `style` object.

A `ref` is such a key. The component destructures it and joins it to its own ref through the `useComposedRefs` of Motion (`motion/react`). Then the consumer ref and the internal ref both get the node, as in `tab-list.tsx`.

A JSX `key` comes before each spread, or React warns in development that the children have no key. The [`no-key-after-spread`](../../../.biome/plugins/no-key-after-spread.grit) Biome plugin holds the rule and gives the reason.

Pass `checkForDefaultPrevented: false` in three cases only. The first is the activation that the component exists to perform. The second is a roving keyboard model, which no consumer switches off. The third is the wiring that keeps the state of the component true. Examples are the touched mark and the value of a form field, the end of a gesture, and an event the browser cannot cancel. React's synthetic `preventDefault()` marks even an event that cannot be canceled, so the default would let a consumer switch that wiring off.

Side behavior, such as a preload or a pause on hover, keeps the default.

`spread-order-boundary.test.ts` gates the position rules and the internal `ref`. It also finds a `style` or a DOM handler that an element writes while its spread still carries that key. Its allowlist is empty: a new entry is backlog, and it names the audit row that removes it. The `no-hand-composed-handler` Biome plugin gates a handler composed by hand inside JSX.

3.10 A behavior that many components share has one home in `ui`. A component calls the home and never writes its own copy. A gate holds each home:

| Behavior | Home | Gate |
|---|---|---|
| A horizontal arrow key that steps through the reading order, which swaps in RTL | `logicalArrowKey` in `hooks/a11y/logical-arrow.ts`; `useA11yRoving` applies it | `logical-arrow-boundary.test.ts` |
| The cursor for the span of a drag | `hooks/use-drag-cursor.ts` (`useDragCursor`, `useDragCursorHold`, `holdDragCursor`) | `drag-cursor-boundary.test.ts` |
| A keyboard reorder: the APG lift. dnd-kit moves an item only for the pointer, so each `useSortableContext` call passes `keyboard: 'lift'` | `useKeyboardLifted` in `hooks/use-keyboard-lifted.ts` | `drag-keyboard-boundary.test.ts` |
| The Escape that cancels a live gesture, which holds the top of the dismiss stack | `claimEscape` in `utilities/dismiss-layers.ts` | `drag-keyboard-boundary.test.ts` |
| The grab cursors of a surface that the reader drags | `hannou.grab` in `recipes/kiso/hannou/cursor.ts` | `grab-cursor-boundary.test.ts` |
| A gap between the hosts of a hit area that is also the touch gap of each `TouchTarget` | The `touch-gap-x`, `touch-gap-y`, and `touch-gap` utilities in `core/touch/gap.ts` write the gap and `--touch-target-gap-*` from one stop. A container whose hosts have padding around them writes the two apart | `touch-gap.test.ts` |
| A grid of hosts of a hit area whose cells touch, with a pitch of at least 44px on a coarse pointer | The `touch-pitch` utility in `core/touch/pitch.ts`. On a fine pointer, it sets the touch gaps to zero. On a coarse pointer, it gives each row the floor and puts each host in the middle of its cell. Each hit area then takes the floor. The container gives each column the floor. A row of a list that acts, and a row of a tree, is its own hit area in a stack. It takes the `touch-pitch-row` utility of the same file, so it is at least 44px tall on a coarse pointer | `touch-pitch.test.ts`. `touch-targets.test.ts` in the docs build suite reads each page as a phone. It finds each overlap, and each target in the reach of a finger on another target |
| A box that scrolls, with no padding of its own, whose content can put a host of a hit area on its bottom edge | The `touch-scroll` utility in `core/touch/scroll.ts`. On a coarse pointer, it pads the block end by the reach of the smallest host. Thus each hit area stays in the box, and the box does not scroll by that reach | `touch-scroll.test.ts` |
| A box that scrolls, with the fade on the edge that has more content behind it, on either axis | On the inline axis, `omote.rail` in `recipes/kiso/omote/rail.ts`. On the block axis, the `scroll-fade-block` utility, as the menu viewport writes it. The `scroll-fade-inline` and `scroll-fade-block` utilities in `core/scroll/fade.ts` draw the fade in CSS, with no script | `inline-scroll-boundary.test.ts` |
| The stored settings of the reader on the root element of a page (§3.13) | `rootMarks` and `markRoot` in `ui/server`. The docs server and `markHtml` in `shared/server` write them. No shipped file renders a script with inline source | `inline-script-boundary.test.ts` |
| Whether the page has hydrated, for a value that only the browser can read (§3.13) | `useHydrated` in `ui/hooks`, and `useToday` for the day of the reader. A store that changes after hydration keeps its own subscription and its server snapshot | `hydration-gate-boundary.test.ts` |
| The text of a date in the server markup, which the date data of the JavaScript engine writes (§3.13) | `formatDateText` in `ui/server` writes it, and `DateTime` shows the `DateText`. In the browser, `DateTime`, `useDateFormat`, the labels of `Calendar`, and the value of `DatePicker` wait for hydration | `date-text-boundary.test.ts` |
| The reduced-motion setting of the reader | `usePrefersReducedMotion` in `ui/hooks` | `no-motion-reduced-motion-hook` |
| An element that Motion animates | `m` from `primitives/motion/motion-elements`, under a `MotionRoot` from `primitives/motion`, which loads the features of Motion in a chunk after it mounts. An HTML `m` element is `inert` while it exits under `AnimatePresence`, and `useA11yRoving` skips each item under an `inert` ancestor | `no-full-motion-component` |
| A boolean ARIA state or `data-*` attribute | `ariaAttr` and `dataAttr` in `ui/core` | `no-hand-written-bool-attr` |
| A React context, in the required mode (it throws when no provider encloses the reader) or the optional mode (it gives a default) | `createContext` in `core/create-context.ts` | `no-react-create-context` |
| A focus that the library moves, with no focus ring after a press of a pointer and the ring after a key press | `focusFromInput` in `primitives/focus/focus-from-input.ts` | `no-bare-focus-call` |
| A value held inside a range | `clamp` in `utilities/clamp.ts` | `no-hand-written-clamp` |
| The fold of a text for a search: no accents, and lower case, so that "cafe" finds "Café" | `foldText` in `core/fold-text.ts`. An app imports it from `ui/core` | `no-hand-written-fold` |
| A style flush, so that a CSS transition starts from the current style (§10.7) | `forceStyleFlush` in `utilities/force-style-flush.ts` | `no-unused-layout-read` |
| A key press or a click that holds Ctrl, Meta, or Alt, which is for the browser | `hasBrowserModifier` in `utilities/modifier-keys.ts` | `browser-modifier-boundary.test.ts` |
| The text that a control shows or speaks, in the language of the reader | `primitives/intl`: a unit defines its messages with `defineMessages` and reads them through `useIntl`, or renders `IntlMessage` in a static leaf. Only `primitives/intl` imports FormatJS. `src/primitives/intl/lang/en.json` holds the English catalog, which `pnpm intl` writes, and each other file in that folder holds one translation. A number that a person reads or hears goes through `formatNumber`, or fills `{count, number}` in a message. Each build of an app or of the docs precompiles each message and has no message parser. So each `defaultMessage` is a string literal in an object literal (PROVIDERS.md) | `no-formatjs-import-outside-intl`, `intl-catalog-boundary.test.ts`, `intl-coverage-boundary.test.ts`, `intl-precompile-boundary.test.ts` |
| A primary press, which starts a gesture or acts as a plain click. On macOS a Ctrl-click with the primary button is the secondary click, so it is not a primary press | `isPrimaryPress` in `utilities/primary-press.ts` | `primary-press-boundary.test.ts` |

An arrow key on a physical axis, such as a slider track or a map cursor, stays physical. The logical-arrow gate lists each such file with its reason.

A focus that waits for an animation goes through `delayFocus` in `primitives/focus/focus-delay.ts`. The caller gives its callback to the event that ends the animation: the end of a Motion animation, the promise of `animate`, or a `transitionend`. Do not wait on a timer or on a count of frames. The length of an animation changes with the motion setting and with the device.

3.11 Each part that has an open state stamps a boolean `data-open` while it is open. Such parts are a trigger and the content that it opens. A part that can be disabled also stamps `data-disabled` while it is disabled. Use `dataAttr` from `ui/core` (§3.10). A consumer then styles the state of each disclosure with the same selector. A step state that has more than two values, such as the `data-state` of a Stepper step, is not an open state. Content that stays on screen for an exit animation drops `data-open` when the close starts. An `m` element of the library does this while it exits. A node that a parent holds at its last open props takes the attribute from an effect, as `FloatingSurface` does.

The disclosure sweep in `sweeps/capabilities.test.tsx` reads the two attributes. `disclosure-state-boundary.test.ts` makes sure that each barreled component with an open state has a subject in the sweep, or an exemption with a reason.

3.12 A unit has one API. Do not add a prop or a key that lets a consumer go around it. An example is a `parts` key on a recipe in place of the `slots` of a unit. Do not add a new primitive that replaces a pattern that works. Extend the pattern ([CLAUDE.md](../../../CLAUDE.md) §1.1). An app does not select the internal `data-slot` anchors of a unit, such as `[data-slot=map-points]`. When no prop gives the result, add a prop to the unit. The [`no-ui-anchor-selector`](../../../.biome/plugins/no-ui-anchor-selector.grit) Biome plugin finds such a selector in the source of the apps and `shared`, minus tests. The [`no-ui-anchor-selector-css`](../../../.biome/plugins/no-ui-anchor-selector-css.grit) plugin finds it in their stylesheets. A unit is correct with no helper, provider, or setup that each app must add. Fix a defect of a unit in `ui`, or in its dependency, as the patch of `react-dom` does for the quick taps of iOS (#3692).

Do not add a flag or an opt-out for a case that one rule of the unit can cover. Change the rule, so that each consumer gets the correct result.

3.13 The first paint is the final layout. Hydration does not move, resize, or scroll what the server markup painted. A component does not get a script that runs before the paint to make this true. Use CSS first: a container query, a media query, `@supports`, or `scroll-initial-target`. A size from the markup is also CSS. A value that the server cannot know gets a placeholder of the same size. The content fills it after hydration. A value that only the browser can read waits on `useHydrated` (§3.10), so the hydration render has the markup of the server. A function that runs on a server and renders no React is in `ui/server`. An example is `formatDateText`, which writes the text of a date for the first paint. A value that depends on the day or the clock of the reader shows a skeleton (§3.7). A collapsing `Breadcrumb` fits its trail with CSS. The crumbs that the row cannot hold wrap out of sight behind one `…` mark. Thus the server paints the fit. A script does not move or scroll content after the paint.

The first paint also has the whole shell. A browser paints the HTML of a page while it parses it, and the HTML can come in parts. Thus a frame can show half a page. In the apps, `AppProviders` puts an empty `template` mark at the end of the shell. A `link` with `rel="expect"` and `blocking="render"` in the head names that mark. The browser holds the first paint until it parses the mark. A browser without support for the link paints as before. A Suspense boundary streams after the shell, as before.

A setting that the reader stored is the one exception, because it changes the root element of each page. The theme, the density, the motion, and the sidebar are such settings. Each setting has a copy in a cookie. The server reads the cookies and writes the marks of the settings on the root element of the HTML (`rootMarks`, §3.10). The docs server does this, and selects the HTML of the locale in the same step. A Next.js app cannot read a cookie in its root layout, because the read makes each route dynamic. Thus the server of each app (`shared/server`) writes the marks on the HTML that Next.js sends. Thus no page has a script for the paint, and a `dark` variant follows the OS while the root has no theme class. `next dev` has no such layer, so there the settings apply at hydration. The one inline script of the docs recovers a page whose module files fail to load (`StaleBuildScript`). It must listen before a module file can fail, so it cannot load as a file.

3.14 A failure state of a unit shows a short message in muted text, such as "Couldn't load this PDF". The reason that follows uses the words of the reader. It does not show a status code, the name of an exception, or a hint to fix the network.
