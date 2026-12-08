# Server render plan

This plan records the long-term work that makes `ui` and its docs app render on the server, and that keeps each first paint stable through hydration.
It lists each element that needs work, the method, the scope, and the open questions.
A research spike on 2026-12-01 found the items.
The pull requests that carry the work hold the progress ([`CONVENTIONS.md`](../../../../CONVENTIONS.md) §12.5).

## Goal

1. **Server tier.**
   Most of `ui` and the docs app renders as React Server Components.
   A unit keeps `'use client'` only on the leaf that holds state, an event handler, or a browser API.
   The frame, the text, and the layout of the unit render on the server ([`REFERENCE.md`](../../REFERENCE.md) §2).

2. **Stable on mount.**
   The first paint of the server HTML is the final layout.
   Hydration does not move, resize, swap, or scroll what the server painted ([`CONVENTIONS.md`](../../../../CONVENTIONS.md) §3.13).

## Decision

The method follows these rules, in this order:

1. CSS and markup first: a container query, a media query, `@supports`, a root mark, `scroll-initial-target`, `field-sizing`, `@starting-style`, `<details name>`, or a size in the markup.

2. A value that the server can know comes from the server.
   A pure function in `ui/server` computes it, as `formatDateText` and `rootMarks` do.

3. A value that only the browser can read gets a placeholder of the same size, and the content fills it after hydration.

4. No inline script, and no script that blocks the first paint.
   No flag or opt-out: a fix changes the rule of the unit for each consumer ([`CONVENTIONS.md`](../../../../CONVENTIONS.md) §3.12).

5. A server snapshot of `useSyncExternalStore` equals the client value at hydration, or the value does not decide the markup.
   A snapshot that flips after hydration moves the layout.
   It also forces each dehydrated Suspense or Activity boundary under a changed context to hydrate at the sync lane.

6. A static part moves out of a client file into its own file, and joins the list of `static-component-boundary.test.ts`.
   A context that carries only a layout flag becomes a DOM projection: a `data-*` attribute and a CSS selector.

## How to read the tables

**Scope** is the size of the work: S is one small pull request, M is one pull request of moderate size, L is many files or a new mechanism, and XL is a program of pull requests.
An item can be easier or harder than its rank.

**Spike** marks an item whose method is not proven.
A spike proves the method on one unit, and names what it measured, before the main work starts.
The section [Spikes](#spikes) gives what each spike must prove.

**Order** is the recommended phase.
Phase 1 fixes the foundations that many units read.
Phase 2 removes the known shifts after hydration.
Phase 3 grows the server tier.
Phase 4 moves the modules and the docs app to the server.

## Phase 1: foundations

These items change a hook, a primitive, or a provider that many units read.
Each fix stabilizes its consumers at once, so this phase comes first.

| # | Element | Problem | Method | Scope | Notes |
|---|---|---|---|---|---|
| F1 | `useMediaQuery` (`hooks/use-media-query.ts`) | The server snapshot is `true` for each query. Each query that is false in the browser flips after hydration. Render readers of `PHONE_QUERY` and `NO_HOVER_QUERY` pick structure from it: the chat panel (a context value), the menu root, the date picker sheet, and the grid editing. | The server snapshot is `false` for each query, as F2 does for the platform setting of reduced motion. Each reader writes its query so that a wide viewport with a mouse does not match it: `PHONE_QUERY`, `NO_HOVER_QUERY`, and `COARSE_POINTER_QUERY`. `useHasHover` reads `NO_HOVER_QUERY` and negates it. That viewport then does not render again after hydration. On a phone, the readers render again after hydration, but a closed overlay paints nothing, and the chat bubble only gains a `tabIndex`. | S | Changed from a read at the open (Charlie): the subscription gate gives no change of paint. |
| F2 | `usePrefersReducedMotion` (`hooks/use-prefers-reduced-motion.ts`) | Through F1, the server reads "reduced" and the browser reads "not reduced" for most readers. Every reader flips after hydration. Many readers use the value only in an effect or a callback. The render readers pick a preset: the tooltip body, the toast alert, the panel surface, the sortable item, the current content, the chart marks, the map, progress, sparkline, and the heatmap cells. `useGridRevealHold` keeps its own store with the opposite server value, which breaks the one-home rule of §3.10. | Split the hook. A plain getter with no subscription serves the effect and callback readers, so they cannot flip. A render reader of a transition (the tooltip body, the toast alert, the panel surface, the sortable item, the current content, progress, and the chart readers of a data change) keeps the live hook. It changes only the `transition` or the `exit` that Motion reads when an animation starts, so its markup is the same for each value, and a flip paints nothing. `MotionConfig reducedMotion="user"` cannot replace the hook: Motion holds still only the positional keys, such as `x`, `scale`, and `width`, not a `transform` string, and it reads the setting one time, at mount. Where such a reader needs the value, the server snapshot is "not reduced", and the stored choice of F3 applies after hydration. A render reader of an entry (the chart marks, the map, sparkline, and the heatmap cells) picks its mount state from the value, so the value decides the markup. The server snapshot "reduced" puts its marks at rest. These readers keep that server snapshot until M5 moves their entry to CSS. Fold the grid store into the home. | L | The entry readers wait for M5. |
| F3 | Stored choices (`hooks/use-stored-choice.ts`, `providers/appearance/appearance.tsx`) | The server snapshot is the fallback. A reader with a stored choice gets new `AppearanceContext` and `ReducedMotionContext` values after hydration, so each dehydrated boundary under the provider hydrates at the sync lane. The density root (`primitives/density/use-density-root.ts`), `MotionRoot`, the sidebar choice, and the stored locale (`providers/locale/use-stored-locale.ts`) flip the same way. | Each context carries a stable store (`ReadableStore`), not a value, so a choice that applies after hydration renders only its readers, and no dehydrated boundary hydrates at the sync lane. The server render and the hydration render read the fallback, so a reader can put a choice in its markup. A style that must show the stored choice at the first paint comes from a root-mark variant, such as `sidebar-offcanvas:`. The density root follows the same rule. | M | No new export. A server render for each request cannot carry the choices: the docs server sends prerendered HTML, and a Next.js root layout that reads a cookie makes each route dynamic. |
| F4 | `useResponsiveValue` and `useOffcanvas` (`hooks/use-responsive-value.ts`) | The server snapshot is the widest named breakpoint. Below it, the value flips after hydration. Stepper reads its orientation from it, Dialog its docked state, Toast its placement, and the offcanvas layouts their inline state. | Move each responsive prop that decides the markup or the layout to a CSS variant (`@media` or `@container`). Read the breakpoint in JS only for behavior, at the event. | M to L | Stepper needs spike S2. |
| F5 | `useIsRtl` (`hooks/use-is-rtl.ts`) | The server snapshot is `false`. On an RTL page with no `Direction` scope, Sheet and Toast paint on the wrong physical side and then flip. The sidebar layout and the sortable list read it too. | `LocaleProvider` opens a `Direction` scope from the locale, which the server knows, so the scope wins in both renders. Sheet and Toast take the logical side in the recipe (`inset-inline-*`, a logical translate). JS keeps the edge only for the math of a drag. | S to M | |
| F6 | `BreakpointFrame` viewport (`primitives/breakpoint/breakpoint-frame.tsx`) | The frame sets its element in state after mount. That makes a new context value and a new `PortalContext` value, so each dehydrated boundary inside the frame hydrates at the sync lane. Each docs example renders in such a frame. | Give the viewport frame the stable frame store that `createFrame` gives, with a subscription to the element. Make `PortalContext` a stable store. | M | |
| F7 | `useHydrated` consumers (`hooks/use-hydrated.ts`) | The hook flips by design. A consumer is stable only when its placeholder has the size of its content. The color eyedropper removes its button after hydration where the browser has no EyeDropper. The locale date format swaps text. `useMountViewportHold` mounts content only after hydration (chat embed, dashboard tile content). | Review each consumer against rule 3. The eyedropper keeps its slot and shows a disabled state that has the same box. A date takes server text from `formatDateText` (see U3). A viewport hold reserves the size of its content. | M | One pull request for each consumer group. |
| F8 | Virtual window (`primitives/virtual/use-virtual-window.ts`) | With no `initialRect`, the server paints an empty or short window, and the rows come in after mount. List, JsonTree, and the chat transcript pass none. The grid passes a fixed guess. | Derive `initialRect` from a size that the markup gives (`maxHeight` or an explicit height) and from a row height that CSS fixes, so the estimate is exact. Make the rule part of the primitive, not of each caller. | M to L | Spike S3. |
| F9 | `usePlotFrame` and `useMeasuredWidth` (`plot/use-plot-frame.ts`, `hooks/use-measured-width.ts`) | The size is 0 on the server and is set in a layout effect. A chart draws no SVG until hydration, and the map refits after the measure. | See M1 and M7. The foundation change is a drawing that scales with a `viewBox`, so the server marks are the final marks and the measure only refines. | L | Spike S4. |
| F10 | Header actions (`primitives/header`) | The controls of a widget move into the header slot after mount, so a tile header gains buttons after hydration. `ChartHeaderActionsFallback` reserves the slot, but only when the caller places it. | The header row draws the live controls of the widget, with no portal and no swap: `widgetActions` on `DashboardTile` and on a widget kind, such as a `ChartHeaderActions`. The widget gives them their state after the mount. The header row renders and hydrates before the widget, so the box names the controls. | S | |
| F11 | Content height (`primitives/content/use-content-height.ts`) | The server snapshot is `false`. A grid with `maxHeight="fill"` in a narrow dashboard tile changes to pages of ten rows after hydration. | Decide the fill from a container query on the host, not from a measure. | L | Spike S5. |
| F12 | `useInactiveMounted` (`primitives/mount/use-mount.ts`) | Under `mount="always"`, the value flips after hydration. The flip writes only `aria-controls`, but it forces the boundaries of Accordion, Collapse, Stepper, and the grid expansion to hydrate. | Write `aria-controls` for each panel that the server renders, so the server and the hydration renders agree. | S | Performance, not layout. |
| F13 | `Reveal` (`primitives/reveal/reveal.tsx`) | `settled` starts `false` and a layout effect sets it `true`, which adds a render after mount. | Seed `settled` from `!loading`. | S | |
| F14 | `useApplePlatform` (`hooks/use-apple-platform.ts`) | The server snapshot is `true`. On another platform, the shortcut hints swap their text after hydration. | Give both key sets the same box, or read the platform on the server from a client hint in `ui/server`. | M | Spike S6. |
| F15 | `useLazyModule` (`hooks/use-lazy-module.ts`) | The server snapshot is `null`. When the module is already in the browser at hydration, the gated UI swaps in after hydration. This matters for the grid region and Wysiwyg. | Prove which consumers paint the gated UI at mount. Those read the module through Suspense in both renders, as the grid editing chunk does. | S | Spike S7. |
| F17 | `FontScript` (`providers/appearance/font-script.tsx`) | The provider renders a script that blocks the parse until the latin face loads. It is not inline, but it is a pre-paint script, which conflicts with rule 4. | Remove the script. `fonts.css` gives the latin face with `font-display: block`, and the provider preloads its file at a high priority. Spike S8 measured the first paint of the layout about 1.3 s sooner on a slow cold load, with the text at the same time as before. | M | |

## Phase 2: shifts after hydration in units

Each item is a known change of the painted layout after hydration in one unit.
Most are small.
Order them by the reach of the unit.

| # | Element | Problem | Method | Scope | Notes |
|---|---|---|---|---|---|
| U1 | Nav and Sidebar current item (`components/nav/use-nav-item.ts`) | A layout effect scrolls the current item into view on mount. The sidebar also stamps `data-initial-target` for `scroll-initial-target`, so in Chrome the script scroll repeats the CSS scroll. | Skip the scroll for an item that is current at mount, and let `scroll-initial-target` place it. Give Nav the same `data-initial-target` stamp. Keep the script scroll for a change of the current item. | S | Browsers without `scroll-initial-target` then do not scroll to the item at load. Decide whether that is accepted. |
| U2 | Calendar day grid (`components/calendar/calendar.tsx`) | A calendar with no `value` reads the day of the reader, so the server renders no days and the grid grows by four to six rows after hydration. The grid also has no fixed row count, so its height changes with the month. | Give the day grid a fixed track of six rows, so the empty server grid and each month paint the same box. | S | Changed after #4623: the grid has one row for each week of the month (Charlie), and the empty server grid has the five rows of most months. A clock-seeded calendar moves by one row at hydration in a month of four or six weeks. |
| U3 | DateTime (`components/date-time/date-time.tsx`) | A raw `value` paints the pending text and then the real text, which has another width, so the line reflows. | Split the unit. The `DateText` branch is a static leaf that needs no context. The raw value branch stays a client leaf. Lead callers to `formatDateText`. | S | |
| U4 | DatePicker trigger and relative chips (`components/date-picker`) | The trigger and the chips paint pending text, then the real text. The chips wrap, so a change of width can change the row count and the height of the trigger. | Accept a server `DateText` for the trigger label and the chips, as DateTime does. | M | |
| U5 | TimeAgo (`components/time-ago`) | The placeholder has a width of `10ch`, and the real text has another width, so the line reflows. | Reserve the width of the real text. A server function writes the text from the clock of the server into a hidden sizer, and the client swaps the text inside it. | M | Spike S9. |
| U6 | Textarea `autoResize` (`components/textarea`) | Layout effects set the height after hydration, so a textarea with a value of many lines grows after the paint. | Use `field-sizing: content` behind `@supports`, with a minimum height from `rows`. Keep the JS fit only where the browser has no support. | M | Spike S10. The comment in `textarea.tsx` gives a reason against `field-sizing`; check it again. |
| U7 | Toolbar separators (`components/toolbar/toolbar.tsx`) | A layout effect hides each separator that starts or ends a wrapped row. The removed width makes the items reflow. | Draw the separator with no inline size (a pseudo-element in the gap), so a hidden separator changes the paint and not the layout. | M | Spike S11. |
| U8 | Menu as sheet (`components/menu/use-menu-root.ts`) | Through F1, a `defaultOpen` dropdown paints as a popover on the server. On a phone, it becomes a sheet after hydration. | The popover stays hidden until it has its position, so the server paints no panel. | S | Edge case. |
| U9 | Tabs selected tab (`components/tabs`) | A selected tab that overflows its list is not scrolled into view at mount. The radio and tab roles of Segment flip after the panel registration effect. | Stamp `data-initial-target` on the selected tab. Derive the roles from the props, not from a registration effect. | S | |
| U10 | JsonTree (`components/json-tree`) | An initial `search` expands the matched branches in an effect, so rows appear after hydration. A virtual tree has no `initialRect`. | Seed the expansion from the matches in the state initializer. The window comes with F8. | S | |
| U11 | List (`components/list`) | The window measure can drop the window or change the estimate after mount. The lazy dnd-kit chunk mounts the `ul` again in its sortable context. | The window comes with F8. The chunk renders the same `ul`, with the same tag and classes. | M | Spike S3. |
| U12 | Lightbox photos (`components/lightbox`) | A photo with no `width` and `height` takes its size from the load of the thumbnail, so the grid shifts. | Require a size or an aspect ratio in the markup, or render a placeholder of the same size. | S | A required prop is a breaking change: surface it first. |
| U13 | Input clear button (`components/input`) | The clear button renders only when the state holds a value. A value that the browser restores has no clear button until the next input. | Always render the button, and show it with `:has(input:not(:placeholder-shown))`. Reserve its width. | S | |
| U14 | Signature pad value (`components/signature-pad`) | A `value` paints into the canvas after an effect, so the pad is blank until then. | Render the value as an `img` in the same box under the canvas, in the server markup. | S | |
| U15 | ShinyText (`components/shiny-text`) | The sweep starts only after the intersection observer fires. | Run the sweep by default. Use the observer only to pause it off screen. | S | Paint only. |
| U16 | PdfViewer frame (`components/pdf-viewer`) | A PDF whose aspect differs from the reserved size resizes the frame when the first page loads. | Add a function to `ui/server` that reads the size of the first page, so the markup gives the box. | L | Spike S12. |
| U17 | Currency affix (`components/currency-input`) | The ICU data of the server and of the browser can give a different symbol, such as `US$` and `$`, so the width of the affix changes. | Write the affix on the server, as `formatDateText` writes a date. | M | Spike S13. |
| U18 | Dialog open at the server (`primitives/panel/panel-surface.tsx`) | A panel that is open in the server render moves into its portal after hydration. | Render a panel that is open at the server in place, with no move. | M | Low priority. |

## Phase 3: grow the server tier

These items move static markup out of client files, so a server render ships less JS.
None changes the layout.

| # | Element | Problem | Method | Scope | Notes |
|---|---|---|---|---|---|
| T1 | Files with no directive that the static gate does not list | Some part files have no hook and no directive, but the gate does not hold them, so a later change can make them client by accident. Examples: `markdown`, `markdown-renderer`, `nav-content`, the pagination gap, list and nav button, the segment control and item, `select`, the sidebar divider, label and section, the stepper description and panels, `stat`, the slots of menu and sheet, `tooltip`, `icon-button-swap`, `json-tree-leaf-row`, and `combobox-toggle`. | Add each to the list of `static-component-boundary.test.ts`, and fix each that the gate refuses. | S | |
| T2 | Hooks in files with no directive (`components/pdf-viewer`) | The zoom controls, the page navigation, and the document actions call hooks with no `'use client'`. They work only because a client file imports them. | Add the directive. | S | |
| T3 | Intl label as the only client reason | Pagination, the nav bar, the PivotTable total, the Timeline marker, and `QuerySummary` are client only to read a message. | Render the text with `IntlMessage`, and a client part for a translated attribute, as Breadcrumb does. | M | One pull request for each unit. |
| T4 | Layout flags in context | `useNavBar`, the sidebar mini and list contexts, the Timeline orientation and variant, and the Stepper slots carry layout flags through context. | Make each a DOM projection: a `data-*` attribute on the root and a descendant selector in the kata. The parts then become static. | M | Timeline first: high confidence. Stepper needs spike S2. |
| T5 | Option text parts (`primitives/option/option.tsx`) | `OptionLabel`, `OptionDescription`, and `OptionText` have no hooks but sit in a client file. | Move them to a static file. | S | |
| T6 | Sparkline (`components/sparkline`) | Only the animated marks need the client. | Move the animated marks to their own client file, and gate `sparkline.tsx` as static. | S | |
| T7 | Static Link (`components/link`) | `Link` is client for the registered router and the tooltip. | A static link leaf through `PolymorphicStatic` for a link with no tooltip. | S | A new export: surface first. |
| T8 | Alert (`components/alert`) | An alert with no close button is client for the close state and the announcer. | A static frame and content, with client parts for the close button and the announcer. | M | |
| T9 | Button and IconButton (`components/button`) | The surface defaults, the headless state, the lock, and the link registry come through context. | Project the surface defaults as a `data-*` attribute with CSS, then add a static button leaf. The tooltip, the lock, and the held focus stay in a client wrapper. | L | Spike S14. |
| T10 | Control and Fieldset (`components/control`, `components/fieldset`) | Labels, descriptions, and messages register their ids in effects. | Make the slot ids deterministic, so the frame and the text parts render on the server. | L | Spike S14. |
| T11 | Accordion and Collapse | The panels are Motion and context. | A static shell on `<details name>` with a CSS height (`interpolate-size`), and the current API as the client tier for control and roving. | L | Spike S15. |
| T12 | CodeBlock (`components/code`) | The server highlights inside a Suspense boundary, and the client highlights again in a worker. | A server CodeBlock writes the highlighted HTML, with client parts only for the copy button and the scroll region. | M | Builds on #4579. |
| T13 | Progress (`components/progress`) | Motion springs drive the bar and the gauge. | A CSS width or dash offset with a CSS transition (`linear()` spring) under the motion marks. | M | Spike: spring parity. |
| T14 | PivotTable (`components/pivot-table`) | Client only for the intl and the locale. The model is pure. | Compute the model on the server. Format the default cells through a small client leaf, or with server formats. | M | |
| T15 | Glass cascade (`primitives/glass`) | Glass crosses through context. | A `data-*` attribute on the scope and ancestor selectors, per REFERENCE §2. | M | |
| T16 | Layouts (`layouts/`) | `StackedLayoutBody`, `DashboardLayout`, and `SidebarLayout` are client components. Their own markup and their slots do not need the client, and their slots read layout flags through context. | Each layout is a static frame. The state of one layout is in one client scope in its folder: `context.ts`, and `<layout>-scope.tsx` with the client parts that read the state or need a component of `ui`. Each other file of `layouts/` has no `'use client'`. Each behavior that two layouts share is a part of `primitives/layout`: the scroll box with its sticky bars, and the offcanvas panel with its drawer root and its hold. A part whose classes change with the placement of a layout, such as the header, is a prop of the layout, so the frame renders it with the placement. The gate walks the whole folder, minus the scope files. | L | Three pull requests: the scroll box and `StackedLayoutBody`; the offcanvas part and `DashboardLayout`; `SidebarLayout`, after the first step of the active indicator rework. With F4 and D7. |

## Phase 4: modules and the docs app

Each module has a pure `engine` folder with no directive.
These cores can run on the server today, so each module can render its markup on the server with client islands for the interaction.

| # | Element | Problem | Method | Scope | Notes |
|---|---|---|---|---|---|
| M1 | Chart tier and chrome (`modules/chart/engine/chart-tier.ts`) | The tier comes from the measured width. On the server the width is 0, so the tier is `compact`. After the measure, a narrow tile can drop its header and legend, and a wide one changes its ticks and titles. | Decide the tier with container queries, as `dashboard-first-paint.ts` does for the board. The server then paints the final chrome. | M | Do before M2. |
| M2 | Chart SVG on the server (`modules/chart/engine/chart-frame`) | No SVG renders until the size is measured, so tiles fill in after hydration. | Draw on the server with a `viewBox` that scales, as `SeatChartPrepaint` and `MapPlat` do. Text goes in an HTML layer placed in percent, or the server draws one SVG for each container step. A pure `renderChartSvg(core, box)` serves the server and the client. | XL | Spike S4. |
| M3 | Chart text widths (`modules/chart/engine/use-chart-text-width.ts`) | A layout effect measures the text. The server uses an estimate for each character. Once M2 lands, the step from estimate to measure moves the gutter. | A table of advance widths from the shipped fonts (`utilities/text-extent.ts`), which the server and the client read alike, so the server computes exact widths. The grid column fit (M9) uses the same table. | L | |
| M4 | Chart legend (`modules/chart/engine/chart-legend/legend.tsx`) | The server paints each item. A layout effect then cuts the list to its row limit and adds a `+N` chip, so the legend shrinks and the plot moves. The side panel of a pie paints one column, and the fit can open a second column, which makes the plot narrower. | The table of text widths gives the width of each switch. Container queries give the cut and the chip at the width of the chart, as the fit gives them: the rows of a band, and the row of a side panel below `@sm`. From `@sm`, the chart body of a side panel is a size container where the frame sets its height (a ratio, a fill, or a fixed height), and its queries give the grid of the panel at the height of the body and the width of the chart. | M | Spike S16. A pie with callouts sizes its body to its content, so it gets no rules, and its legend still moves at the fit. |
| M5 | Chart marks motion (`modules/chart/engine/chart-motion.ts`) | The entry uses Motion `initial`, and the reduced-motion value picks the mount state. The server snapshot "reduced" draws the server marks at rest, so these readers keep that snapshot and flip after hydration. If F2 alone changed the snapshot to "not reduced", each server mark would stay at its `initial` state, such as opacity 0 or a scale of 0, until the Motion chunk loads. | Draw the final state on the server. Do the entry with `@starting-style` under `motion-safe:`, behind a mark that the client writes after hydration. Then a server mark rests, a mark that mounts later enters, and under reduced motion a mark lands at once. A plain `@starting-style` or keyframe plays on each server mark at the first paint. `@starting-style` also plays again when an element leaves `display: none`, as in a hidden `Activity`, so the entry needs a window that closes after the first entry. A unit must be correct with no provider, so the mark cannot come only from `AppearanceProvider`. Keep Motion for updates. Sparkline drops Motion: its marks enter through CSS, and a later change of the data moves them at once. The map marks drop Motion too: each mark enters in a window of its own when it first draws, and again when a legend toggle shows it. | L | After M2. Spike S21. The same applies to the map dots, the map lines, and the geofence, to sparkline, and to the heatmap cells. |
| M6 | Chart data table and time axis | The hidden data table renders no rows on the server. The time ticks read the zone of the browser. | Render the table from the data on the server. Read the dates in the `timeZone` of `LocaleProvider`, so the server and the browser place the same instants. The date text waits for hydration (CONVENTIONS §3.10), because the date data of Node and of a browser can write different text for one format. Thus the server table leaves the row headers of a date axis blank. When M2 draws the axis on the server, the time ticks take their places there, and their labels wait in the same way. | S, M | |
| M7 | Map frame (`modules/map/use-map-shape.ts`) | The server draws the canonical `viewBox`. After the measure, the `viewBox` changes and the fit recenters when the aspect differs. | Server-render the canonical fit with a `preserveAspectRatio` that equals the measured fit. Paint the region fills and the legend on the server. Do the color wash with `@starting-style`. | L | |
| M8 | Dashboard board (`modules/dashboard`) | First-paint rules cover tiles with a saved layout entry. Other tiles and content-height claims land after hydration. | Extend the first-paint rules to tiles with no entry. Claim height with CSS, not a JS claim. Render the grid and the tile chrome on the server, with the edit, drag, and resize parts as a lazy island. | L | The charts in the tiles come with M1 and M2. |
| M9 | Grid column sizing (`modules/grid/use-grid-column-sizing.ts`) | A layout effect fits the columns to their content, and a font load fits them again. | Compute the widths on the server from the font table of M3, or keep the auto layout of the browser as the final layout and do not fit it again. | L | |
| M10 | Grid rows on the server (`modules/grid`) | The read-only tree is client for roving and selection. | A pure row render shared by the server and the client, with a client island for the cursor that binds through `data-*` and event delegation. | XL | Spike S17. |
| M11 | Grid window and reorder | The first window guesses a height. The reorder chunk mounts the table again inside the drag context. | Row heights fixed in CSS, and a first window from a size in the markup (F8). Wrap the drag context from the first render, with no remount. | M | |
| M12 | Chat transcript (`modules/chat/chat-transcript.tsx`) | The server paints a spacer and no rows. Hydration mounts the rows and scrolls to the end. | Render the tail rows on the server, pinned to the end with `scroll-initial-target` on the newest row. Virtualize only above the tail. | L | Spike S3. |
| M13 | Wysiwyg static (`modules/wysiwyg`) | `WysiwygStatic` draws on the server but sits behind a client gate. | A read-only static export. Watch the trailing break and the whitespace that ProseMirror writes. | S | |
| M14 | Kanban (`modules/kanban`) | The board is client for the drag. | Server columns and cards from the pure board engine, with the drag and the keyboard as an island. | L | Low priority. |
| D1 | Replay header of the docs examples (`docs/kit/example/use-remount.ts`) | Through F2, the server renders no Replay header, and after hydration the header row appears for most readers, so the example moves down. Each chart page shows it. | Always render the header and the button for `replay`. Hide both with a reduced-motion variant that covers the media query and the `reduced-motion` root class. | S | Highest value in the docs app. A variant for the root class may not exist yet. |
| D2 | API entry for a hash (`docs/kit/api-table.tsx`) | On a load with a `#prop` hash, an effect opens the entry and scrolls after hydration. | Render the entries as `<details name>` or as panels with `hidden="until-found"`, so the hash opens the entry natively. | S to M | Measure the weight of the closed entries in the HTML. |
| D3 | Index rail room (`docs/app/index-rail`) | The server draws each mark. A resize observer then drops letters and icons on a short sidebar. | Container height queries on the rail hide the letters or the icons. Drop the measure. | M | |
| D4 | Main scroll on a hash load (`docs/app/use-navigation-scroll.ts`) | A layout effect scrolls the main box to the hash after the paint. | `:target { scroll-initial-target: nearest }` on the scroll box. | S | Spike S18. |
| D5 | Sidebar HTML weight (`docs/app/sidebar.tsx`) | Each page carries the full sidebar markup, mostly the same long class strings on each row. A big page paints half parsed for a frame. | Give the recipe a short stable class for a sidebar row and a section trigger, with the utilities in a generated rule. Or style the rows from the list with a descendant selector. | M | Spike S19. `content-visibility` on the sections is a second spike. |
| D6 | Closed sidebar sections (`docs/app/use-sections-open.ts`) | The prerender has each section open. The root marks of the docs server hide the closed ones, so the static preview collapses them at hydration. | Accept: the docs server is the host. | none | Record only. |
| D7 | Docs shell (`docs/app/root.tsx`) | The document layout and the shell are client. `SidebarLayout` is a static frame, but the shell around it is client. | A server layout with client parts: the `AppearanceProvider` leaf, the toggle button, the link and path of `UIProvider`, and the scroll box. `SidebarLayout` takes server children through slots. | L | After D8 proves the mode. |
| D8 | React Server Components mode of the docs app | React Router 8.5 has an experimental RSC framework mode that can prerender with `ssr: false`. It refuses `buildEnd`, which the docs config uses to move the build, prerender the locales, and inline the critical CSS. It needs `@vitejs/plugin-rsc` and `react-server-dom-webpack`. It writes the RSC payload inline in each HTML page, so the HTML grows. | Move the `buildEnd` steps to a Vite plugin hook or a script after the build. Rewrite the locale prerender against the RSC handler. Serve the `.rsc` files from the docs server. Write a custom `entry.ssr` that keeps the static `prerender`. Keep the sidebar a client component with a small prop, so the payload does not repeat it. | XL | Spike S20. The gain is JS (the API data, the code highlights, the kit), not HTML weight. |
| D9 | API reference and example code on the server | The API JSON and the highlighted example code load into the client chunk of each page. | Under D8, render the API rows and the highlighted code as server markup inside client disclosure parts. | M | After D8. |

## Spikes

Each spike proves one method on one unit in a scratch branch, and reports what it measured.
It changes no shipped code.

| # | Proves | For |
|---|---|---|
| S2 | A Stepper can take its orientation and its slots from CSS and projections, and keep the keyboard axis right after hydration. | F4, T4 |
| S3 | A virtual window seeded from a size in the markup gives the same rows in the server and the client render, and a chat tail can pin to the end with `scroll-initial-target`. | F8, U11, M12 |
| S4 | A chart drawn with a scaled `viewBox` and an HTML text layer looks the same as the measured chart at three widths, and the measure after hydration changes no mark. | F9, M2 |
| S5 | The fill height of a grid can come from container queries, with no measure. | F11 |
| S6 | A client hint gives the platform to the server, or both key sets fit one box with no visible change. | F14 |
| S7 | Which consumers of `useLazyModule` paint the gated UI at mount, and whether Suspense in both renders keeps them stable. | F15 |
| S9 | A sizer with server text reserves the width of the relative time text in each locale. | U5 |
| S10 | `field-sizing: content` gives the same box as the JS fit in the supported browsers, and the reason in `textarea.tsx` no longer holds. | U6 |
| S11 | A separator with no inline size keeps the look of the toolbar in each mode. | U7 |
| S12 | The server can read the size of the first page of a PDF at an acceptable cost. | U16 |
| S13 | The server and the browsers write the same currency affix, or a server affix removes the difference. | U17 |
| S14 | The surface defaults of Button and the ids of the field parts can cross as DOM and as deterministic ids, with no change of the API. | T9, T10 |
| S15 | `<details name>` with `interpolate-size` gives the behavior and the motion of Accordion, and keeps the API. | T11 |
| S16 | CSS can clamp the legend rows and place the `+N` chip with no measure. | M4 |
| S17 | A server grid with a delegated client cursor keeps roving, selection, and the editing chunk. | M10 |
| S18 | `scroll-initial-target` on `:target` works in a nested scroller at parse time. | D4 |
| S19 | The critical CSS step finds the generated rules of a short class, and the cut in bytes of the sidebar. | D5 |
| S20 | One page and one tab build in RSC mode with `ssr: false`, prerender, and the base path. The `buildEnd` steps run after the build. The Spanish HTML and `.rsc` files build and serve. A static `entry.ssr` works. The page chunk loses the API JSON. The HTML grows by less than an agreed limit. The frame before hydration equals the frame after. The inline payload scripts agree with `inline-script-boundary.test.ts`. | D8 |
| S21 | A chart mark can enter with `@starting-style` behind a mark written after hydration, in Chromium, Firefox, and WebKit. The entry does not play again after `display: none`, and it keeps the stagger and the spring of the Motion entry. | M5 |

## Already stable

The spike found no work in these areas: the structure units, `AuthLayout`, the static leaves of the gate, `DensityProvider`, the overlays that open after mount, the gesture and store hooks, the focus and a11y hooks (they write attributes only), `useTruncation`, Resizable, Slider, Odometer, Tree, Wysiwyg toolbar state (#4577), and CodeBlock highlight at the first paint (#4579).
