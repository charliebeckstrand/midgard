# Utilities

> **Quick-glance index of `src/utilities/`.** Small helpers shared across the package: numeric clamping and formatting, locale coalescing, and WCAG color-contrast maths. They also cover caret bookkeeping for formatted inputs, the Escape dismiss-layer stack, a shared document-event subscriber, and roving keyboard-navigation math. **Internal:** `utilities` is not a `package.json` export. Reach it by relative import within the package, not as `ui/utilities`. The folder has no barrel: a caller imports each helper from the file that declares it, such as `from '../../utilities/contrast'` (CONVENTIONS §9.3).

## Numeric

| Export | Summary |
|---|---|
| `clamp` | Constrains `value` to the inclusive range `[lo, hi]`. |
| `pct` | Maps `value` to its percentage position within `[min, max]`; `0` when the range is empty. |
| `parseAspectRatio` | Parses a chart or map `aspectRatio` to its numeric `width / height`, or `null` for a free-form frame. |
| `digitsOnly` | Returns `value` with every non-digit character removed. |
| `reduceNumbers` | Reduces a set of numbers that is not empty to its sum, mean, minimum, or maximum. Each caller keeps its own `count` and empty-set rules. |
| `Aggregation` *(type)* | The built-in aggregation names. `PivotAggregation` and `GridAggFuncName` are aliases of it. |
| `capitalizeFirst` | Returns `value` with its first letter uppercased and the rest unchanged. |
| `parseNumeric` | Parses a data cell to a number, or `null`. It is the one numeric rule for data cells, so a blank gives `null`, not `0`. |
| `finiteOrUndefined` | `value` when it is a finite number, else `undefined`. Import it from `utilities/parse-numeric`. |
| `SECOND`, `MINUTE`, `HOUR`, `DAY`, `WEEK`, `MONTH`, `YEAR` | Time units in milliseconds. `MONTH` and `YEAR` are approximations, for choosing a unit or a step only. Import them from `utilities/time-units`. |
| `MAX_TIMEOUT` | The longest delay that the platform timer holds, 2³¹−1 ms. Import it from `utilities/time-units`. |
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

## Responsive

The values and helpers of a `Responsive<T>` prop (CONVENTIONS §5.9). Import them from `utilities/responsive`.

| Export | Summary |
|---|---|
| `BREAKPOINTS` | The breakpoints in ascending order, from `initial` to `2xl`. |
| `BREAKPOINT_WIDTHS` | The minimum width of each breakpoint in `rem`, as Tailwind writes it. A JS reader of the viewport uses it in place of a pixel literal. |
| `SIZE_CLASSES` | The one table that ties a size class (`compact`, `medium`, `expanded`) to the breakpoint where it starts. |
| `adaptive` | Turns a value for each size class into a per-breakpoint map. A component default that changes with the viewport uses it. |
| `resolveResponsive` | Calls a resolver once for each breakpoint that a value names, in ascending order, and returns the classes. |
| `atBreakpoint` | Puts the prefix of a breakpoint on each class of a list. |
| `valueAt` | The value of a responsive prop at a breakpoint. |
| `withInitial` | A copy of a per-breakpoint map that names `initial`, so CSS and JS agree below the first breakpoint. |
| `mapResponsive` | Maps each value of a responsive prop through a function, and keeps the breakpoint of each. |
| `resolveVariant` | The classes of a responsive variant axis of a recipe, with the prefix of each breakpoint. |
| `Breakpoint`, `MinBreakpoint`, `Responsive`, `SizeClass`, `SizeClassMap`, `Adaptive` *(types)* | The shapes of the values above. |

## Color & accessibility

| Export | Summary |
|---|---|
| `contrastRatio` | WCAG contrast ratio (`1`–`21`) between two colors. |
| `relativeLuminance` | WCAG relative luminance of a color, in `[0, 1]`. |
| `readableInk` | The first candidate ink that clears a contrast floor on a background, `4.5` by default. Put the preferred ink first. |
| `parseColor` | Resolves a CSS color (`#rgb` / `#rrggbb`, `rgb(…)`, `oklch(…)`, `white` / `black`) or an `Srgb` triple to gamma-encoded `Srgb`. |
| `WCAG_AA_TEXT` | The WCAG 1.4.3 AA contrast floor for normal-size text: `4.5`. `readableInk` defaults to it. |
| `WCAG_NON_TEXT` | The WCAG 1.4.11 contrast floor for a non-text component or graphical object: `3`. |
| `Srgb` *(type)* | An sRGB color as three gamma-encoded `[0, 1]` channels. |
| `ColorInput` *(type)* | A color to measure: a CSS color string or an `Srgb` triple. |

## Color scale

The sequential-scale primitives the data-driven color charts share: the choropleth and the heatmap.

| Export | Summary |
|---|---|
| `sampleRange` | The color a fraction `t` (`0`–`1`) of the way along an ordered stop list, exact stops verbatim and between-stops mixed in sRGB. |
| `resolveColorBins` | Quantizes a `[min, max]` domain into equal-interval `ColorBin`s sampled from a color range, the last bin pinned to the max. |
| `binIndex` | The equal-interval bin a value falls in: top edge clamped into the last bin, flat domain to bin `0`, non-finite to `null`. |
| `resolveQuantileBins` | Splits values into equal-count (quantile) `ColorBin`s by rank (the skew-aware counterpart to `resolveColorBins`), with the thresholds rows assign by. |
| `quantileThresholds` | The `count - 1` interior cut points splitting values into equal-count quantile buckets; empty for a flat domain (a single bin). |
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
| `isDecimalDigit` | A `keep` predicate for a mask that keeps only digits: a decimal digit in the Basic Multilingual Plane. Import it from `utilities/caret`. |

## Dismiss layers

| Export | Summary |
|---|---|
| `registerDismissLayer` | Puts a layer on the Escape-dismiss stack at its open order; returns its unregister fn. |
| `takeDismissOrder` | Gives the next open order for `registerDismissLayer`. Call it in the render that opens a layer. |
| `isTopDismissLayer` | True when `layer` is the topmost layer on the dismiss stack. |

## Floating portals

Import these from `utilities/floating-portal-registry`. They tell whether a press landed in a surface that opened from inside a container. Each portal is a sibling node, so the DOM cannot tell.

| Export | Summary |
|---|---|
| `closestFloatingPortal` | The floating portal node that a target sits in, or `null`. A target that is not an element sits in none. |
| `publishPortalReference` | Records the reference element of the surface in a portal node, so that another surface can find it. Returns the teardown. |
| `hasPortalReference` | Whether the surface in a portal node recorded a reference. |
| `foreignFloatingPortal` | The floating portal that a press landed in, when it is not the portal of the container. |
| `referenceOpenedWithin` | Whether the surface in a portal node was opened from inside a container, at any depth. A surface that opened from a surface in the container is in the container too. |
| `portalReference` | The reference element of the surface in a portal node, or `null`. |
| `pressLandsInSurfaceOpenedWithin` | Whether a press landed in a floating surface opened from inside a container, at any depth. `useDismissable` asks it for a boundary that is not a floating panel. |
| `containsThroughPortals` | Whether an element is in a container, or in a floating surface that was opened from inside the container, at any depth. |

## Overlay layers

Import these from `utilities/overlay-layers`. They tell whether an open overlay covers the anchor of a float, and whether the backdrop of an overlay over an element still fades in. The DOM order of the portals cannot tell.

| Export | Summary |
|---|---|
| `registerOverlayLayer` | Puts an open overlay on the top of the layer stack; returns its unregister fn. `Overlay` calls it while it is modal or paints a backdrop. |
| `subscribeOverlayLayers` | Subscribes to the changes of the layer stack, and to the start and the end of the fade of each backdrop. |
| `isCoveredByOverlay` | Whether an open overlay is above the anchor of a float. `useFloatingPanel` hides the panel then. |
| `registerEnteringOverlay` | Records that the backdrop of an overlay fades in; returns the call that ends the record. `Overlay` calls it from the commit of the open until the backdrop arrives or the overlay closes. |
| `isUnderEnteringOverlay` | Whether the backdrop of an overlay that covers an element still fades in. `MapPlat` holds a change of its selection then. |
| `EnteringOverlay` *(type)* | One fade: the node of the overlay and the container that it covers. |
| `OverlayLayer` *(type)* | One layer: the node of the overlay and the container that it covers. |

## Events

| Export | Summary |
|---|---|
| `clearNativeInput` | Clears an input through the native value setter and a bubbling `input` event, so controlled and uncontrolled consumers both observe it. Returns focus to the input. |
| `createEmitter` | A listener set with no payload: `subscribe` returns the unsubscribe, and `emit` calls a copy of the set. |
| `Emitter` *(type)* | The `{ subscribe, emit }` pair that `createEmitter` returns. |
| `createValueStore` | One value that listeners can follow. A write that `same` (by default `Object.is`) matches to the current value calls no listener. Import it from `utilities/emitter`. |
| `ValueStore` *(type)* | The `{ get, set, subscribe }` store that `createValueStore` returns. |
| `createListenerRegistry` | Handlers for each key behind one shared native listener, which attaches for the first subscriber and detaches after the last. |
| `ListenerRegistry` *(type)* | The `{ subscribe, source }` pair that `createListenerRegistry` returns. |
| `ListenerRegistryOptions` *(type)* | How a registry makes the source of a key, attaches its listener, and whether it keeps an empty entry. |
| `subscribeDocumentEvent` | Subscribes to a document event via one shared listener per type; returns an unsubscribe fn. |
| `subscribeMediaQuery` | Subscribes to a media query via one shared `MediaQueryList` and `change` listener per query string; returns an unsubscribe fn. |
| `matchesMediaQuery` | Whether a media query currently matches, read from the shared `MediaQueryList` when registered (client only). |
| `NO_HOVER_QUERY` | The `(hover: none)` query, which matches a device with no hover, such as a phone. |
| `PHONE_QUERY` | The query that matches a phone: no hover, and a viewport narrower than the `sm` breakpoint. A dropdown `Menu` and a `DatePicker` open as a bottom sheet there. |
| `REDUCED_MOTION_QUERY` | The `(prefers-reduced-motion: reduce)` query, for a caller that reads it outside React. |
| `NO_CURSOR_QUERY` | The `(any-hover: none)` query, which matches a device where no pointer hovers, such as a phone with no mouse. Such a device shows no cursor. |
| `isNativeContextMenuRequest` | Whether a `contextmenu` event asks for the browser's native menu (Ctrl + secondary-button click) instead of a custom one. |
| `isScrollOverflow` | Whether an `overflow` value lets the user scroll the box: `auto`, `scroll`, or `overlay`. Import it from `utilities/scroll-overflow`. |
| `isScrollbarPress` | Whether a press landed on the scrollbar gutter of an element, not on its content. A floating surface does not dismiss for a gutter press. |
| `lastInput` | The last input on the page: the `pointerType` of the last press, `keyboard` for a key press, or `null` before the first input. Listeners in the capture phase record it from the load of the module. Import it from `utilities/last-input`. |
| `focusFromInput` | Moves the focus to an element, with the focus ring that the last input asks for. After a pointer press, the element gets no ring, as after a click. Each focus that the library moves goes through it, so the ring follows one rule. Import it from `utilities/last-input`. |
| `delayFocus` | Makes a focus that waits for an event, and gives the callback that moves it. Call it when the target is in its place, for example at the end of an animation. The focus thus has no timer. The callback moves the focus one time, only while the `from` element holds the focus or no element does, and through `focusFromInput`. `cancel` removes it. Import it from `utilities/delay-focus`. |
| `DelayedFocus` *(type)* | The callback that `delayFocus` returns, with `cancel`. |
| `DelayFocusOptions` *(type)* | The `from` element that holds the focus until the call, and `preventScroll`. |
| `hasBrowserModifier` | Whether a key press or a click holds Ctrl, Meta, or Alt. Such a chord is for the browser, so a handler does not take it. Import it from `utilities/modifier-keys`. |
| `isPrimaryPress` | Whether a press can start a gesture: the primary pointer, the primary button, and no Ctrl. Import it from `utilities/primary-press`. |
| `createPressOwner` | A `PressOwner` that holds a gesture for one pointer from its press to its end. Import it from `utilities/primary-press`. |
| `PressOwner` *(type)* | The `claim`, `held`, `owns`, and `release` calls that `createPressOwner` returns. |
| `holdTextSelection` | Turns off text selection on the whole page while a touch holds a surface, so iOS does not select text next to it. Import it from `utilities/hold-text-selection`. |
| `TEXT_SELECTION_RELEASE_DELAY` | The time in ms that text selection stays off after the last held touch ends. |
| `createLazyModule` | A `LazyModule` from a dynamic import: one shared load, a read for `useSyncExternalStore`, and an idle start. Import it from `utilities/lazy-module`. |
| `LazyModule` *(type)* | The `load`, `read`, `subscribe`, and `idle` calls that `createLazyModule` returns. |
| `printInHiddenFrame` | Prints a document through a hidden iframe, and reclaims the frame after the print or on a failure. |
| `requestIdle` | Calls a callback in idle time. A browser with no `requestIdleCallback`, such as Safari, calls it after a fallback delay, with no deadline. Import it from `utilities/idle`. |
| `cancelIdle` | Cancels a callback that `requestIdle` scheduled. |

## Cookies

| Export | Summary |
|---|---|
| `readCookie` | The value of a cookie by name, or `undefined` with no such cookie. With no `cookies`, it reads the cookies of this page. A server gives the `Cookie` header of the request. Import it from `utilities/cookie`. An app imports it from `ui/core` ([`CORE.md`](CORE.md)). |
| `writeCookie` | Writes a cookie for each path of the site, for a number of seconds, so a server can read it. The default life is one year, for a setting of the reader. It is `secure` on HTTPS. Import it from `utilities/cookie`. An app imports it from `ui/core`. |

## Stored choices

| Export | Summary |
|---|---|
| `StoredChoice` *(type)* | One stored choice of the reader: its `key`, its `values`, and its `fallback`. The appearance choices, the sidebar, and the locale each store one. Import it from `utilities/stored-choice`. |
| `readChoice` | The stored value of a choice: the value in its cookie, else the value in `localStorage`, else the fallback. A value outside the values of the choice does not count. Import it from `utilities/stored-choice`. |
| `parseChoice` | The value of a choice that a raw string holds, else the fallback. A server reads the cookie of a choice with it. Import it from `utilities/stored-choice`. |
| `writeChoice` | Stores a value in `localStorage` and in the cookie of a choice, and notifies each subscriber in the page. A write that `localStorage` refuses stays in memory for the life of the page. Import it from `utilities/stored-choice`. |
| `restoreChoiceCookie` | Writes the value in `localStorage` to the cookie of a choice when the cookie holds no value of the choice. Call it in an effect. Import it from `utilities/stored-choice`. |
| `subscribeChoices` | Subscribes to the writes of each choice in this page and to the `storage` events of the other tabs. Import it from `utilities/stored-choice`. The hook `useStoredChoice` (`hooks/use-stored-choice`) reads a choice through it. |

## Text

| Export | Summary |
|---|---|
| `foldText` | The text with no accents and in lower case, the form that a search compares. The lower case does not read the locale. JsonTree, PdfViewer, and the docs search fold through it, and a Biome plugin finds a fold outside it. Import it from `utilities/fold-text`. An app imports it from `ui/core` ([`CORE.md`](CORE.md)). |

## Dates

| Export | Summary |
|---|---|
| `toIsoDay` | The ISO date (`YYYY-MM-DD`) of the local day of a `Date`, with a four-digit year. A year outside 1 to 9999 throws, because the form holds no other year. The calendar keys each day cell with it. Import it from `utilities/iso-day`. An app imports it from `ui/core` ([`CORE.md`](CORE.md)). |
| `fromIsoDay` | The local midnight of the day of an ISO date. The date picker reads the day of a focused cell with it. Import it from `utilities/iso-day`. An app imports it from `ui/core`. |
| `localWallDate` | The local `Date` of wall-clock fields, with the month from 1. It reads the years 0 to 99 as those years, which the `Date` constructor does not. A `'BC'` era counts back from 1 BC. `fromIsoDay`, the calendar, the chart time axis, and the grid fill build a local `Date` through it. Import it from `utilities/iso-day`. |

## Measurement

| Export | Summary |
|---|---|
| `measureBox` | The border box of an element, from a `ResizeObserver` entry where the caller has one. |
| `maxHeightIn` | The tallest that an element can be in a box of a given height: its computed `max-height`, with a `%` cap read against that height. |
| `measureContentBox` | The content box of an element. Use it to size a drawing surface, such as a canvas, inside a border or padding. |
| `BorderBox` *(type)* | An element's border box, on the two axes a resize is read along: `inline` and `block`. |
| `ContentBox` *(type)* | An element's content box in CSS px: `width` and `height`. The return type of `measureContentBox`. |
| `observeResizeBeforePaint` | Observes a box, and commits each new reading before the paint. The frame that resizes the box then shows the content at the matching size. Use it where a measurement of a box sets the size of the content in it. |
| `observeResizePausing` | Observes boxes, and stops the observation for the rest of a delivery after a write that can resize a box. It observes again in the next frame, so the browser fires no `ResizeObserver` loop error. `observeResizeBeforePaint` calls it. Import it from `utilities/observe-resize-before-paint`. |
| `rewatchResize` | Moves the observation of a `ResizeObserver` to the elements of a new scan, when the scan found other elements. Use it where React can mount the observed elements again. Import it from `utilities/rewatch-resize`. |
| `getScroller` | The nearest element from a start node up that scrolls, or `null`. The walk stops below `<body>`. Import it from `utilities/get-scroller`. |
| `ScrollerOptions` *(type)* | Options for `getScroller`: `inline`, `overflowing`, and `stopAtClip`. |
| `readScrollMargin` | The distance from the top of the scroll content of a scroller to the content box of a list in it. A virtualizer takes it as its `scrollMargin`. |
| `observeAncestors` | Observes each ancestor of a list up to the child of its scroller, so a resize that can move the list measures `readScrollMargin` again. Import the two from `utilities/scroll-margin`. |
| `scrollWithin` | Scrolls a node into view in its nearest scrollable ancestor, and leaves each outer scroller as it is. Import it from `utilities/scroll-within`. |
| `ScrollWithinOptions` *(type)* | Options for `scrollWithin`: `behavior`, `block`, and `inline`, as in `scrollIntoView`. |
| `scrollNodeWithin` | Scrolls a node into view in a scroller that the caller gives, and leaves each outer scroller as it is. An axis that the caller does not give keeps its scroll position. Import it from `utilities/scroll-within`. |
| `markStickyBar` | Writes or removes the mark of a bar that sticks to the top of its scroller. `useStickyBars` writes it on each bar that sticks at the current width. |
| `isUnderStickyBar` | Whether a sticky bar covers all of the box of an anchor. A floating panel hides while its reference is under such a bar. Import the two from `utilities/sticky-cover`. |
| `anchorFollowsTransforms` | Whether the browser puts an anchored box at the transformed box of its anchor. A probe reads it one time for each document. Call it only in a browser that supports anchor positioning. |
| `inTransformedSubtree` | Whether an element or one of its ancestors in the flattened tree has a transform. Import the two from `utilities/anchor-transforms`. |
| `forceStyleFlush` | Makes the browser compute styles and layout now, so a CSS transition has a style to start from. It is a call, not a bare `offsetHeight` read, which the React Compiler removes. |
| `transitionLanded` | Whether a `transitionend` or a `transitioncancel` lands the transition of its property. A cancel lands only when no transition of that property still runs on the target. An ancestor's `display: none` lands it. A toggle that reverses the transition does not. Import it from `utilities/transition-landed`. |

## Keyboard navigation

| Export | Summary |
|---|---|
| `FOCUSABLE_SELECTOR` | Selector for the descendants in the tab order: links with an `href`, enabled form controls, and any element whose `tabindex` is not `-1`. |
| `getTabbableElements` | The elements of a subtree in the tab order, in document order. It also drops a hidden input, a control that a `<fieldset disabled>` disables, and each unchecked radio of a set that has a checked radio. Import it from `utilities/focusable-selector`. |
| `nextIndexForKey` | Next roving index for a key press (1D or 2D grid), or `null` if unhandled; wraps at both ends. |
| `isArrowKey` | Whether a key is one of the four arrow keys, whatever the direction of the layout. |
| `isActivationKey` | Whether a key is Enter or Space, the keys that activate a button, an option, or the item under a cursor. |
| `crossAxisDelta` | Cross-axis arrow delta for an orientation: the pair the main axis doesn't use. |
| `wrap` | Wraps an index into `[0, count)`, so a step past either end lands at the other. |
| `NavigationConfig` *(type)* | Navigation mode for `nextIndexForKey`: 2D grid when `cols` set, else single-axis along `orientation`. |
| `isComposing` | Whether an input method composes a key press. It accepts a React or a DOM keyboard event. |
| `isApplePlatform` | Whether the reader is on an Apple platform, where the `$mod` key of a shortcut is Command. Elsewhere it is Control. It is the test that tinykeys and ProseMirror use. Import it from `utilities/apple-platform`. |
| `focusDropped` | Whether no element holds the focus: `document.activeElement` of the document (the global document by default) is null or the body. A component that moves the focus after a change moves only focus that the change dropped. Import it from `utilities/focus-dropped`. |

## Collections & data

| Export | Summary |
|---|---|
| `getOrCompute` | The value under a key in a `Map` or `WeakMap`, computed and stored on the first read. It is the one get-or-compute step every memo spells. |
| `ComputeCache` *(type)* | The `get`/`has`/`set` interface `getOrCompute` reads; a `Map` and a `WeakMap` both satisfy it. |
| `createKeyedStore` | A store that holds one value for each key and calls only the listeners of the keys whose value changed. |
| `KeyedStore` *(type)* | The store that `createKeyedStore` returns: `get`, `subscribe` for one key, and `publish` of a new reader. |
| `toggleItem` | Returns a copy of `set` with `item` toggled (removed if present, added otherwise); no mutation. |
| `moveItem` | Returns a copy of `items` with the item at `from` moved to index `to`. No mutation. |
| `toggleListItem` | Returns a copy of `list` with `item` toggled: removed if present, else added at the end. No mutation. |
| `isRecord` | Whether a value is a plain object, which JSON gives for `{}`. A parse of untrusted JSON reads it before it reads a key. Import it from `utilities/is-record`. |
| `isThenable` | Whether a value is a promise, by the thenable rule of Promises/A+: an object or a function with a `then` method. React reads a promise by the same rule. Import it from `utilities/is-thenable`. |
| `sameElements` | Whether two lists hold the same items in the same order, by reference. `undefined` matches only `undefined`. |
| `sameMembers` | Whether two sets hold the same members, in any order. |
| `sameOptionalMembers` | Whether two sets that can be absent hold the same members. Two absent sets are the same, and an absent set differs from each set. |
| `sameFields` | Whether two plain objects hold the same own fields, each the same by reference. A field set to `undefined` and a field that is absent differ. |
| `sameFieldElements` | Whether two lists hold plain objects with the same fields in the same order, each field the same by reference. A new list literal with the same entries matches. `undefined` matches only `undefined`. |
| `keyByOccurrence` | Pairs each string with a React-key-safe id that is unique for any input, keying repeats by occurrence index. |
| `rangeKeys` | Builds `count` stable `${prefix}-${index}` keys for fixed-length placeholder loops (skeletons). |
| `noop` | No-op function. |
| `noopSubscribe` | A `useSyncExternalStore` subscription that never fires. It serves a read with no store, and a snapshot that changes only at hydration. |
| `once` | Wraps a thunk so it computes at most once. A throw caches nothing, so the next call runs the thunk again. |
| `randomId` | A random version 4 UUID, also on an origin that is not a secure context. Import it from `utilities/random-id`. |

## Children

Import these from `utilities/children`. Each one that reads a set of children reads through each Fragment, so a slot in a Fragment counts as a direct child.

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

**See also:** [`CORE.md`](CORE.md) · [`HOOKS.md`](HOOKS.md) · [`../REFERENCE.md`](../REFERENCE.md). Keep this current per [`CONVENTIONS.md` §12](../../../CONVENTIONS.md).
