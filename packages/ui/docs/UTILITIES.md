# Utilities

> **Quick-glance index of `src/utilities/`.**
> The internal helpers shared across the package.
> The folder has no barrel and no package export, so a caller imports each helper from the file that declares it (CONVENTIONS §9.3).

A helper of `ui` that `ui/core` does not export lives here ([`CORE.md`](CORE.md)).
`core-home-boundary.test.ts` holds the rule.

## Numeric

| Export | Summary |
|---|---|
| `clamp` | Constrains `value` to the inclusive range `[lo, hi]`. |
| `bisect` | The first whole number in `(low, high]` that passes a test, where each number after it passes too; `high` when no earlier one passes. |
| `isFlatSpan` | Whether the span from `low` to `high` is zero, or inside the float noise of the two values. |
| `pct` | Maps `value` to its percentage position within `[min, max]`; `0` when the range is empty. |
| `parseAspectRatio` | Parses a chart or map `aspectRatio` to its numeric `width / height`, or `null` for a free-form frame. |
| `digitsOnly` | Returns `value` with every non-digit character removed. |
| `toAsciiDigits` | Changes each decimal digit in the Basic Multilingual Plane, such as `٤` or `４`, to its ASCII digit. The length of the text does not change. Import it from `utilities/to-ascii-digits`. |
| `reduceNumbers` | Reduces a set of numbers that is not empty to its sum, mean, minimum, or maximum. Each caller keeps its own `count` and empty-set rules. |
| `Aggregation` *(type)* | The built-in aggregation names. `PivotAggregation` and `GridAggregation` are aliases of it. |
| `capitalizeFirst` | Returns `value` with its first letter uppercased and the rest unchanged. |
| `parseNumeric` | Parses a data cell to a number, or `null`. It is the one numeric rule for data cells, so a blank gives `null`, not `0`. A list such as `1,2,3` and a numeric string too large to hold exactly also give `null`. |
| `parseNumberText` | Parses a text that stands for a number value, such as a paste into a number cell. It reads as `parseNumeric` does, and also reads each text that `String` writes for a number. Import it from `utilities/parse-numeric`. |
| `finiteOrUndefined` | `value` when it is a finite number, else `undefined`. Import it from `utilities/parse-numeric`. |
| `SECOND`, `MINUTE`, `HOUR`, `DAY`, `WEEK`, `MONTH`, `YEAR` | Time units in milliseconds. `MONTH` and `YEAR` are approximations, for choosing a unit or a step only. Import them from `utilities/time-units`. |
| `MAX_TIMEOUT` | The longest delay that the platform timer holds, 2³¹−1 ms. Import it from `utilities/time-units`. |
| `localWallDate` / `utcWallDate` | The local or the UTC `Date` of the fields of a wall-clock datetime. They use only the native `Date`, so a unit that reads them does not load `@internationalized/date`. Import them from `utilities/wall-date`. |
| `toUtcDay` | The UTC midnight of the local day of a date. Text of the day in UTC then names the local day in each time zone. Import it from `utilities/wall-date`. |
| `formatInteger` | Locale-formats `value` with no fraction digits (cached formatter). An optional `locale` overrides the runtime locale. |
| `formatFraction` | Locale-formats `value` with up to two fraction digits (cached formatter). An optional `locale` overrides the runtime locale. |
| `integerFormat` / `fractionFormat` | The cached formatter behind each helper above for a `locale`. Use it where a memo needs a stable input. |
| `percentFormat` | A `0..1` share as a whole percent for a `locale`, as a stable formatter. A share under one percent keeps one significant digit, so it never reads `0%`. |
| `readoutFormat` | A chart value in a tooltip or a data table for a `locale`. It writes two fraction digits, or six significant digits where they show more (`1.0842`). |
| `tickFormat` | An axis tick for a `locale`, with every fraction digit that the tick holds, so ticks on a fine step never read the same. |
| `compactTickFormat` | An axis tick in compact notation (`48.2K`, `1.25M`) for a `locale`, with every fraction digit that the tick holds. Chart ticks in a narrow frame take it. |
| `resolveFormat` | Resolves a `FormatSpec` to a cached `(value) => string` formatter: number, integer, currency, percent, compact, or prefixed id. |
| `FormatSpec` *(type)* | What to format a value as: a numeric `Intl` format (`number`/`integer`/`currency`/`percent`/`compact`) or a prefixed `id`. |
| `FormatDefaults` *(type)* | The locale, the currency, and the base `Intl.NumberFormat` options that a `FormatSpec` resolves against. `useFormat` gives them from `<LocaleProvider>`. |

## Locale

| Export | Summary |
|---|---|
| `resolveLocale` | Coalesces an optional BCP 47 tag to a concrete one, with the runtime locale as the fallback. |
| `dateFormatter` | The `Intl.DateTimeFormat` of a locale and a format, made one time for each pair. Import it from `utilities/date-formatter`. |

## Responsive

The values and helpers of a `Responsive<T>` prop (CONVENTIONS §5.9).
Import them from `utilities/responsive`, unless a row names another file.

| Export | Summary |
|---|---|
| `BREAKPOINTS` | The breakpoints in ascending order, from `initial` to `2xl`. |
| `BREAKPOINT_WIDTHS` | The minimum width of each breakpoint in `rem`, as Tailwind writes it. A JS reader of the viewport uses it in place of a pixel literal. |
| `SIZE_CLASSES` | The one table that ties a size class (`compact`, `medium`, `expanded`) to the breakpoint where it starts. |
| `adaptive` | Turns a value for each size class into a per-breakpoint map. A component default that changes with the viewport uses it. |
| `atBreakpoint` | Puts the prefix of a breakpoint on each class of a list. |
| `valueAt` | The value of a responsive prop at a breakpoint. |
| `withInitial` | A copy of a per-breakpoint map that names `initial`, so CSS and JS agree below the first breakpoint. |
| `mapResponsive` | Maps each value of a responsive prop through a function, and keeps the breakpoint of each. |
| `Breakpoint`, `MinBreakpoint`, `Responsive`, `SizeClass`, `SizeClassMap`, `Adaptive` *(types)* | The shapes of the values above. |
| `OFFCANVAS_LAYOUT`, `OffcanvasLayout` | The default `layout` of an offcanvas panel, which `SidebarLayout` and `DashboardLayout` take, and its values. Import them from `utilities/offcanvas-layout`. |

## Color & accessibility

| Export | Summary |
|---|---|
| `contrastRatio` | WCAG contrast ratio (`1`–`21`) between two colors. |
| `relativeLuminance` | WCAG relative luminance of a color, in `[0, 1]`. |
| `readableInk` | The first candidate ink that clears a contrast floor on a background, `4.5` by default. Put the preferred ink first. |
| `parseColor` | Resolves a CSS color (`#rgb` / `#rrggbb`, `rgb(…)`, `oklch(…)`, `white` / `black`) or an `Srgb` triple to gamma-encoded `Srgb`. |
| `readColor` | Reads the color strings of `parseColor`, and gives `null` for a form that only a browser resolves, such as `hsl(…)` or `var(…)`. |
| `WCAG_AA_TEXT` | The WCAG 1.4.3 AA contrast floor for normal-size text: `4.5`. `readableInk` defaults to it. |
| `WCAG_NON_TEXT` | The WCAG 1.4.11 contrast floor for a non-text component or graphical object: `3`. |
| `Srgb` *(type)* | An sRGB color as three gamma-encoded `[0, 1]` channels. |
| `ColorInput` *(type)* | A color to measure: a CSS color string or an `Srgb` triple. |

## Color scale

The sequential-scale primitives the data-driven color charts share: the choropleth and the heatmap.

| Export | Summary |
|---|---|
| `sampleRange` | The color a fraction `t` (`0`–`1`) of the way along an ordered stop list, exact stops verbatim and between-stops mixed in sRGB. A stop that `readColor` cannot read gives a `color-mix(…)`. |
| `resolveColorBins` | Quantizes a `[min, max]` domain into equal-interval `ColorBin`s sampled from a color range, the last bin pinned to the max. |
| `binIndex` | The equal-interval bin a value falls in: top edge clamped into the last bin, flat domain to bin `0`, non-finite to `null`. |
| `resolveQuantileBins` | Splits values into equal-count (quantile) `ColorBin`s by rank (the skew-aware counterpart to `resolveColorBins`), with the thresholds rows assign by. |
| `quantileBinIndex` | The quantile bin a value falls in: the count of thresholds it meets or exceeds; non-finite to `null`, bin `0` with no thresholds. |
| `valueExtent` | The `[min, max]` of the finite values, an explicit override, or `null` when nothing spans a domain. |
| `resolveBinScale` | Resolves one color scale: the painted `ColorBin`s and the `assign` rule its marks read, from one resolution per `Binning` (`'linear'` or `'quantile'`). |
| `ColorBin` *(type)* | One bin: its `color` and the `[lo, hi]` value range it covers. |
| `binColors` | `n` colors sampled at equal steps from a color range, low to high. |
| `BinScale` *(type)* | The painted bins of one color scale, the quantile thresholds, and the `assign` rule. The return type of `resolveBinScale`. |

## Caret & formatted input

| Export | Summary |
|---|---|
| `countMeaningful` | Counts characters in `s[0, end)` matching `keep`; anchors a caret across reformat insert/remove of separators. `keep` gets each character, its index, and `s`. |
| `cursorForCount` | Inverse of `countMeaningful`: string offset past the target-th meaningful char, clamped to bounds. |
| `cursorPastSeparators` | The offset after the run of characters that `keep` does not count, from a start offset. After a forward delete, the caret goes there when the format puts a run at the caret that the raw text does not have. |
| `isDecimalDigit` | A `keep` predicate for a mask that keeps only digits: a decimal digit in the Basic Multilingual Plane. Import it from `utilities/caret`. |
| `readCaretLine` | The top and the bottom of the caret line that a focused text area or editable content shows, or `null`. A panel scrolls to it when the phone keyboard covers it. Import it from `utilities/caret-line`. |
| `CaretLine` *(type)* | The edges that `readCaretLine` gives, in px from the top of the layout viewport. |
| `setNativeValue` | Sets the value of a native text field or range input through the native setter, so React sees the change at the next `input` event. |

## Layer stack

Import these from `utilities/layer-stack`.

| Export | Summary |
|---|---|
| `registerLayer` | Puts a layer on the stack at its open order; returns its unregister fn. Escape goes to the top layer. A press goes down the stack until one layer takes it; its TSDoc gives the rules. |
| `isPressTarget` | Whether a layer takes a press. A modal overlay asks it for a press on its backdrop. |
| `takeLayerOrder` | Gives the next open order for `registerLayer`. Call it in the render that opens a layer. |
| `setLayerPhase` | Sets the phase of a layer: `entering` while the backdrop of an overlay fades in, `open`, or `leaving` while it exits. A `leaving` layer still covers, but takes no press. |
| `subscribeLayers` | Subscribes to each open, close, and change of phase on the stack. |
| `isCoveredByOverlay` | Whether an open overlay is above the anchor of a float. The DOM order of the portals cannot tell. `useFloatingPanel` hides the panel then. |
| `isUnderEnteringOverlay` | Whether the backdrop of an overlay that covers an element still travels in. `MapPlat` holds a change of its selection then. |
| `subscribeOverlaySignal` | Subscribes to the overlay signal: a surface on the stack opens. A tooltip closes on it, and its listener can give a function that runs when no surface is open any more. |
| `isDimmedByOverlay` | Whether an overlay above an anchor dims it. The viewer of a Lightbox covers the page and does not dim it. |
| `overlaysAbove` | The nodes of the overlays above an overlay. The lower of two overlays that mount together does not hide the upper one. |
| `topModalTarget` | The element that gets the focus in the top open modal overlay over the whole page. It is for an overlay that closes and had no opener. |
| `claimEscape` | Claims Escape for a live gesture: holds the top of the layer stack, and with a listener cancels the gesture on Escape. Returns the release. The one Escape path of a drag or a resize. |
| `EscapeClaimListener` *(type)* | The listener of `claimEscape`: the window of the gesture, and the cancel that an Escape press runs. |
| `createPageDim` | Dims the elements of the page under an overlay and the fill of `<body>`, and returns a `PageDimHandle`. An element under more than one overlay shows the strongest dim. Import it from `utilities/page-dim`. |
| `createBackdropDim` | Dims the page through the backdrop of an overlay, with the filter of `createPageDim`, and returns a `PageDimHandle`. The page itself gets no filter. Import it from `utilities/page-dim`. |
| `PageDimHandle` *(type)* | The dim of the page that an overlay holds. |
| `createScrimDim` | Creates the dim of an overlay that paints a scrim. Returns an `OverlayDim`. Import it from `utilities/overlay-dim`. |
| `OverlayDim` *(type)* | The dim under an overlay, which its panel moves. It holds a share of the dim, takes it through a travel, or rests at the whole dim. Import it from `utilities/overlay-dim`. |
| `afterPaint` | Calls a function when the browser has painted the changes of the task. An overlay panel starts its travel on it. Returns the end of the wait. Import it from `utilities/motion-clock`. |
| `play` | Plays keyframes on an element at even steps, in the animation engine of the browser. Returns a `Playing`. Import it from `utilities/motion-clock`. |
| `Playing` *(type)* | An animation that `play` started: its progress, and its cancel. Import it from `utilities/motion-clock`. |

## Floating portals

Import these from `utilities/floating-portal-registry`.
They tell whether a press landed in a surface that opened from inside a container, which the DOM of a portal cannot tell.

| Export | Summary |
|---|---|
| `closestFloatingPortal` | The floating portal node that a target sits in, or `null`. A target that is not an element sits in none. |
| `publishPortalReference` | Records the reference element of the surface in a portal node, so that another surface can find it. `Portal` calls it. Returns the teardown. |
| `portalReference` | The reference element of the surface in a portal node, or `null`. |
| `referenceOpenedWithin` | Whether the surface in a portal node was opened from inside a container, at any depth. A surface that opened from a surface in the container is in the container too. |
| `isOutsidePress` | The one outside-press test, which the layer stack asks for each layer. |
| `containsThroughPortals` | Whether an element is in a container, or in a floating surface that was opened from inside the container, at any depth. |

## Events

| Export | Summary |
|---|---|
| `createEmitter` | A listener set with no payload: `subscribe` returns the unsubscribe, and `emit` calls a copy of the set. |
| `Emitter` *(type)* | The `{ subscribe, emit }` pair that `createEmitter` returns. |
| `createValueStore` | One value that listeners can follow. A write that `same` (by default `Object.is`) matches to the current value calls no listener. Import it from `utilities/emitter`. |
| `ValueStore` *(type)* | The `{ get, set, subscribe }` store that `createValueStore` returns. |
| `ReadableStore` *(type)* | The `{ get, subscribe }` part of a `ValueStore`. A context that carries a value which changes after hydration carries this store, so a change renders only its readers. |
| `createFixedStore` | A `ReadableStore` of one value that never changes: the default of such a context, and a fixed value in a test. Import it from `utilities/emitter`. |
| `createListenerRegistry` | Handlers for each key behind one shared native listener, which attaches for the first subscriber and detaches after the last. |
| `ListenerRegistry` *(type)* | The `{ subscribe, source }` pair that `createListenerRegistry` returns. |
| `ListenerRegistryOptions` *(type)* | How a registry makes the source of a key, attaches its listener, and whether it keeps an empty entry. |
| `callEach` | Calls each handler with an event, in order. A handler that throws does not stop the others: a microtask throws the error again, so the global error handler gets it. Import it from `utilities/listener-registry`. |
| `subscribeDocumentEvent` | Subscribes to a document event via one shared listener per type; returns an unsubscribe fn. |
| `subscribeMediaQuery` | Subscribes to a media query via one shared `MediaQueryList` and `change` listener per query string; returns an unsubscribe fn. |
| `matchesMediaQuery` | Whether a media query currently matches, read from the shared `MediaQueryList` when registered (client only). |
| `NO_HOVER_QUERY` | The `(hover: none)` query, which matches a device with no hover, such as a phone. |
| `PHONE_QUERY` | The query that matches a phone: no hover, and a viewport narrower than the `sm` breakpoint. A dropdown `Menu` opens as a bottom sheet there, and a `DatePicker` and a `ColorPicker` open as a dialog in the middle of the screen. |
| `REDUCED_MOTION_QUERY` | The `(prefers-reduced-motion: reduce)` query, for a caller that reads it outside React. |
| `FORCED_COLORS_QUERY` | The `(forced-colors: active)` query, which matches when the platform forces its own colors, as a high contrast theme does. |
| `COARSE_POINTER_QUERY` | The `(pointer: coarse)` query, which matches a coarse pointer, such as a finger. |
| `NO_CURSOR_QUERY` | The `(any-hover: none)` query, which matches a device where no pointer hovers, such as a phone with no mouse. Such a device shows no cursor. |
| `isNativeContextMenuRequest` | Whether a `contextmenu` event asks for the browser's native menu (Ctrl + secondary-button click) instead of a custom one. |
| `isScrollOverflow` | Whether an `overflow` value lets the user scroll the box: `auto`, `scroll`, or `overlay`. Import it from `utilities/scroll-overflow`. |
| `isScrollbarPress` | Whether a press landed on the scrollbar gutter of an element, not on its content. A floating surface does not dismiss for a gutter press. |
| `hasBrowserModifier` | Whether a key press or a click holds Ctrl, Meta, or Alt. Such a chord is for the browser, so a handler does not take it. Import it from `utilities/modifier-keys`. |
| `isPrimaryPress` | Whether a press can start a gesture: the primary pointer, the primary button, and no Ctrl. Import it from `utilities/primary-press`. |
| `createPressOwner` | A `PressOwner` that holds a gesture for one pointer from its press to its end. Import it from `utilities/primary-press`. |
| `PressOwner` *(type)* | The `claim`, `held`, `owns`, and `release` calls that `createPressOwner` returns. |
| `watchAbandonedTouches` | Sends a `pointercancel` for each touch pointer that the browser leaves with no end, as WebKit does when a touch becomes a native gesture. `primary-press.ts` and `last-input.ts` call it when they load. Import it from `utilities/abandoned-touch`. |
| `holdTextSelection` | Turns off text selection on the whole page while a touch holds a surface, so iOS does not select text next to it. Import it from `utilities/hold-text-selection`. |
| `TEXT_SELECTION_RELEASE_DELAY` | The time in ms that text selection stays off after the last held touch ends. |
| `claimSound` / `releaseSound` | Makes a playback the one that sounds on the page and pauses the one before it, and ends that claim. Import them from `utilities/sounding-playback`. |
| `createLazyModule` | A `LazyModule` from a dynamic import: one shared load, a read for `useSyncExternalStore`, and an idle start. Import it from `utilities/lazy-module`. |
| `LazyModule` *(type)* | The `load`, `read`, `subscribe`, and `idle` calls that `createLazyModule` returns. |
| `printInHiddenFrame` | Prints a document through a hidden iframe, and reclaims the frame after the print or on a failure. |
| `requestIdle` | Calls a callback in idle time. A browser with no `requestIdleCallback`, such as Safari, calls it after a fallback delay, with no deadline. Import it from `utilities/idle`. |
| `cancelIdle` | Cancels a callback that `requestIdle` scheduled. |
| `afterPress` | Runs a change now, or at the end of the press that is down. A message that a blur shows then does not move the control under the pointer before the click. Import it from `utilities/after-press`. |
| `lastInput` | The last input on the page: the `pointerType` of the last press, `keyboard` for a key press, or `null` before the first input. Import it from `utilities/last-input`. |
| `lastInputIsPointer` | Whether the last input on the page is a press of a pointer. It is `false` after a key press and before the first input. Import it from `utilities/last-input`. |
| `lastPressWithin` | Whether the last press of a pointer landed in an element. A later key or click does not clear it. Import it from `utilities/last-input`. |
| `lastInputEvent` | The event of the last input: a press, a key, or a click that is not the click of the press. `held` is true while its press is down. `repeat` is true for a repeat of a held key. `null` before the first input and after a scroll of the wheel. Import it from `utilities/last-input`. |
| `lastKeyTarget` | The element that had the focus at the key of the last input. A click that a handler of the key gives keeps it, and a press or another click clears it. Import it from `utilities/last-input`. |

## Tab order

| Export | Summary |
|---|---|
| `FOCUSABLE_SELECTOR` | The selector of the descendants that can be in the tab order. It matches links with an `href`, enabled form controls, and a `tabindex` other than `-1`. Import it from `utilities/tabbable`. |
| `isTabbable` | Whether a match of `FOCUSABLE_SELECTOR` is in the tab order. It drops a hidden input, a control that `:disabled` matches, and each unchecked radio of a set that has a checked radio. |
| `getTabbableElements` | The tab stops of a subtree in document order, by the rule of `isTabbable`. |
| `getTabStops` | The element itself when it is a tab stop, or else the tab stops of its subtree, by the same rule. |
| `elementPath` | The child indexes from a top element down to an element, or an empty path when the top does not hold it. A list keeps its focus through a move with it. Import it from `utilities/element-path`. |
| `elementAtPath` | The element at a path below a top element, or `null`. |

## Stored choices

| Export | Summary |
|---|---|
| `StoredChoice` *(type)* | One stored choice of the reader: its `key`, its `values`, and its `fallback`. The appearance choices, the sidebar, and the locale each store one. Import it from `utilities/stored-choice`. |
| `readChoice` | The stored value of a choice: the value in its cookie, else in `localStorage`, else the fallback. After a change in another tab, `localStorage` comes first until the cookie holds the same value. Import it from `utilities/stored-choice`. |
| `parseChoice` | The value of a choice that a raw string holds, else the fallback. A server reads the cookie of a choice with it. Import it from `utilities/stored-choice`. |
| `writeChoice` | Stores a value in `localStorage` and in the cookie of a choice, and notifies each subscriber in the page. Import it from `utilities/stored-choice`. |
| `restoreChoiceCookie` | Writes the value in `localStorage` to the cookie of a choice when the cookie holds no value of the choice. Call it in an effect. Import it from `utilities/stored-choice`. |
| `subscribeChoices` | Subscribes to the writes of each choice in this page and in the other tabs. Import it from `utilities/stored-choice`. `useStoredChoice` reads a choice through it. |

## Slots & attributes

| Export | Summary |
|---|---|
| `createSlot` | Makes an inert slot component: one element with a `data-slot` name, the recipe classes, and a prop spread (CONVENTIONS §3.6). Import it from `utilities/create-slot`. |
| `querySlot` | Finds the element of a slot by its `id` in one container. Two instances with the same ids thus do not match each other. Import it from `utilities/query-slot`. |
| `invalidAttrs`, `InvalidAttrs` *(type)* | The `data-invalid` and `aria-invalid` pair for an invalid control, or `undefined`. Import it from `utilities/invalid-attrs`. |
| `validationAttrs`, `ValidationAttrs` *(type)* | The attributes of a control for its `Severity`, or `undefined`. Import it from `utilities/validation-attrs`. |
| `accessibleName`, `ownAccessibleName`, `spokenText` | The accessible name of an element, and the text that a screen reader speaks for a node. Import them from `utilities/accessible-name`. |
| `liveLayers` | The live regions that a modal surface must not hide, so that a toast stays spoken while a Dialog is open. Import it from `utilities/live-layer`. |
| `twMerge` | `tailwind-merge`, extended with the density utilities. `cn` and the recipe engine merge through it. Import it from `utilities/tw-merge`. |

## Measurement

| Export | Summary |
|---|---|
| `measureBox` | The border box of an element, from a `ResizeObserver` entry where the caller has one. |
| `clientWidthFrom` | The CSS width from which `clientWidth`, which rounds to whole px, reads a given width. A container query that starts there agrees with a script. Import it from `utilities/client-width-from`. |
| `maxHeightIn` | The tallest that an element can be in a box of a given height: its computed `max-height`, with a `%` cap read against that height. |
| `measureContentBox` | The content box of an element. Use it to size a drawing surface, such as a canvas, inside a border or padding. |
| `BorderBox` *(type)* | An element's border box, on the two axes a resize is read along: `inline` and `block`. |
| `ContentBox` *(type)* | An element's content box in CSS px: `width` and `height`. The return type of `measureContentBox`. |
| `observeResizeBeforePaint` | Observes a box and commits each new reading before the paint. The content then matches the size of the box in the frame that resizes it. |
| `observeResizePausing` | Observes boxes, and pauses the observation for the rest of a delivery after a write, so no `ResizeObserver` loop error fires. Import it from `utilities/observe-resize-before-paint`. |
| `rewatchResize` | Moves the observation of a `ResizeObserver` to the elements of a new scan. Import it from `utilities/rewatch-resize`. |
| `getScroller` | The nearest element from a start node up that scrolls, or `null`. The walk stops below `<body>`. Import it from `utilities/get-scroller`. |
| `ScrollerOptions` *(type)* | Options for `getScroller`: `inline`, `overflowing`, and `stopAtClip`. |
| `readScrollMargin` | The distance from the top of the scroll content of a scroller to the content box of a list in it. A virtualizer takes it as its `scrollMargin`. |
| `observeAncestors` | Observes each ancestor of a list up to the child of its scroller, so a resize that can move the list measures `readScrollMargin` again. Import the two from `utilities/scroll-margin`. |
| `scrollWithin` | Scrolls a node into view in its nearest scrollable ancestor, and leaves each outer scroller as it is. Import it from `utilities/scroll-within`. |
| `ScrollWithinOptions` *(type)* | Options for `scrollWithin`: `behavior`, `block`, and `inline`, as in `scrollIntoView`, `clearPadding`, and `keep`. `clearPadding` keeps the `scroll-padding` of the scroller clear. `keep` is the part that must show of a node that is taller than the scroller. |
| `scrollNodeWithin` | Scrolls a node into view in a scroller that the caller gives, and leaves each outer scroller as it is. An axis that the caller does not give keeps its scroll position. Import it from `utilities/scroll-within`. |
| `markStickyBar` | Writes or removes the mark of a bar that sticks to the top of its scroller. `layoutBars` writes it on each bar that sticks at the current width. |
| `isUnderStickyBar` | Whether a sticky bar covers all of the box of an anchor. A floating panel hides while its reference is under such a bar. Import the two from `utilities/sticky-cover`. |
| `anchorFollowsTransforms` | Whether the browser puts an anchored box at the transformed box of its anchor. A probe reads it one time for each document. Call it only in a browser that supports anchor positioning. |
| `inTransformedSubtree` | Whether an element or one of its ancestors in the flattened tree has a transform. Import the two from `utilities/anchor-transforms`. |
| `forceStyleFlush` | Makes the browser compute styles and layout now, so a CSS transition has a style to start from. It is a call, not a bare `offsetHeight` read, which the React Compiler removes. |
| `whenLanded` | Calls a function when the transitions of a property under a layer have landed, and returns the cancel. Import it from `utilities/transition-landed`. |
| `animateNumber` | Animates a number and gives each value to `onUpdate`, as `animate(from, to, transition)` of Motion does. It brings in only the animation of one value, not the timeline of Motion, so a module that each page loads uses it. Import it from `utilities/animate-number`. |
| `textExtent` | The advance and the drawn width of a line of text in a face of the font of ui, from the table that `pnpm fonts` writes. It needs no DOM, so the server and the browser agree. It gives `null` for text outside the `basic` and `latin` subsets, or with a mark that does not compose. |
| `TextFace` *(type)* | A face of the table: a size and a weight, such as `xs-semibold`, with tabular figures unless the name says `proportional`. Import it from `utilities/text-extent`. |

## Keyboard navigation

| Export | Summary |
|---|---|
| `nextIndexForKey` | Next roving index for a key press (1D or 2D grid), or `null` if unhandled; wraps at both ends. |
| `isArrowKey` | Whether a key is one of the four arrow keys, whatever the direction of the layout. |
| `isActivationKey` | Whether a key is Enter or Space, the keys that activate a button, an option, or the item under a cursor. |
| `isHeldActivation` | Whether a key event is an auto-repeat of Enter or Space, so an element acts one time for each press. |
| `isPageKey` | Whether a key is PageUp or PageDown. |
| `pageRows` | The rows that a PageUp or a PageDown moves: the rows that fit in the scrollport, less one. It is at least one row. |
| `pageIndexForKey` | The index that a PageUp or a PageDown moves to, or `null` for a different key. It stops at the first and at the last item. |
| `crossAxisDelta` | Cross-axis arrow delta for an orientation: the pair the main axis doesn't use. |
| `wrap` | Wraps an index into `[0, count)`, so a step past either end lands at the other. |
| `NavigationConfig` *(type)* | Navigation mode for `nextIndexForKey`: 2D grid when `cols` set, else single-axis along `orientation`. |
| `isComposing` | Whether an input method composes a key press. It accepts a React or a DOM keyboard event. |
| `isWindowBlur` | Whether a blur comes from the window, such as a change of the browser tab, and not from a move of the focus. |
| `isApplePlatform` | Whether a platform is Apple, where the `$mod` key of a shortcut is Command. Elsewhere it is Control. The default is the platform of the reader, and a server can give the `User-Agent` header. It is the test that tinykeys and ProseMirror use. Import it from `utilities/apple-platform`. |

## Collections & data

| Export | Summary |
|---|---|
| `getOrCompute` | The value under a key in a `Map` or `WeakMap`, computed and stored on the first read. It is the one get-or-compute step every memo spells. |
| `setBounded` | Stores a value under a key in a `Map`, and removes the oldest entry when the map holds its limit. It is the one step of each memo that removes its oldest entry when it is full. Import it from `utilities/set-bounded`. |
| `ComputeCache` *(type)* | The `get`/`has`/`set` interface `getOrCompute` reads; a `Map` and a `WeakMap` both satisfy it. |
| `createKeyedStore` | A store that holds one value for each key and calls only the listeners of the keys whose value changed. |
| `KeyedStore` *(type)* | The store that `createKeyedStore` returns: `get`, `subscribe` for one key, and `publish` of a new reader. |
| `toggleItem` | Returns a copy of `set` with `item` toggled (removed if present, added otherwise); no mutation. |
| `moveItem` | Returns a copy of `items` with the item at `from` moved to index `to`. No mutation. |
| `findReturnIndex` | The index that puts an item back next to its neighbors from the start of a move. The list can have changed since then. |
| `toggleListItem` | Returns a copy of `list` with `item` toggled: removed if present, else added at the end. No mutation. |
| `isRecord` | Whether a value is a plain object, which JSON gives for `{}`. A parse of untrusted JSON reads it before it reads a key. Import it from `utilities/is-record`. |
| `isPlainObject` | Whether a value is a plain object, with the prototype `Object.prototype` or `null`. A list, a date, and a class instance are not. Import it from `utilities/is-record`. |
| `resolveOption` | Reads a feature prop of the form `boolean \| <Owner><Feature>Options` (CONVENTIONS §4.9): the merged options, or `null` when the feature is off. Import it from `utilities/resolve-option`. |
| `isThenable` | Whether a value is a promise, by the thenable rule of Promises/A+: an object or a function with a `then` method. React reads a promise by the same rule. Import it from `utilities/is-thenable`. |
| `sameElements` | Whether two lists hold the same items in the same order, by reference. `undefined` matches only `undefined`. |
| `sameMembers` | Whether two sets hold the same members, in any order. |
| `sameOptionalMembers` | Whether two sets that can be absent hold the same members. Two absent sets are the same, and an absent set differs from each set. |
| `sameFields` | Whether two plain objects hold the same own fields, each the same by reference. A field set to `undefined` and a field that is absent differ. |
| `sameShallow` | Whether two values are the same one level deep, by `Object.is`. It compares the items of two lists and the own fields of two plain objects. |
| `sameValues` | Whether two values that a user edits are the same. It compares dates, lists, and plain objects by structure, and each other value by reference. Import it from `utilities/same-values`. |
| `sameFieldElements` | Whether two lists hold plain objects with the same fields in the same order, each field the same by reference. A new list literal with the same entries matches. `undefined` matches only `undefined`. |
| `keyByOccurrence` | Pairs each string with a React-key-safe id that is unique for any input, keying repeats by occurrence index. |
| `rangeKeys` | Builds `count` stable `${prefix}-${index}` keys for fixed-length placeholder loops (skeletons). |
| `noop` | No-op function. |
| `noopSubscribe` | A `useSyncExternalStore` subscription that never fires. It serves a read with no store, and a snapshot that changes only at hydration. |
| `once` | Wraps a thunk so it computes at most once. A throw caches nothing, so the next call runs the thunk again. |
| `randomId` | A random version 4 UUID, also on an origin that is not a secure context. Import it from `utilities/random-id`. |

## Children

Import these from `utilities/children`.
Each one that reads a set of children reads through each Fragment, so a slot in a Fragment counts as a direct child.

| Export | Summary |
|---|---|
| `flattenFragments` | The children in one flat list, each with a key that is unique in the list and stays with it when a keyed Fragment moves. |
| `FlatChild` *(type)* | One child from `flattenFragments`: its `node` and its `key`. |
| `isElementOfType` | Whether a child is an element of a given component. |
| `hasChildOfType` | Whether a child of a given component is present. |
| `hasContent` | Whether a slot holds content. `0` is content. `undefined`, `null`, a boolean, `''`, and an array or a Fragment that holds only these are empty. Call it for each "is this slot empty" check. |
| `partitionByType` | Splits the children into the elements of a given component and the rest, each keyed from `flattenFragments`. |

## Export

Import these from `utilities/export-output`.

| Export | Summary |
|---|---|
| `copyText` | Writes text to the clipboard when the API is available. A failed write does nothing. |
| `copyRichText` | Writes text and its HTML form to the clipboard as one item, so a document keeps the table and a sheet reads the text. Without `ClipboardItem`, it writes the text alone, through `copyText`. |
| `csvField` | Escapes one CSV field per RFC 4180, and guards a field that a spreadsheet reads as a formula. |
| `CsvFieldOptions` *(type)* | Options for `csvField`: `formatted` keeps a formatted number as it is. |
| `neutralizeFormula` | Puts a quote before a field that a spreadsheet would run as a formula. A signed plain number passes. |
| `downloadCsv` | Downloads a CSV document as a UTF-8 file with a byte order mark. |

---

**See also:** [`CORE.md`](CORE.md) · [`HOOKS.md`](HOOKS.md) · [`../REFERENCE.md`](../REFERENCE.md).
Keep this current per [`CONVENTIONS.md` §12](../../../CONVENTIONS.md).
