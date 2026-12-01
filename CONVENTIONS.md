# CONVENTIONS.md

> Toolchain defaults: [Turborepo](https://turborepo.dev/docs), [Next.js](https://nextjs.org/docs/app), [Biome](https://biomejs.dev), [TypeScript](https://www.typescriptlang.org/tsconfig), [Vitest](https://vitest.dev).

A rule that a gate holds keeps a short statement and the name of the gate. The reasons, the exemptions, and the reach of the scan stay in the header of the gate, and its failure message gives the fix.

## 1. Workspace

1.1 Reach another workspace only through its public entry, never across package boundaries (§9).

1.2 Each Dockerfile at the repository root pins pnpm to the `packageManager` version of the root `package.json`. It pins `turbo` to the version in `pnpm-lock.yaml`. The root `package.json` pins `turbo` to an exact version, not a range, so that lock file maintenance cannot move it alone. A regex manager in `renovate.json` moves both Dockerfile pins in the same branch as the versions that they copy. `dockerfile-pin-boundary.test.ts` fails when a pin is not equal to the version that the repository uses.

1.3 `shared` holds the resources of the apps. `ui` does not import `shared` and does not depend on it. When `ui` needs a resource, `ui` holds it. A gate of `ui` can read the source of `shared` and of the apps, because it holds a contract of `ui` on its consumers.

## 2. Routing

2.1 App Router **only**.

2.2 Keep `'use client'` on the interactive leaf, not on a layout or a page that can stay on the server. The `no-client-directive-in-route-file` Biome plugin gates it ([Server and Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components)).

2.3 When a server page hands data to an interactive subtree, split `page.tsx` (server) + `client.tsx` (client).

2.4 [`params` and `searchParams` are async](https://nextjs.org/docs/app/api-reference/file-conventions/page). Type them with the generated `PageProps` helper.

2.5 Each page has a title of its own. The tabs and the history of the browser show the title, and a screen reader announces it (WCAG 2.4.2). The root layout of each app sets its `title` with `appTitle` from `shared/pages`. The home page then shows the name of the app, and each other page puts its title before the name, as in `Users | Admin`. Each page below the home page exports a `metadata` or a `generateMetadata` with its title. An auth page re-exports the `metadata` of its page in `shared/auth`. `app-page-title-boundary.test.ts` holds the rule.

## 3. Components

See [`packages/ui/REFERENCE.md`](packages/ui/REFERENCE.md).

3.1 Compose from the design system (`ui`).

3.2 App-local components (`apps/<app>/src/components/<name>/`) hold feature logic (e.g. `<feature>-picker`, `<feature>-combobox`). Reusable presentation belongs in `ui`.

3.3 One directory per unit: `<name>.tsx`, `<name>-<part>.tsx` (sub-components), `use-<name>-<hook>.ts` (hooks), `context.ts`, `slots.ts`, `types.ts`, `variants.ts`, and `index.ts` (the barrel, re-exports only). [`packages/ui/REFERENCE.md`](packages/ui/REFERENCE.md) §3 shows the full layout. `component-filename-boundary.test.ts` and `module-filename-boundary.test.ts` gate the names in `ui`.

3.4 Named exports only. Each file's PascalCase / `useCamelCase` export matches its filename. A hook has the stem of its file in its name, and `hook-file-boundary.test.ts` gives the stem rules of a unit and of a primitive. Biome's `noDefaultExport` pins the first rule outside the Next.js route files and the tool config files, whose loaders read a default export.

3.5 The barrel is the public surface. External consumers (apps, other packages) import the directory, never its internal files (§9).

Within `ui`, a unit imports from another unit by the rule of §9.3. A component of the other unit, its props, and each other name in its main file come through its barrel. Any other name, such as a context, a hook, a type, or a helper, comes from the file that declares it. So a shared cascade such as `useControl` or `useGlass` travels without the full surface of its component. The `no-deep-main-file-import` Biome plugin and `import-home-boundary.test.ts` gate this.

Each unit keeps its components in its main file and its part files. Each hook that it exports is in a `use-*` file, and a context and the hooks that read it are in `context.ts`. The `hooks/` tree, the docs app (`src/docs`), the apps, `auth`, and `shared` also keep each hook in a `use-*` file or a `context` file. A query hook of an app is in a `<feature>-queries.ts` file (§6.4). `hook-file-boundary.test.ts` and `app-hook-file-boundary.test.ts` gate the hook files.

3.6 Composition is compound components over context. The root owns state and provides it through `context.ts`; behavior-bearing sub-components consume it (`useTabsContext`, `useCollapseContext`). An inert slot, whose whole body is an element, recipe classes, and a prop spread, uses `createSlot` (`utilities/create-slot.ts`). The panel surfaces (Dialog, Sheet, Drawer) build their shared slot family with `createPanel` (`primitives/panel`). `children` is plain `ReactNode` everywhere: state reaches descendants through context (`useComboboxQuery`), never through render-function children on a root. Reserve render functions for per-item callbacks where a parent passes data back (a list's item renderer, `VirtualOptions`).

Context composition is for client components; static-tier components style descendants through DOM projections instead (§3.8).

3.7 Skeleton state is explicit. A skeleton-aware component exports `<Name>Skeleton` variants from its barrel. `createSkeleton` builds a variant whose silhouette follows one size or base axis. A variant whose silhouette follows another axis, such as a heading level or an item count, is written by hand. Compose the variants where the real components will render: a Suspense fallback, `loading.tsx`, or the `fallback` of a `Reveal`. When the client swaps a skeleton for the real component, use `Reveal`, not a conditional render. It crossfades the two layers and holds the box, so the swap has no hard cut and no layout shift. A skeleton that has the shape of the content, such as the outline of a map, then fades into the content in place.

A skeleton variant is a static leaf ([`packages/ui/REFERENCE.md`](packages/ui/REFERENCE.md) §2). It reads no context, and it mirrors the explicit props of the real component. It adds no `data-slot` of its own; `placeholder` is the family anchor. Fixed silhouette dimensions live in the `kokkaku` layer (`recipes/kiso/kokkaku/<name>.ts`), and the kata wires them in as `skeleton:`. Inline display leaves and data-heavy compositions have no skeleton; `table` ships `TableLoading` instead. The skeleton sweep in `sweeps/capabilities.test.tsx` holds each variant to its silhouette.

A skeleton is `aria-hidden`, so the container that swaps it owns the loading signal. `Reveal` sets `aria-busy` on its root while it is loading, and the shared polite announcer speaks its `loadingLabel` prop. `TableLoading` sets `aria-busy` on its body. A Suspense fallback or a `loading.tsx` outside a `Reveal` must set `aria-busy` on a region of its own.

3.8 Components in `ui` split into static and client tiers; ambient styling crosses the boundary through the DOM, never through React context ([`packages/ui/REFERENCE.md`](packages/ui/REFERENCE.md) §2). `static-component-boundary.test.ts` gates the static tier.

3.9 Spread order decides what a consumer can override. The load-bearing structural attributes come after `{...props}`: `role`, `tabIndex`, `type`, widget ARIA state, and the resolved wiring of the §7.2 cascade. Then a stray prop cannot drop a row out of roving, turn a button into a form submit, or clobber a bound field. `switch.tsx` is the example for the cascade. Presentational attributes stay open to override, and `className` merges through `cn`.

A `data-slot` anchor binds by who reads it. The library selects some anchors itself, through a roving `itemSelector` or a kata `has-[]` rule. A leaf writes such an anchor after the spread and locks it, as `accordion-trigger.tsx` does. Every other leaf writes its anchor before the spread, so a wrapper can re-anchor the leaf it renders. Write the anchor as the native `data-slot` attribute at each layer, never `dataSlot`. The [`no-camel-case-data-slot`](.biome/plugins/no-camel-case-data-slot.grit) Biome plugin gates it.

A key that holds a handler or an object needs both sides, and a spread position keeps only one. So the component destructures the key and resolves it. A handler composes through `composeEventHandlers`: the consumer's handler runs first, and its `preventDefault()` cancels the component's handler. A `style` object merges: `props.style` spreads in first, then the keys that carry the behavior of the component. `menu-item-utilities.ts` is the example for a handler, and `slider.tsx` for a `style` object.

A `ref` is such a key. The component destructures it and joins it to its own ref through the `useComposedRefs` of Motion (`motion/react`). Then the consumer ref and the internal ref both get the node, as in `tab-list.tsx`.

A JSX `key` comes before each spread, or React warns in development that the children have no key. The [`no-key-after-spread`](.biome/plugins/no-key-after-spread.grit) Biome plugin holds the rule and gives the reason.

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

3.12 A unit has one API. Do not add a prop or a key that lets a consumer go around it. An example is a `parts` key on a recipe in place of the `slots` of a unit. Do not add a new primitive that replaces a pattern that works. Extend the pattern ([CLAUDE.md](CLAUDE.md) §1.1). An app does not select the internal `data-slot` anchors of a unit, such as `[data-slot=map-points]`. When no prop gives the result, add a prop to the unit. The [`no-ui-anchor-selector`](.biome/plugins/no-ui-anchor-selector.grit) Biome plugin finds such a selector in the source of the apps and `shared`, minus tests. The [`no-ui-anchor-selector-css`](.biome/plugins/no-ui-anchor-selector-css.grit) plugin finds it in their stylesheets. A unit is correct with no helper, provider, or setup that each app must add. Fix a defect of a unit in `ui`, or in its dependency, as the patch of `react-dom` does for the quick taps of iOS (#3692).

Do not add a flag or an opt-out for a case that one rule of the unit can cover. Change the rule, so that each consumer gets the correct result.

3.13 The first paint is the final layout. Hydration does not move, resize, or scroll what the server markup painted. A component does not get a script that runs before the paint to make this true. Use CSS first: a container query, a media query, `@supports`, or `scroll-initial-target`. A size from the markup is also CSS. A value that the server cannot know gets a placeholder of the same size. The content fills it after hydration. A value that only the browser can read waits on `useHydrated` (§3.10), so the hydration render has the markup of the server. A function that runs on a server and renders no React is in `ui/server`. An example is `formatDateText`, which writes the text of a date for the first paint. A value that depends on the day or the clock of the reader shows a skeleton (§3.7). A collapsing `Breadcrumb` fits its trail with CSS. The crumbs that the row cannot hold wrap out of sight behind one `…` mark. Thus the server paints the fit. A script does not move or scroll content after the paint.

The first paint also has the whole shell. A browser paints the HTML of a page while it parses it, and the HTML can come in parts. Thus a frame can show half a page. In the apps, `AppProviders` puts an empty `template` mark at the end of the shell. A `link` with `rel="expect"` and `blocking="render"` in the head names that mark. The browser holds the first paint until it parses the mark. A browser without support for the link paints as before. A Suspense boundary streams after the shell, as before.

A setting that the reader stored is the one exception, because it changes the root element of each page. The theme, the density, the motion, and the sidebar are such settings. Each setting has a copy in a cookie. The server reads the cookies and writes the marks of the settings on the root element of the HTML (`rootMarks`, §3.10). The docs server does this, and selects the HTML of the locale in the same step. A Next.js app cannot read a cookie in its root layout, because the read makes each route dynamic. Thus the server of each app (`shared/server`) writes the marks on the HTML that Next.js sends. Thus no page has a script for the paint, and a `dark` variant follows the OS while the root has no theme class. `next dev` has no such layer, so there the settings apply at hydration. The one inline script of the docs recovers a page whose module files fail to load (`StaleBuildScript`). It must listen before a module file can fail, so it cannot load as a file.

3.14 A failure state of a unit shows a short message in muted text, such as "Couldn't load this PDF". The reason that follows uses the words of the reader. It does not show a status code, the name of an exception, or a hint to fix the network.

## 4. TypeScript

4.1 In place of `any`, use `unknown` with narrowing, generics, or a precise type. Type external responses at the fetch boundary. Biome's `noExplicitAny` gates the first rule as an error.

4.2 Use `type` aliases for props and data shapes; never `interface`. Co-locate small ones, extract to `types.ts` once shared or large. An augmentation in `declare global` or `declare module` is the one exception, because only an `interface` merges. The [`no-interface`](.biome/plugins/no-interface.grit) Biome plugin holds this rule.

4.3 `ComponentProps<'tag'>` is the only native-prop base. It carries `ref`, so a props type never declares a `ref` beside it. A component that does not forward the ref omits it (`Omit<ComponentProps<'div'>, 'ref'>`). A component that renders more than one element keeps an element-agnostic base, because the arms are not mutually assignable. An imperative handle declares `ref?: Ref<<Name>Handle>` after that omit. A component takes `ref` as a prop, never through `forwardRef`.

A barreled props type whose component renders an element takes the `ComponentProps<'tag'>` of that element, so a consumer can pass `id`, `aria-*`, `data-*`, and `ref`. A skeleton mirrors the explicit props of its real component, so it takes no base (§3.7). A component that renders no element of its own, such as a root that only provides context, takes no base.

Do not declare a key again when the base gives it. `Omit<ComponentProps<'div'>, 'className'> & { className?: string }` gives the same type as the base alone. When you declare a key that the base gives, change its type or its optionality. Or give it a doccomment that says what the key does in this component.

`props-base-boundary.test.ts` and Biome's `noReactForwardRef` gate the rule. The boundary test lists each exemption with its reason, and each component with two elements that keeps an element-agnostic base.

4.4 A variant axis reaches props from the recipe that declares it: `size?: ButtonVariants['size']`, `SkeletonProps<NonNullable<ButtonVariants['size']>>`. A `size` prop takes `ScaleStep` with the scale that its kata exports (§5.5). Never repeat an axis union in a second place; the `no-respelled-orientation` Biome plugin pins the orientation axis.

4.5 Props live beside the component that takes them. A barrel reaches a type at the module that declares it, never through a component that re-exports it. Every barreled component ships its `<Name>Props`.

4.6 A barrel names each symbol that it re-exports, once for each source module. A type rides the statement of its module with the inline `type` modifier (`export { Button, type ButtonProps } from './button'`). A module that exports only types takes `export type { … } from`. Never `export *`. `barrel-export-boundary.test.ts` and Biome's `noReExportAll` gate the rule.

4.7 A module constant that holds a fixed string, number, or regex takes `UPPER_SNAKE_CASE`, as `SEPARATOR` and `MINUS_SIGNS` do. A fixed `Set` takes it too. A recipe part, a cache, and a value that changes take `camelCase`. An object or an array table follows the form of its file. The [`no-camel-case-fixed-constant`](.biome/plugins/no-camel-case-fixed-constant.grit) Biome plugin finds a fixed value with a `camelCase` name. The route segment config of Next.js keeps its names, as `instant` does.

4.8 Biome's `noExcessiveCognitiveComplexity` is an error in the source of `ui`, `apps`, `auth`, and `shared`. Tests and benchmarks are out of its reach. Split a function that breaks the rule. Do not suppress it. Biome's `noNestedTernary` is an error in each file of `ui`, the tests and benchmarks included (§8.4).

4.9 A prop takes the name that the table gives for its idea. Use the name in each component that has the idea, and do not use the alias in the last column:

| Idea | Name | Not |
|---|---|---|
| The value of a control | `value`, `defaultValue`, `onValueChange` | `onChange` for a value callback |
| The open state of a disclosure | `open`, `defaultOpen`, `onOpenChange` | `isOpen` |
| A part that does not operate | `disabled` | `isDisabled` |
| A value that the reader cannot change | `readOnly` | `isReadOnly` |
| An action in progress | `loading` | `pending` |
| A close button on the part | `closable` | `dismissible` |
| The level of a heading | `level`, or `<part>Level` when the level belongs to a part, as the `titleLevel` of a Dashboard, with the type `HeadingLevel` | A union `1 \| 2 \| 3 \| 4 \| 5 \| 6` written by hand |
| The semantic kind of a message | `severity`, with the type `AlertSeverity`, a union that adds to it, or a part of it, such as the validation `Severity` | A union with another kind for the same idea, such as `danger` |
| The density step | `size` (§4.4) | |
| The style of the part | `variant` | |
| The palette color | `color` | |
| The element that takes focus when an overlay opens | `initialFocus` | |
| The element that takes focus when the part closes | `returnFocusTo` | `finalFocus` |
| A change of a state that a key `x` holds | `onXChange`, as `hoverDate` and `onHoverDateChange`. With `defaultX`, the three keys share the name, as `activeHighlightId`, `defaultActiveHighlightId`, and `onActiveHighlightIdChange` | `onX`, as `onHoverDate`. A callback with another name beside `x` and `defaultX`, as `onActiveHighlightChange` |
| More than one open or selected part at once | `multiple`, a boolean that discriminates `value` | `type: 'single' \| 'multiple'` |
| Only the rows in view are rendered | `virtualize` | `virtual` |
| A time in milliseconds | A bare name: `delay`, `duration`, `timeout`, `interval`, `debounce` | A unit in the name, as `debounceMs` |
| The pointer or keyboard activation of an item | `on<Thing>Click`, as `onRowClick` and `onDayClick`. A keyboard activation is a DOM click too | `on<Thing>Press` |
| The close of an enclosing surface when an item acts | `closeOn<Event>`, default `true`: `closeOnAction`, `closeOnSelect`, `closeOnClick` | `preventClose` |
| A function that makes the text of a number | `formatValue`, as on Odometer and on TimeAgo, whose function gets the age in milliseconds | `format`, which holds a spec such as a token or `Intl` options |
| The grip that starts the drag of a part | `handle`, as on Drawer, Sheet, `GridReorderOptions`, and a List with `onReorder` | `sortable` beside `onReorder`. A `sortable` with no `onReorder` lets a part sort by value and keeps its name, as `GridColumn.sortable` does |
| A feature that a consumer can switch on, switch off, or tune | One prop, `feature?: boolean \| <Owner><Feature>Options`, that the component reads through `resolveOption` | `<Options> \| false`. An options type that ends in `Config` or is a bare noun, such as `Crosshair`. A sibling prop that has an effect only while the feature is on, such as `clearLabel` beside `clearable` |

A feature prop follows these rules:

- `true` gives the defaults, and `false` switches the feature off. An absent prop gives the default state of the feature, which the TSDoc states with `@defaultValue`.
- A value that has an effect only while the feature is on goes into the options object. It is not a sibling prop. Examples are a label, a tooltip flag, a swipe flag, and a detail function.
- One shorthand arm is permitted for the key that consumers set most, such as a legend placement (`legend="bottom"`) or the content of a `TooltipProp`.
- A component reads the prop through `resolveOption(value, defaults)` (`utilities/resolve-option.ts`). The function gives the merged options, or `null` when the feature is off. A component does not write its own `typeof x === 'object'` check. A prop with a shorthand arm first changes the shorthand into its options object, such as `'bottom'` into `{ placement: 'bottom' }`. That check of the shorthand is the only check of the type that the component writes. A `TooltipProp` reads through `resolveTooltip`, because a `ReactElement` is an object too.
- The opposite spelling `Options | false` (on by default) becomes `boolean | Options` with `@defaultValue true`.

`prop-vocabulary-boundary.test.ts` holds each row that has an entry in the last column, except the `onChange` row, because a native `onChange` is correct on an input. It also holds the feature row. Its `PENDING_OPTIONS` list names each current break with the pull request that removes it.

## 5. Styling

5.1 Tailwind v4 utilities, composed with `cn()` via `ui/core` (clsx + tailwind-merge). Do not write `@apply` or `@utility` in a stylesheet. A custom utility comes from a Tailwind plugin in `core/`, as the density and the touch gap utilities do.

5.2 Visual variants come from a component's recipe, consumed through its props.

5.3 Spacing, sizing, and color use the named scale and palette tokens, not magic pixel or hex values. The ring-compensated formula `calc(--spacing(v)-1px)` has one home, the ring utilities in `core/density/utilities.ts`. A class reaches it through `p-ring-*` and its relatives. The [`no-inline-spacing-calc`](.biome/plugins/no-inline-spacing-calc.grit) Biome plugin holds the rule in `ui`. A class in the shape `p-{ma}`, `m-{ma}`, or `gap-{ma}`, such as `p-md`, is not a Tailwind utility. Map each stop of the spacing scale (`Ma`) to a native class (`p-3`, `gap-2`) through a static `Record<Ma, string>`. The [`no-renamed-spacing-utility`](.biome/plugins/no-renamed-spacing-utility.grit) Biome plugin holds the rule in `ui`.

5.4 An app renders a link with `Link` from `ui/link`, not with `next/link`. `UIProvider` registers `next/link` under it, so client navigation stays. Biome's `noRestrictedImports` holds the rule in `apps`. An app renders an image with `next/image`, not with `<img>`. Biome's `noImgElement` holds that rule outside `ui`.

5.5 In `ui`, a ramp is the one place that writes a value for each density step, for example `density-p-[1,2,3,4,5]`. A ramp has five values, from `xs` to `xl`, and it lives in `recipes/kiso/dan/`. `src/core/density/geometry.ts` gives the formula of each ramp. A kata makes the size scale of its component from its ramps with `defineScale`, and exports it. The component types its `size` prop with `ScaleStep`, and its skeleton takes the same scale. A JS reader resolves its step with `useDensityStep`, and reads a value at the step with `rampValue` or `geometry.ts`. Do not pick or clamp a step by hand. `density-geometry.test.ts`, `size-scale-boundary.test.ts`, and `browser/geometry/size-steps.test.tsx` hold the rule.

5.6 An app, the docs app of `ui`, and `shared` write no `gap-*` or `space-*` class. A layout with a gap is a structure unit (Flex, Stack, Columns, or Split), and its `gap` prop steps with density. A class has the same length at each step. `app-gap-boundary.test.ts` holds the rule.

5.7 In Places, an icon-only `Button` uses `variant="bare"`, so each icon button of the app has the same look. An `IconButton` there takes `variant="bare"` or no `variant`. The [`require-bare-icon-button`](.biome/plugins/require-bare-icon-button.grit) Biome plugin holds the rule.

An icon-only control in `ui` is an `IconButton`. A `pressed`, `defaultPressed`, or `onPressedChange` prop makes it a toggle, which sets `aria-pressed`. Without one of them, it is an action, such as Close or Remove, and it sets no `aria-pressed`. A toggle keeps one accessible name, and `aria-pressed` gives its state.

5.8 In `ui`, a class on the inline axis uses a logical side, not a physical side. Examples are `ms-`, `pe-`, `start-`, `border-s`, `rounded-e`, and `text-start`. A class string with an `rtl:` sibling states each direction itself. A site that is physical on purpose carries a suppression with its reason. The [`no-physical-side`](.biome/plugins/no-physical-side.grit) Biome plugin holds the rule.

5.9 In `ui`, a component whose layout changes at a viewport breakpoint takes that axis as a `Responsive<T>` prop, as the structure units do. Its default names size classes through `adaptive`, such as `adaptive({ compact: 'vertical', medium: 'horizontal' })`, and never a breakpoint. `SIZE_CLASSES` in `utilities/responsive.ts` ties `compact` to the base, `medium` to `sm`, and `expanded` to `lg`. The kata writes the unprefixed classes of each value once, in a table: a responsive axis in a unit, or `resolveVariant` outside one. Each value of a table, and each compound rule that reads the axis, writes the same properties on the same selectors. A JS reader that must agree with the layout reads the prop with `useResponsiveValue`. Each class in `ui` is mobile-first, so do not write a viewport `max-*:` prefix. A container query, such as `@max-sm/name:`, stays legal. `responsive-variants.test.ts` and `mobile-first-boundary.test.ts` hold the rules.

5.10 In `ui`, a part that shows a state or an edge only with a background or a box-shadow keeps a paint under forced colors. Kiso owns each ring, so a kata, a component, or a module writes no ring width with no gate. It takes an edge from `sen.ring` (`default`, `inset`, or `line[width]`) and a focus ring from `sen.focus`. A row whose control has the focus takes `sen.focus.within`. A gap around an element, such as the gap of an Avatar group, is an outline, not a ring. A part that has no ring takes one entry of `sen.forced`. A fill or a bar that shows a value or a selection takes `mark`. A grip or a bar that the reader sees only as its background takes `shape`. A surface or a track takes `outline`. A ring behind another gate, such as `data-active`, writes the four outline classes behind that gate. A fallback writes `outline-solid`, not a bare `outline`. Only an invalid ring keeps a mark under forced colors (`forced.invalid`). `forced-colors-boundary.test.ts`, `recipes/forced-colors.test.ts`, and `browser/forced/forced-colors-indicators.test.tsx` hold the rule. A browser case of forced colors goes in `browser/forced/`, and does not emulate forced colors.

5.11 In `ui`, a panel that swaps or opens in place does not change the width of its host. Examples are the panels of Accordion, Collapse, `CurrentContents`, and Stepper. Each such panel takes `contain-inline-size`, so the host width comes from the host and not from the panel. A new surface of this kind does the same. `panel-width.test.tsx` in the browser suite holds the rule.

5.12 In an app and in `shared`, muted text is `<Text tone="muted">`, with `as="span"` inside a line. A part that is not text, such as an icon or the class of a component, takes the same rung: `text-zinc-500 dark:text-zinc-400`. A part of ui keeps its own ink, such as the description of a list row, which sits on a hover wash. No text is fainter than the muted rung, because the muted rung is the lightest ink that keeps the AA contrast on the page surface. The neutral palette is zinc, as in ui. The [`no-faint-text-color`](.biome/plugins/no-faint-text-color.grit) Biome plugin finds a lighter zinc rung in the light mode and a `gray` class.

5.13 An icon comes from `lucide-react` by its own name, the name that the site of lucide shows, not an old name such as `AlertTriangle`. The `Icon` form of a name, such as `MapIcon`, is correct only where the own name hides a global, such as `Map`. In `ui`, a file gives the icon to `Glyph` (`<Glyph icon={X} />`) or to `Icon`, and never renders it as a tag. An app can replace each icon of `ui` through `<UIProvider icons>`. Thus add the name of a new icon of `ui` to `GlyphIconName` in `primitives/glyph/types.ts`. The apps and the docs render the icon as a tag. Each action has one icon: `Pencil` to edit, `Trash` to delete, and `Settings` for settings. The X close of a panel header comes from its `closable` prop. `glyph-boundary.test.ts`, `icon-name-boundary.test.ts`, and `panel-close-boundary.test.ts` hold the rules.

5.14 An element that rests in view does not fade its opacity, because WebKit can move it by a device pixel during the fade. A state change on a resting element, such as a disabled dim, takes effect at once (`hannou.disabled`). A part that must ease in or out changes its scale or its color, not its opacity. Do not use `will-change` to keep a fade on one layer (#4273). `resting-fade-boundary.test.ts` holds the rule, and lists each file whose opacity transition is on a part that eases.

5.15 A component does not calculate contrast at run time to choose a color. It takes a fixed look whose contrast holds for each input, such as a white mark with a black outline. A test proves the ratio with the contrast utilities, such as `contrastRatio`, `readableInk`, and `WCAG_NON_TEXT` (#4265).

## 6. State & data

6.1 No global state library. Cross-cutting state is React Context, which the root layout of each app provides (`AppProviders` from `shared/providers`). Biome's `noRestrictedImports` keeps the common ones out of `apps`.

6.2 Server data is fetched in Server Components or `'use server'`. They forward the session cookie of the request and resolve the gateway origin server-side.

6.3 Client fetches hit same-origin `/api/*` or `/auth/*` paths. They never call the gateway or handle tokens directly. In an app wrapped in `withAuth`, both prefixes rewrite to the gateway. The rewrites are in the `fallback` phase, so a route handler of the app serves its own path first. The `proxy.ts` of the app gates `/api/*` by the session cookie and leaves `/auth/*` open, because sign-in and register run before a session exists. Sign-in is optional in the numbers app, so its proxy gates no route, and an API route that needs a session answers `401` without one. A file upload is the one fetch to another origin. The client gets a signed address from a service through `/api/*`, and sends the file to that address, not through the gateway.

The `no-client-gateway-access` Biome plugin gates the rule. It also keeps a runtime `auth` import out of a `'use client'` module.

6.4 A client request to `/api/*` goes through TanStack Query. A `<feature>-api.ts` file holds the requests, and a `<feature>-queries.ts` file holds the query keys and the `use<Thing>()` hooks. When a server page fetches the data first, wrap its read in `seed`, and spread `seededQuery` of it into the query (`shared/queries`). Do not give it as a plain `initialData`, which fills only an empty entry. The exception is data that does not change while the app runs, with a `staleTime` of `Infinity`, such as the county shapes of Elections. A copy of that data from an earlier read is the same data, and other readers share its entry. A plain `initialData` is therefore correct. The `gcTime` of `0` of `seededQuery` drops the shared entry. A mutation writes its result into the cache with `setQueryData`.

## 7. Forms

7.1 Forms compose `ui/modules/form`, which owns form state via `useSyncExternalStore` and accepts optional schema resolvers for validation. `form` is a module. Its filter bar, `FormFilters`, binds controls in the same way.

The bindable controls read a form through `primitives/form`, an internal contract below the components. `Form` and `FormFilters` each provide the contract, and the barrel of the module re-exports its public hooks. Thus a component never imports the module. While a `Form` submits, it locks its parts. It sets the submit lock of Control for its own fields (`ControlSubmitLock`). `useControlLock` gives that lock or the lock of a `ControlScope`, such as a read-only `Fieldset`, which knows nothing about forms. A scope ORs its lock with the scope around it. The Control cascade (`useControlProps`, `useControlFieldContext`) makes each field read-only, and each `Button` is inert but keeps the focus. A `Button` that must stay live takes `lockable={false}`. A drag surface reads the lock as it reads `disabled`. Its grip and its keys start no move, and a drag that runs when the lock arrives ends as a cancel and commits nothing new. This holds in `Kanban`, `Dashboard`, `Grid`, `List`, and `QueryBuilder`. The setter of `useFormField` reads the same lock at the field, refuses a write, and returns `false`. A part outside the module writes a field only through that setter, and `form-write-boundary.test.ts` holds the rule.

7.2 Bindable controls take `name` to bind their value to the enclosing form field. Resolution order on every control: an explicit `value`/`checked` prop wins, then the bound field, then internal (uncontrolled) state. Consumer change handlers fire in every mode. A bound field ignores the control's `defaultValue`/`defaultChecked`; `Form.defaultValues` is the single source of truth. The cascade lives in `useFormValue` (value-typed controls), `useInputValue` (Input, Textarea), and `useFormToggle` (Checkbox, Switch): new bindable controls compose one of these, never a bespoke branch. `useFormValue` and `useFormToggle` live in `primitives/form`.

7.3 In value props, `undefined` leaves the control uncontrolled; `null` keeps it controlled with no current value. A control on `useControllable` stays controlled after its first value, and a later `undefined` reads as `null`. Its change handler fires only for a change.

## 8. Naming

8.1 kebab-case files/directories; PascalCase components; `useCamelCase` hooks (`use-*.ts`); PascalCase types with a contextual suffix (`<Component>Props`, `<Thing>Option`, `<Feature>State`). Biome's `useFilenamingConvention` pins the file names. The option, parameter, and result types of a hook take no `Use` prefix: `TagInputOptions`, not `UseTagInputOptions`. The [`no-use-prefixed-type-name`](.biome/plugins/no-use-prefixed-type-name.grit) Biome plugin holds the rule in `ui`.

8.2 Feature folders mirror their route segment. Co-located helpers carry intent-revealing suffixes: `<feature>-api.ts`, `types.ts`, `constants.ts`, `utilities.ts`.

8.3 A provider takes its name from what it holds. `<Unit>Provider` holds the full state of one unit, as `ToastProvider` does. `<Unit><Thing>Provider` registers one kind of thing for a unit, as `ChatEmbedProvider` and `DashboardWidgetProvider` do. A registry takes its props from a `<Unit><Thing>Registry` type in the `types.ts` of the unit. A provider that serves one unit stays in the directory of that unit. `ui/providers/*` holds only the providers that many unrelated components read. A context and its value type take the name of the component that provides them, not of the module, as `GridHeadContextValue` does for `GridHead` (#3450).

8.4 A binding takes a full word, as short as its meaning allows. The repository has one form for each common binding. Use `event` for an event, `error` for a caught error, and `index` for a position in a list. Use `prev` and `next` for the values before and after a change. Use `el` for an element with no more specific role, and the role name where one exists (`trigger`, `row`). Use `i` and `j` only for a plain `for` counter, and `ctx` only for a canvas or test context.

A name does not repeat what its scope already says. In `use-scroll-lock.ts`, write `prevOverflow`, not `scrollLockPreviousOverflow`. A file-private function in `use-grid-fill-handle.ts` is `createHandle`, not `createGridFillHandle`. [`name-scope-boundary.test.ts`](packages/ui/src/__tests__/boundary/name-scope-boundary.test.ts) finds a file-private function that repeats two or more words of its file name. Drop `resolved`, `current`, and `internal` unless a sibling binding needs the word to tell two values apart. Name a binding for what it holds: a response envelope is `body`, not the name of a field in it.

A handler that fills an `onX` key by shorthand keeps the name `onX`. A handler that a prop takes by name is `handleX`, unless a name that says what it does is clearer, such as `closeOnLeave`.

Split a declaration that does more than one thing into named steps. A nested ternary is one such declaration. A condition that changes between `&&` and `||` two times, such as `a && (b || (c && d))`, is another: give its inner group a name. A condition that changes one time, such as `a && (b || c)`, stays as it is. Keep the order of evaluation. §4.8 gives the gate for a nested ternary. The [`no-twice-mixed-condition`](.biome/plugins/no-twice-mixed-condition.grit) Biome plugin gives the gate for a mixed condition.

The [`no-abbreviated-binding`](.biome/plugins/no-abbreviated-binding.grit) Biome plugin holds the clipped forms (`e`, `err`, `idx`, `cb`, and the rest of its list). Where a name follows a series or a payload key that the code does not own, suppress the diagnostic and give the reason.

8.5 A function name tells what the function gives or what it does.

A query gives a value and has no other effect. Give it the name of its value, as `Object.keys` and `Math.max` do: `chatBranches(tree)`, `embedCount(content)`, and `linearScale(options)`. The call then reads as the value. A variable and a data name are also nouns.

A command has an effect, so its name starts with a verb. A command writes state, the DOM, or storage. It can also read an outside source, start a timer, or add a listener.

A verb tells one kind of work:

- `create` makes an object that keeps state, as a store or a registry does.
- `get` reads a value by its key, as `Map.get` does.
- `read` reads the DOM, a file, or raw input.
- `measure` reads the geometry of an element.
- `describe` names a DOM node.
- `find` searches, and can find nothing.
- `resolve` selects the value that applies from options and defaults.
- `parse` splits raw input.
- `format` makes text.
- `build` makes a structure.
- `to` changes a value into a different form, as `toString` does.

A query takes one of these verbs only when its noun does not tell that work.

The prefixes `is`, `has`, and `same` are for a function that gives a boolean. `same` compares two values, as `sameDay` does. Do not use these prefixes for a function that gives a different type. A boolean query can also start with a modal word, as `canSubmitDraft` and `willThin` do.

The prefix `in` names a place. A predicate with `in` tells if a node is inside the place, as `inGrid` does. A function with `in` can also put a value in a context, as `inEnglish(element)` does.

In one file, the functions that do the same kind of work take the same form. In the grid menu file, each function that gives menu items is a noun, as `sortMenuItems` and `columnMenuItems` are.

A test fixture starts with `make`, as `makeQueryTree` does.

Do not add a verb to a clear query, and do not remove a verb only to make a noun.

Do not write `isSameDay`, `isInGrid`, or `valuesEqual`. The [`no-alternate-predicate-binding`](.biome/plugins/no-alternate-predicate-binding.grit) Biome plugin finds these forms.

A boolean value takes no `is` when its word is an adjective, as a prop does: `transposed`, `controlled`, `empty`. The bare word must be free in the scope. Keep `is` for a noun (`isArray`) and for a word that is taken (`isDisabled` beside the `disabled` prop, in `stepper-step.tsx`). Keep a name that a library gives (`isDragging`). Do not make up a weaker word only to drop `is`. Rename a name only when the new name is clearer.

Do not end a name with `Of`, as `rowOf` does. A query takes the name of its value, so the preposition adds nothing, and a command names its work with a verb. A lookup table is not a function. Give it the name of its value and of its key, as `sectionByPath` does. A type also does not end with `Of`. A type does not get data, so it does not start with a verb. Give it the shortest noun for the type that it gives, as `Root` does.

Use the shortest name that still tells what the function does (§8.4). A name does not repeat what its file tells, so the column sizer reads its environment with `readEnv`, not `readSizerEnv`. An export keeps a word only when an importer needs that word to tell the export from a different name, as `resolveStackMode` and `resolveStackAxis` do. The [`no-of-suffixed-binding`](.biome/plugins/no-of-suffixed-binding.grit) Biome plugin finds an `Of` suffix on a value or a type in the apps and the packages.

8.6 A recipe object puts the members of one concept under one key. Write `mark.stagger = { span, delay }`, and read `mark.stagger.delay(index, count)`. Do not write `mark.staggerDelay` and `mark.staggerSpan`.

## 9. Imports

9.1 In apps, the `@/*` alias maps to the source root: `src` in `elections`, `numbers`, `places`, and `picks`, and `app` in `admin`. Use the alias in place of a deep relative chain, that is, three or more `../` segments.

From `packages/ui`, import per-component entries (`ui/button`, `ui/dialog`) plus `ui/core`, `ui/hooks`, `ui/layouts`, `ui/modules/*`, `ui/structure/*`, `ui/primitives/*`, `ui/providers/*`, and `ui/server`. A module or a structure unit has one path, the nested one, such as `ui/modules/form` or `ui/structure/stack`. No root barrel. `src/types`, `src/recipes`, and `src/utilities` stay package-internal, reached by relative import; `internal-barrel-boundary.test.ts` holds `./types` off the `exports` map.

9.2 A file holds what its name says. In `ui`, a `types.ts` file and each file in `src/types` export types only. A constant goes to a constants file, such as `map-constants.ts`, or beside the one component that reads it. A function goes to a helper file. `types-file-boundary.test.ts` gates the rule.

9.3 Import a name from the file that declares it. The one exception is a name that another unit declares in its main file or in a component file. It comes through the barrel of that unit, because those files are the private layout of the unit. A component file is a `.tsx` file other than `context.tsx`, or a `slots.ts` file. The shared folders are `core`, `hooks`, `types`, and `utilities`. Each file in them is its own home, so no file in `ui` imports the `core` or `hooks` barrel, which are for the apps. `types` and `utilities` have no barrel. `core-home-boundary.test.ts` holds what goes in `core`, and each other shared helper goes in `utilities`. Only a barrel re-exports, so each name has one path in. The entry of a lazy chunk, which another file loads with `import()`, also re-exports the modules of its chunk. `recipes/` keeps the rules of its README. `import-home-boundary.test.ts` gates the rule.

9.4 A layer that only some uses of a unit need loads in a chunk of its own, through `import()`. No static import from the unit reaches the layer. Examples are the `@dnd-kit` layer, the dialogs, and the editing layer of `Grid`, and the editor of `Wysiwyg`. [`grid-lazy-boundary.test.ts`](packages/ui/src/__tests__/boundary/grid-lazy-boundary.test.ts), [`list-dnd-boundary.test.ts`](packages/ui/src/__tests__/boundary/list-dnd-boundary.test.ts), and [`wysiwyg-lazy-boundary.test.ts`](packages/ui/src/__tests__/boundary/wysiwyg-lazy-boundary.test.ts) walk the static module graphs. `grid-editing-load.test.tsx` counts the loads of the editing layer.

## 10. Testing

10.1 Test locations:

| Scope | Location |
|---|---|
| App | `apps/<app>/src/__tests__/**/*.test.ts` |
| `ui` component | `packages/ui/src/__tests__/` |
| `ui` docs app | `packages/ui/src/docs/__tests__/` |
| `auth`, `shared` | `packages/<package>/src/__tests__/` |

In each test tree, a test goes in the folder of the kind of its unit, such as `hooks/` or `modules/`. Its file name starts with the name of the unit or of its file. A helper goes in `helpers/`, and a setup file goes in `setup/`.

10.2 Component tests render through the library's test renderer and query by `data-slot`. New components expose stable `data-slot` anchors and a filename-matched export. Read one slot that must be there with `getSlot` (`helpers/slot-queries.ts`), not with `present` around a `querySelector`. The [`no-hand-written-get-slot`](.biome/plugins/no-hand-written-get-slot.grit) Biome plugin holds this rule in the `ui` tests.

10.3 **Don't drive third-party async lifecycles** (fetch, virtualization, floating-ui, pdfjs) in tests. They flake on CI. Test the synchronous seam (a reducer, a callback, a typed harness), or skip with a stated reason.

10.4 While you edit, run a scoped subset (`test:changed` or `test:related`), as [CLAUDE.md](CLAUDE.md) §3.4 requires. Give `test:related` each path relative to its package, because pnpm runs the script there. A run that finds no test file fails, so a wrong path or a file with no test does not pass as a check.

10.5 A guarantee that holds for every component of a kind goes in the shared corpus (`a11y/cases`), and a sweep gate asserts it. One new corpus entry then buys every gate. Behavior specific to one component goes in its own test file.

An assertion that reads the DOM tree runs under jsdom: roles, attributes, events, and focus order. An assertion that reads layout, computed style, or color runs in the browser suite (`test:browser`): contrast, target size, geometry, and focus traps. A test that reads no DOM at all opens with `// @vitest-environment node` and runs with no window. `node-environment-boundary.test.ts` holds the docblock and the DOM use of the file in step.

A test whose subject is geometry goes in the geometry category, which `test:geometry` runs. A test that measures the boxes of a real layout goes in `browser/geometry/`, the `geometry` instance of the browser suite. When the subject is a coarse pointer, the test goes in `browser/coarse/`, the `coarse` instance. Its page has a touch screen, so the real `pointer-coarse:` rules apply. Do not copy a coarse rule or set the floor with a stylesheet in another instance. A test of a pure calculation on coordinates, boxes, or shapes goes in `geometry/`, the `geometry` project, which runs in Node. State each tolerance with the geometry matchers (`toContainBox`, `toMatchBox`, `toBeNear`) and a named value: one from `helpers/geometry/tolerance.ts`, or a file constant that gives its reason. `geometry-tolerance-boundary.test.ts` stops `toBeCloseTo` and a comparison through `Math.abs` in the three geometry folders.

A browser test whose subject is the result for a reader who asks for reduced motion goes in `browser/reduced-motion/`, the `reduced-motion` instance, which `test:reduced-motion` runs. Its page asks for reduced motion, and Motion is real. Thus the hooks, the `motion-reduce:` and `motion-safe:` rules of the CSS, and Motion all read the platform setting. Do not stub `matchMedia` with the reduced-motion query in a browser test: the stub reaches only the hooks. A case of the Motion setting of `AppearanceProvider` stays in its instance and adds the root class with `holdRootClass`.

10.6 A browser test starts at the viewport that `vitest.browser.config.ts` declares. Vitest resets the page to it before each file, so a file inherits no size from the file before it. A file whose geometry needs another size states it once, as `beforeAll(() => page.viewport(w, h))`. `test-isolation-boundary.test.ts` holds that placement. A call inside an `it` reaches the later cases of the file, and nothing restores the size there.

10.7 The `ui` tests also run with the React Compiler on (`test:compiler`, `vitest.compiler.config.ts`), and CI runs them in a job of its own. The compiler caches a value on the identity of its inputs, so render code must not read a mutable object. `use-grid-table.ts` is the only grid module that reads the TanStack table during render. Only an action or an effect reads the engine handle, and [`engine-handle-boundary.test.ts`](packages/ui/src/__tests__/boundary/engine-handle-boundary.test.ts) holds that rule. The [`no-value-import-from-tanstack-table`](.biome/plugins/no-value-import-from-tanstack-table.grit) Biome plugin stops a value import from TanStack outside that module and its `engine` folder.

The dependency list of a memo names what its value reads, never an extra key to force a recompute. When the content of a value decides, and not its identity, hold the value with `useStableValue` from `src/hooks/use-stable-value.ts`, and list the held value. An effect also lists only what it reads. When a change must run an effect again, make the effect use the changed value. Give the value to the function that the effect calls, or derive the condition of the effect from it. Another way is to compare it with the value that the last run saw. Do not suppress the lint with a `biome-ignore`, and do not read a value for nothing (`void key`). Force a style flush with `forceStyleFlush()` from `utilities/force-style-flush.ts`, never with a bare property read, which the compiler removes. The [`no-unused-layout-read`](.biome/plugins/no-unused-layout-read.grit) Biome plugin and [`compiler-opt-out-boundary.test.ts`](packages/ui/src/__tests__/boundary/compiler-opt-out-boundary.test.ts) hold these rules in the packages and the apps.

`useFloating` gives a new `context` object on each move of the panel. A callback that reads only members of `context` lists those members, not `context`, or each move renders its readers again. `context.onOpenChange` keeps one identity for the mount, so a list can name it alone. The [`no-whole-floating-context-dep`](.biome/plugins/no-whole-floating-context-dep.grit) Biome plugin holds the rule in `ui`.

The `ui` package keeps its manual `useMemo` and `useCallback`. The jsdom suite, the docs site, and an app that does not compile run `ui` with the compiler off. There, the manual memo is the only memo. Remove it only when each of them compiles `ui`.

10.8 The compiler skips a function that breaks one of its rules, and that function loses its memoization. The `skips` project of `test:compiler` fails on each skip in `ui`. Fix a new skip. If you cannot, add a function-level `'use no memo'`, give the reason in its TSDoc, and add the function to the list in [`compiler-opt-out-boundary.test.ts`](packages/ui/src/__tests__/boundary/compiler-opt-out-boundary.test.ts).

Two causes are common, and each has a local fix. When a hook gives an object that holds a ref, the compiler reads each property of that object as a ref. Destructure the ref where you call the hook. When a `useCallback` or a `useMemo` calls an effect event, the compiler reads the event as a dependency. A new event comes on each render, so the list cannot name it. Use `useStableEvent` from `src/hooks/use-stable-event.ts` there. Its identity holds for the mount, so the list names it.

Use `useStableEvent` also for each other handler that keeps one identity for the mount and calls the newest props. Such a handler is one that a subscription holds, or one that an effect or a memo lists. Do not keep the newest handler in a ref that an effect writes. A child runs its layout effects first, so it can read the handler of the last commit. React writes the handler of a stable event before each effect of the commit. A caller in the render phase can reach the handler through a setter that another hook passes on. So run a conversion in the browser suite as well as under jsdom before it lands.

10.9 A case that runs longer than its time limit fails, but its body does not stop. JavaScript cannot cancel a pending promise, so the body continues at its next `await` while a later case runs. A write to shared state at that point changes the later case. Vitest aborts the `signal` of the test context before the next case starts. When a case writes shared state after an `await`, take `{ signal }` from the test context. Call `signal.throwIfAborted()` after the last `await` and before the write.

Shared state is the module registry, a global, the environment, and the clock. It is also the mock registry, a spy on a global or a prototype, and a module-scope `let`. A global includes a constructor or a namespace, such as `URL` or `Math`, because a static on it outlives the case. Web storage, the session history, and the attributes, classes, and style of the root and body elements are shared state too. So is the implementation of a mock that a module exports, because `clearMocks` keeps it. Another write to the DOM is out of scope, because `cleanup`, the residue guard, and the page reset of the browser suite undo it.

A helper that writes shared state counts as a write. That includes a helper in the same file and a helper that the file imports from a `__tests__` tree. It also includes a function of the source tree that resets module-scope state, such as `resetDocumentCache`. [`test-isolation-boundary.test.ts`](packages/ui/src/__tests__/boundary/test-isolation-boundary.test.ts) holds this rule.

A `finally` in the case does not run after a timeout while the body waits. Thus a stub that a `finally` restores stays on the shared window. Restore a stub in `onTestFinished`, which runs after a case that times out.

Each project except `integration` keeps one module registry for each worker (`isolate: false`). There, a module mock of one file (`vi.mock`) or a `vi.resetModules()` reaches the files that run after it. Put a global double in `setup/`. A suite that needs its own module mock goes in `boundary/` with no `-boundary` suffix. The `integration` project runs it in a fork. [`test-isolation-boundary.test.ts`](packages/ui/src/__tests__/boundary/test-isolation-boundary.test.ts) holds this rule.

10.10 Each Biome plugin in `.biome/plugins/` has fixtures in `biome-plugin-boundary.test.ts`. A fixture line that ends in `// flag` must get a diagnostic from its plugin, and each other line must get none. A new plugin adds fixtures that it reports and fixtures that it does not report. The gate also proves the `includes` of each plugin in `biome.json`. A new plugin adds an entry to `SCOPE`: a directory in its scope and a path out of it. The gate lints its first fixture at both paths with the real config. A diagnostic message is a plain string with no escape, because Grit garbles the text after an escape.

10.11 A browser test waits for a signal with a deadline through `budget()`, which scales on CI, never for a fixed time. A hold goes through `pause()` in `browser/helpers/wall-clock.ts`, which gives its reason. A `budget()` wait stays below the time limit of its case. `browser-wait-boundary.test.ts` holds the rule. The `Browser stress` workflow (`browser-stress.yml`) runs the browser suite each week under CPU load, with fixed shuffle seeds. A run of `ui` that does not pass prints the command that replays it, with its seed and its shard. A test that fails only on some runs has a cause: find it and fix it. Do not skip the test, and do not run CI again until it passes.

10.12 Each case in `ui` makes at least one assertion at run time. A case that makes none fails, because its pass checks nothing. A type assertion (`expectTypeOf`) does not count: a type case goes in a `*.test-d.ts` file, which `check-types` reads. The `requireAssertions` option of the root `vitest.shared.mts` holds the rule in each suite of the repository. Before each case, that file also restores the spies and the stubs and clears the mock calls. Thus a test file restores nothing itself. The file also shuffles the files of each suite and the cases of each file, with a new seed on each run. Thus an order dependency fails early. Replay a red run with `VITEST_SEED=<seed>`, never with `--sequence.seed`: in `ui`, a flag on the command line replaces the sequence of each project. In `ui`, use the replay command that the red run prints.

10.13 A jsdom case that needs the whole fake clock takes the `clock` fixture of `helpers/fake-clock.ts`. The fixture fakes each clock except `Intl` (#3616). A cache of formatters, such as that of `DateFormatter` in `@internationalized/date`, keeps a fake formatter for the later files of the worker. The fixture moves the clock in `act`, so the React commits that follow are done. Where each case of a block depends on time, call `onFakeClock()` in the `describe` block, never at file level. A case that fakes only some clocks, such as `Date`, names them with `toFake`. The setups restore the spies, the stubs, the environment, and the clock after each case (`restoreTestState`), so a case does not restore them itself. A case stubs an accessor with `vi.spyOn(target, key, 'get')`, and does not save its descriptor to restore it. `stubClipboard` sets the clipboard, which jsdom does not have. [`test-isolation-boundary.test.ts`](packages/ui/src/__tests__/boundary/test-isolation-boundary.test.ts) holds these rules.

10.14 A case times only its own work. The first load of a module transforms and evaluates it. On a busy machine with a cold cache, that load can take longer than the budget of the case or of a `findBy`. The pre-push gate after an edit to a config is such a machine. So when a case starts the first load of a heavy lazy module, load the module at collection. Put a bare `import` of it in the test file, with a comment that names what starts the load. Collection runs under no budget. A hook does not, so do not load the module in a `beforeAll`. The case still runs its own `import()`, which then comes from the module registry. A heavy scan, such as a TypeScript program, also runs at collection (`nodeScan` in `packages/ui/vitest.config.ts`).

A light module does not need an early load, and neither does a module whose imports the setup files already load. Before you add one, measure the case before and after, with a cold cache (`--fsModuleCache=false`) and with other processes on each core. Keep the early load only when the case gets faster.

Do not load a module early when the case tests that load. An example is a gate that loads a module only for an editable grid. A suite that resets the modules before each case (`vi.resetModules()`) loads them again in each case. There, an import at collection still pays the transform one time. An app test reaches another package only through its public entry (§1.1), so it cannot load an internal module of that package early.

10.15 A check of an ARIA id reference names the element, not the id. Use `toControl`, `toHaveActiveDescendant`, `toBeLabelledBy`, and `toBeDescribedBy` (`helpers/aria-references.ts`). To read the element that a reference names, use `ariaTarget` or `ariaTargets`. A literal id that a case gives as a prop stays a `toHaveAttribute` check. The [`no-hand-written-aria-check`](.biome/plugins/no-hand-written-aria-check.grit) Biome plugin holds this rule and the rule of §10.16 in the `ui` tests.

10.16 A check of ARIA state uses the matcher of that state. For `aria-expanded`, use `toBeExpanded` or `toBeCollapsed` (`helpers/aria-state.ts`), and `not.toHaveAttribute('aria-expanded')` for an element that is no disclosure. For the on state of `aria-pressed` and `aria-checked`, use the jest-dom matchers `toBePressed` and `toBeChecked`. For the off state, use `toBeUnpressed` and `toBeUnchecked`, not `not.toBePressed` or `not.toBeChecked`, because jest-dom passes those when the attribute is absent. The matchers of `helpers/aria-state.ts` refuse `not`, so an absent attribute cannot pass as the off state. For `role`, use `toHaveRole`. Do not read the state with `getAttribute(...)` and `toBe`. Assert an attribute with `toHaveAttribute`, not with `hasAttribute(...)` and `toBe`, because then a failure shows the element.

10.17 A jsdom test drives a user through `setupUser` (`helpers/setup-user.ts`), or through the `user` of the `clock` fixture. A case that acts more than once makes one user and keeps it. Thus a held key or a pointer state carries to the next action. The [`no-user-event-outside-setup-user`](.biome/plugins/no-user-event-outside-setup-user.grit) Biome plugin holds this rule in each test tree except the browser tree.

10.18 A test result does not depend on the machine. The root `vitest.shared.mts` sets the time zone to UTC when the config loads, so each worker and each browser page gets it. `setup/locale-guard.ts` of `ui` fails a run that is not in UTC or not in the `en-US` locale. The config writes one warning when Node is not the major version of `.node-version`, which CI runs. A jsdom case of `ui` that fetches a URL that is not local fails (`helpers/fetch-guard.ts`). A local URL has no host, or a loopback host. Give each request a local URL, or stub `fetch` in the case.

10.19 A setup file of a project reaches as little of the source as it can. Vitest runs each file of a project when the import graph of a setup file reaches a changed file. Thus the `unit` project does not load the grid modules in its setup. Each file of `unit` whose static imports reach a grid loader imports `setup/grid-modules.ts` itself, and no other file imports it. [`grid-preload-boundary.test.ts`](packages/ui/src/__tests__/boundary/grid-preload-boundary.test.ts) holds this rule.

## 11. Environment

11.1 [`NEXT_PUBLIC_*`](https://nextjs.org/docs/pages/guides/environment-variables) is client, else server-only. Confine raw `process.env` reads to a config edge. Today two files read it. `env.ts` in the `auth` package reads `BIFROST_URL` and `CLIENT_IP_SECRET`. `server/env.ts` in `shared` reads `PORT`, `HOSTNAME`, and `KEEP_ALIVE_TIMEOUT` for the server of each app image. Other code reaches env through them. Biome's `noProcessEnv` pins it in `apps`, `auth`, and `shared`; `ui` keeps its `NODE_ENV` checks for development warnings.

11.2 New variables get an `.env.example` entry and a typed declaration in the env config.

11.3 The supported browser floor is [`.browserslistrc`](.browserslistrc), and the stylesheet sets it: Tailwind 4 needs Chrome 111, Firefox 128, and Safari 16.4. That floor also covers the ES2023 change-by-copy array methods. A build target does not enforce it: esbuild and SWC downlevel syntax, never instance methods, so a method the floor doesn't cover ships and throws. Reaching below the floor costs a polyfill, not a config change. `lib: ["ES2023"]` stops a newer ECMAScript built-in at type-check; the [`no-api-above-browser-floor`](.biome/plugins/no-api-above-browser-floor.grit) Biome plugin stops a call that the type-check passes, such as a DOM API.

## 12. Documentation

12.1 Public-surface symbols carry TSDoc. Each symbol that a barrel re-exports opens with a doccomment in the house voice ([CLAUDE.md](CLAUDE.md) §2). The doccomment is on a declaration, because an editor shows none on an export specifier or on a destructured tuple. `tsdoc-coverage-boundary.test.ts` holds the rule. The first sentence states what the symbol is. Each prop and each event of a component has a summary, except `className` and `children`. A `@defaultValue` tag is not a summary, and `prop-summaries.test.ts` holds the rule. Add `@param` and `@returns` where the signature is not self-evident. Add `@defaultValue` on a defaulted optional field, `@remarks` for caveats, and `@see {@link …}` for cross-links. Each optional prop whose type is a union of literals has a `@defaultValue` tag, except a density step. The tag is the default as code, such as `'md'`, or a sentence. `default-tags.test.ts` gives the forms of the sentence. A default from the catalog gives its English text in the language of the reader. An example is ``` `'Clear'`, in the language of the reader. ``` `default-value-boundary.test.ts` holds each tag equal to the default that the component or its recipe applies. A number prop that the component holds inside a range has a `@minimum` and a `@maximum` tag. Its prose gives the same range, and the component clamps the value with `clamp`. A prop that has an effect on one kind of device only has a `@media` tag: `phone` (`PHONE_QUERY`) or `hover`. A comment that names a test file, a benchmark file, or a `{@link}` target names something that exists in the package. `comment-reference-boundary.test.ts` holds both references. A comment, a TSDoc block, or a document gives no count that changes with the code, such as the number of files, callers, or tests. Give the reason, not the number. A count of a past event, or of the code next to the comment, does not change.

Do not restate the type or document a self-evident field. A barrel exports a name that an app is likely to use. A name that only `ui` is likely to read takes no barrel entry, also when many files of `ui` read it. Mark a documented helper that no barrel re-exports with `@internal`; the tag and a barrel entry exclude each other. `tsdoc-coverage-boundary.test.ts` and `internal-barrel-boundary.test.ts` gate the rule. Standard: [TSDoc](https://tsdoc.org).

12.2 The curated docs in [`packages/ui/docs/`](packages/ui/docs) are the quick-glance index of the `ui` surface. `COMPONENTS`, `MODULES`, `STRUCTURE`, `LAYOUTS`, `HOOKS`, `PRIMITIVES`, `PROVIDERS`, `SERVER`, and `CORE` index the public surface. `RECIPES` and `UTILITIES` index the package-internal layers (§9.1).

A change that adds, removes, or renames an export updates the matching doc in the same commit. A new component goes in `COMPONENTS.md` under its domain bucket; any other new export gets a one-line summary in its doc. An entry says what the unit is and where to look, in at most 300 characters. The TSDoc of the unit is the one record of its behavior, props, and defaults, so an index does not copy it. `surface-index.test.ts` checks every doc except `RECIPES` for a missing entry, and every doc for a long entry. [`packages/ui/REFERENCE.md`](packages/ui/REFERENCE.md) is the hub, so keep its surface map and its §2 boundary current.

12.3 Audits under [`packages/ui/docs/audits/`](packages/ui/docs/audits) are point-in-time sweeps of one area or one lens, named `{date}-{TOPIC}-AUDIT.md`; a documentation sweep is a `{date}-DOC-AUDIT.md`.

12.4 An audit is a living record while it holds an open finding: resolve each row in place, against the pull request that closed it. Cite the pull request, not a branch commit, because a squash merge discards the branch. Delete the file once every finding is resolved, because the pull requests it names hold the history. Never name an audit from code, or from a document that outlives it; the reference dangles when the audit goes.

A resolution changes the status of the row and cites the pull request, and nothing else. The outcome belongs in the pull request and its commit, which outlive the audit. Change the prose of a row only when a fact in it no longer holds. A mechanism that moved on `main` is such a fact.

12.5 A plan under [`packages/ui/docs/plans/`](packages/ui/docs/plans) records one decision, named `{date}-{TOPIC}-PLAN.md`. It is a living record while a step of it has not landed. Progress lives in the pull requests that carry the work, not in the plan. Delete the file when the last step lands, because the pull requests hold the history. Never name a plan from code, or from a document that outlives it, as §12.4 says for an audit.

Do not mark a step done in the plan. Do not add the result of a step. Edit the plan only when the decision changes. Before you delete a plan, move each fact of it that is still true to a document that lasts. Such a document is [`packages/ui/REFERENCE.md`](packages/ui/REFERENCE.md), a surface index, a module `ROADMAP.md`, or TSDoc.

12.6 A comment gives the reason for the code. It does not record a measured time, such as the time that a build, a test, or a render took. A measured time changes with the machine and with later code, so a comment that keeps it becomes wrong. Write the reason in words that stay true, such as "most of the time of the suite". Put the measurement in the commit message or the pull request, which keep its date. The rule does not apply to a fixed value. Examples are a configured timeout or delay, the 50 ms limit of a long task, and the length of a frame at 60 Hz. A benchmark records its findings in a dated section of [`packages/ui/src/__benchmarks__/browser/README.md`](packages/ui/src/__benchmarks__/browser/README.md), and the file names that section.

12.7 A Markdown file uses standard syntax: CommonMark and GitHub tables. It has no raw HTML, no alerts such as `> [!NOTE]`, and no footnotes.

## 13. Docs site

13.1 The docs site of `ui` (`packages/ui/src/docs`) shows text from four sources. They are the labels that come from names, the shell and the kit, the demos, and the API reference. The API reference is the TSDoc of `ui` (§12.1). The text of each source is clear, short, and consistent. It follows [STE.md](STE.md) where a rule fits a label. Review holds this section.

13.2 Write each title, label, heading, tab, button, column header, and badge in sentence case: "Column manager", not "Column Manager". A proper noun and an acronym keep their capitals, as in "PDF" and "JSON". A value that a demo shows as a label starts with a capital letter: "Active", not "active".

13.3 End a full sentence with a period. Do not end a fragment with a period. A title, a label, a button, a placeholder, a badge, and a column header are fragments. A confirm title is a question, so it ends with a question mark and keeps its articles: "Delete the report?". Do not use an em-dash or an exclamation mark in visible text. Use a period or parentheses in place of an em-dash.

13.4 Address the reader as "you", and do not use "we". Start an instruction with its verb, and keep it to 20 words or fewer. A validation message is an instruction, so it ends with a period: "Enter a name.", not "A name is required". Use the words of the word list in §13.9.

13.5 A page name is the name of its component. An example title comes from the file name of the example, through `humanize`. So name the file for the feature that the example shows, not for its data. Write a state or a mode as one word or one compound, such as `controlled`, `disabled`, or `read-only`. Write an added part as `with-` and the part, with no article, such as `with-icon`. Make the part plural when the example shows more than one, as in `with-actions`. Write a placement as `in-a-` or `inside-a-` and the container, such as `in-a-form`. Do not repeat the name of the item: `with-descriptions`, not `item-descriptions`. A tab label is a noun that names a feature, such as "Sorting" or "Editing". Its folder is the same word in lowercase, because the label gives the slug of its URL.

13.6 A demo that shows the value of a control writes `Value:` and the value, or `Empty` when there is no value. A demo that shows the last event writes `Last` and the name of the event, such as `Last result:`. Before the first event, it writes `None`. A demo writes no readout of the last action of a menu item, such as `Last action:`. A Controlled example writes no readout, because its Actions show each call (§13.14).

13.7 The data of a demo holds a date as a `Date` and an amount as a number. The demo formats an amount at render with the formatters of `useIntl` from `ui/primitives/intl`. It shows a date with `DateTime`, or it formats a date with `useDateFormat` where a slot takes a string. Both wait for hydration, because the docs prerender each page in Node, and Safari can write other date text (§3.10, §3.13). Thus a date or an amount follows the locale of the reader, as the controls do. Fixed text that names a date uses the name of the month, as in "June 18". Fixed text that names a time uses the form that `formatTime` gives in English, as in "9:00 AM".

13.8 The data of the demos is in `src/docs/data`, in one module for each domain, such as the people (`people.ts`) and the store (`commerce.ts`). A demo takes its data from these modules, so each page shows the same people, orders, and places. A page keeps the data of one domain, such as a store or a fleet of trucks. The named people are Wade Cooper, Arlene McCoy, Devon Webb, Tom Cook, Tanya Fox, Hellen Schmidt, Ravi Shah, and Mia Chen (`profiles`). `person(id)` gives a named person for an id up to 8, and a generated person for a larger id. A generated person is "Person" and the id, such as "Person 12". `createRandom` gives the values of generated data from a seed, so each render shows the same values. An email address is the first name at `example.com`, such as `wade@example.com`. A company, a product, and a place are fictional, so a demo names no real brand. Write text that the domain can hold, not filler such as a pangram or "Box content".

Mark each proper noun and each code of the data with `names` (`src/docs/kit/proper-names.ts`). Examples are the name of a person, a company, or a project, and a reference such as `ORD-7291`. A name is the same in each language. A place that a language can give its own name, such as a city, is a word (§13.11). The page smoke test fails on a text that a translated page shows as the English page does. These texts pass: a name, the output of a formatter, and a message that the catalog keeps the same. A text in code (`code`, `pre`, `kbd`, or `samp`) passes too. So does a text in an element with `translate="no"`, or with the `lang` of another language. Show a prop value or another literal of the code in `<Code>`. A demo that shows another locale on purpose sets `lang` on its content.

An `aria-label` names the content, not the demo: "Monthly revenue", not "Line chart, animated". A demo does not explain itself in its own text, because its title names the feature. A demo that needs an action from the reader gives one short instruction. When the action is different for a mouse and for a touch, the instruction uses `PointerHint` from the kit. A demo that shows the key of a `$mod` shortcut uses `ShortcutHint` from the kit. The hint shows ⌘ on an Apple platform and ⌃ (Control) elsewhere. A demo shortcut does not use a key of the site, such as ⌘K for the search.

13.9 For each idea, use the word in the second column, and do not use the words in the last column. The table covers the visible text and the prose of TSDoc, not the names in the code. The visible text includes the catalogs of `ui` and of `shared`, which the apps show, so §13.3 and §13.4 hold their messages too. `catalog-wording-boundary.test.ts` holds the last column in the English catalogs of `ui`, `shared`, and the docs:

| Idea | Word | Not |
|---|---|---|
| Take one option of a control | Select | Choose, Pick |
| Take an item out of a list or a group | Remove | Delete |
| Destroy an item | Delete | Remove |
| Stop an action and keep the state | Cancel | Abort |
| Shut a panel or a dialog | Close | Dismiss |
| Start or end a session | Sign in, Sign out | Log in, Log out, Login |
| An email address | Email | E-mail, Mail |
| The agreement of a service | Terms of service | Terms and conditions |
| A prop that gets a value | takes | accepts |
| No value in a value readout | Empty | None |
| No event before the first one | None | Empty |
| The opening of an event prop in TSDoc | Fires when | Called when, Runs when, Invoked when |
| The opening of a boolean prop in TSDoc | A verb in the third person that says what `true` does, such as "Shows" | Whether, Show |

A translation of `ui`, `shared`, or the docs gets a word list of its own in this section, for the same ideas. Add the list with the translation.

13.10 The API reference shows the TSDoc of `ui`, and the kit text around it. The TSDoc stays English in each language of the docs, and its text has `lang="en"`. A page in another language shows a note under the heading of the API reference that tells the reader so. The first sentence of a component or a type is a noun phrase that states what it is (§12.1). The props of one idea use one wording in each component, such as the openings in §13.9. A controlled or a default state names its state, such as "Controlled open state". The kit text uses the same words as the TSDoc.

13.11 The text of a demo shows in the language of the reader. `pnpm intl` writes a catalog entry for each literal of `pages/` and of `src/docs/data` that is text. Such a literal is JSX text or a string as a JSX child. It is also the value of a text attribute, a text prop, or a text property of an object. A list or an arrow function in such a place gives text too, and so does the `return` of a component. The names of text are the names that `intl-coverage-boundary.test.ts` reads. A check and a summary give text too. That text is the value of `error` and of `summarize`, and the message of each check of `validate` or each value of `fieldErrors`. The docs plugin builds the copy of each module in each language with the translations in place, and "Show code" shows the copy. Thus a demo holds plain literals, not messages. Write the character in JSX text, not a character reference such as `&amp;`. A template is text in the same places when each value is a name, a property, an item of a list, or a call. Examples are `` `Edit ${row.name}` ``, `` `${value} of 5, ${levels[value]}` ``, and `` `${miles(span)} across` ``. Its message holds an argument for each value, such as `Edit {name}`, `{value} of 5, {levels}`, or `{miles} across`. Another template stays as written, so put such a value in JSX next to its text. A word of the demo data, such as a status, comes from a call of `words` (`src/docs/data/words.ts`). The data holds the key, and the demo shows the word. Its message id holds the domain and the key, so the same English word can have another translation in another domain. When you add or change a demo text, run `pnpm intl`. With a translation in `src/docs/lang`, also add the text to it. A text that is the same in each language, such as a file name or a shortcut, keeps its English text in the translation.

13.12 In a demo, the body text under a title is `<Text tone="muted">`. Examples are the body of a Card, a Dialog, and a Sheet.

13.13 The docs app uses React, Vite, TypeScript, and CSS as they are, with as few parts as possible. Make it fast through correct code and bug fixes, not through a trick. A link that blocks the render, such as `rel="expect"`, is a trick. A script that runs before the paint is a trick (§3.13).

13.14 A component page lists its sections in one order. The Playground comes first, and the API table comes last. The features of the component come after the Playground, in the order of the author: the most common feature first. The examples of the states come after the features, in this order:

1. Controlled (`controlled`).
2. Disabled (`disabled`).
3. A disabled part, such as `disabled-item` or `disabled-option`.
4. Read-only (`read-only`).
5. Validation (`validation`). An `in-a-form` example that validates fills this place, and so does the `invalid-message` example of DateInput.
6. In a form (`in-a-form` or `in-a-field`).

A component page shows no Skeleton and no Glass example. The Skeleton page and the Glass page show them. A page shows a state when its component has the state. A text field, a choice field, a disclosure, and an overlay show Controlled. The Controlled example is the instance of the playground with one `useState`, at the start value of the playground or empty. The state has the name of its prop (`value`, `checked`, or `open`). The example gives the state and its change event, and nothing more. The page shows it in `ExampleControlled`, not in `Example`. Its Actions show each call of the change event on each load, not only under `?debug`, and `None` before the first call. Thus the example shows no readout of its own. The Actions write the event of a form control with the state of the control, such as `onChange("<change: Weekly>")`. A feature example that controls the state does not replace it, because the reader looks for the title. A field shows Disabled, Read-only, and Validation when it takes them. The page shows Disabled and Read-only in `ExampleState`, which renders the playground with `disabled` or `readOnly` set. Write the state as an example file only when one prop on the playground instance does not show it. An example is a list that must reorder. Also write it when the instance is a landmark with a name, because two landmarks of a page cannot have the same name. The playground of a field starts at a value, so that its states show one. When the type of the value changes with a field of the playground, such as `multiple` or `range`, the playground has no start value. Write its states as example files with a value.

Each written example of a state has one shape. It shows the instance of the playground, with its name and its data. Thus the reader sees one change from the playground. A written Disabled or Read-only example adds the state, and only the part that the playground cannot give, such as a value or another name. A disabled part shows the data of the playground with one item disabled. A Validation example shows one Field with `severity="error"`, a Label, the control, and a Message that is an instruction (§13.4). The Fieldset page shows the other severities. An In a field example shows a Field with a Label, a Description, and the control. An In a form example puts that field in a Form, with a submit button. A state example holds no Description that tells why the state is set.

Components that share examples, such as Alert and Banner, list them in the same order. `demo-order-boundary.test.ts` holds the order, the frame, the one state of each Controlled example, and the one error field of each Validation example. `state-presence.test.ts` holds the presence of Controlled, Disabled, and Read-only, from the API data of the component of each playground. Review holds the presence of Validation and of the other states.

13.15 An example shows one case of one feature, at fixed props. It holds no control whose only job is to drive the demo. Examples are a button that fills a bar, sets a random value, or simulates a load. The playground shows a range of values or a change of a value, so an example shows no gallery of the values of one prop. When the reader must drive the case, such as a form that loads, the example takes the value as a prop. The page then gives a control for that prop in the `controls` of `Example`, which the frame shows over the instance. A control of the pattern stays, such as the trigger of an overlay, the submit of a form, or the bulk actions of a Grid. The frame gives Reset (`remount="reset"`) to an example that changes its state, and Replay (`remount="replay"`) to an example that animates when it mounts. A component with a playground shows Animated in `ExampleState` with `state="animate"`. A component with no playground shows it in a written `animated.tsx`, with `remount="replay"`. `demo-remount-boundary.test.ts` holds that an example writes no Reset or Replay of its own, and that each written Animated example has Replay. Review holds the other demo-only controls.

13.16 A chart in a chat demo that keeps its aspect ratio is in a `ResizablePanel` with `defaultSize={50}` and `minSize={30}`. Thus the reader can make it narrower than the column. A chart with `aspectRatio={false}` is exempt. A chart that a citation target draws in its `render` is also exempt. `chat-chart-frame.test.ts` holds the rule.

---

**See also:** [CLAUDE.md](CLAUDE.md), [STE.md](STE.md), [`packages/ui/REFERENCE.md`](packages/ui/REFERENCE.md).
