# Grids

## Methodology

Each scenario drives the deterministic shipment rows (`shipments` in [`__benchmarks__/fixtures.ts`](../../fixtures.ts), LCG-seeded, 8 columns) into a fixed 960×600 box, with the animations off and fixed 120px columns ([`grids.tsx`](../grids.tsx)).
The ui grid renders through React (`createRoot` + `flushSync`).
Each operation is timed until a paint probe sees the expected cell text in the live DOM.
A row that the grid defers onto an animation frame therefore costs the frames it defers, and the suite trusts no "ready" signal.

- [`grid-mount.bench.tsx`](../grid-mount.bench.tsx): full mount-to-painted-rows plus teardown per iteration, at 1k / 10k / 100k rows.

- [`grid-update.bench.tsx`](../grid-update.bench.tsx): whole-dataset refresh on a live grid (same row ids, new values), alternating two same-shape datasets so no iteration bails on an equality guard, at 10k / 100k.

- [`grid-sort.bench.tsx`](../grid-sort.bench.tsx): an asc/desc sort flip on `id` through the controlled `sort` binding, so the grid re-sorts the full dataset and repaints the window, at 10k / 100k.

- [`grid-scroll.bench.tsx`](../grid-scroll.bench.tsx): a top-to-bottom-and-back sweep in 12 even jumps, one settled frame per step plus a fully-painted probe at each end, the virtualization stress, at 10k / 100k.

- [`grid-filter.bench.tsx`](../grid-filter.bench.tsx): a quick-filter term applied and then cleared, settled on painted survivors at each end, so one sample covers the narrowing a keystroke produces and the widening a backspace does, at 10k / 100k.
  The ui grid takes the term through its `search` binding and searches the columns that declare a `value` accessor, so every bench column declares one.
  A second pair of scenarios runs the same cycle on a grid that sorts on `id` in descending order, so the search and the sort work together.

- [`grid-column-filter.bench.tsx`](../grid-column-filter.bench.tsx): a `contains` filter on the carrier column, applied and then cleared, at 10k / 100k.
  It settles on painted survivors at each end, as the quick-filter scenario does.
  The ui grid takes the filter through its `columnFilters` binding.
  Only this scenario mounts the carrier column as filterable, so no filter affordance adds to the cost of the others.

- [`grid-paginate.bench.tsx`](../grid-paginate.bench.tsx): client pagination with 100 rows on each page, at 10k / 100k.
  Three scenarios run: a mount, a flip to the second page and back, and an asc/desc sort flip on `id`.
  The ui grid pages through its `pagination` binding.
  Only this scenario mounts the grid paginated.

- [`grid-total.bench.tsx`](../grid-total.bench.tsx): a grand total that sums the loads and the weight.
  Three scenarios run: a mount at 10k / 100k, and at 100k an asc/desc sort flip on `id` and a quick filter applied and cleared.

- [`grid-facets.bench.tsx`](../grid-facets.bench.tsx): a mount, then the first open of a `select` filter on the carrier column, which lists the carriers of the rows, at 10k / 100k.
  A reopen on the same data reads a cached list, so the scenario times the first open.

- [`grid-group.bench.tsx`](../grid-group.bench.tsx): client grouping by carrier, with every group open.
  Three scenarios run: a mount at 10k / 100k, and at 100k an asc/desc sort flip on `id` and a quick filter applied and cleared.
  The clear settles on the first row of the first group, which the filter removes.

- [`grid-resize-drag.bench.tsx`](../grid-resize-drag.bench.tsx): a drag on the resize handle of the origin column: a press, ten moves of 8px, and a release, at 10k rows with a window.
  Each move gets one frame from a fake frame clock (`withFrameClock` in [`harness.ts`](../harness.ts)), and a read of the header rect after each frame forces layout.
  Three rows run: `truncate`, `truncate={false}`, and `truncate` with no layout read.

- [`grid-resize-truncation.bench.tsx`](../grid-resize-truncation.bench.tsx): a toggle of the origin column between a width that truncates its city names and a width that fits them, through the controlled `columnSizing` binding, at 1k and 3k rows without a window.
  No cell is visited, and each sample waits three frames.
  Three rows run: `truncate`, `truncate={false}`, and `truncate` with `origin` and `destination` frozen to the left edge.

- [`grid-edit.bench.tsx`](../grid-edit.bench.tsx): a row edit that opens and closes, at 1k rows without a window and 10k rows with a window, and a move of the open cell under `scope: 'cell'`, at 1k rows without a window.
  Each sample commits through `flushSync`, reads the rect of the host, and counts the editors.

- [`grid-append.bench.tsx`](../grid-append.bench.tsx): an infinite-scroll append of 50 rows at the end of 10k loaded rows, on a grid that the autosizer sizes.
  The `hold` grid keeps the default `stableColumnWidths`, and the `widen` grid sets it to `false`, so the difference of the two rows is the cost of the width pass.

- [`grid-fit.bench.tsx`](../grid-fit.bench.tsx): the column fit of a grid that the autosizer sizes, at 1k rows with no window and no declared width, as the admin users grid mounts.
  Two scenarios run: a mount, and an asc/desc sort flip on `id`.
  Each sample ends one rendered frame after the paint probe, so the style and layout work that the commit leaves to the browser is in the sample.
  The `navigable` rows mount the cell cursor.

- [`grid-cursor.bench.tsx`](../grid-cursor.bench.tsx): one arrow move of the cell cursor, down one row and back up, at 1k rows without a window.
  Each sample ends one rendered frame after the key press.
  The `fill handle` row is an editable grid with a range, which shows the fill handle on the active cell.
  The `navigable` row shows no handle, and is the floor.

- [`grid-range.bench.tsx`](../grid-range.bench.tsx): one extend of the cell range by key, with Shift and Ctrl+End, across 1k rows without a window, and the shrink back with Shift and Ctrl+Home.
  Each of the 8,000 cells flips its range flag in each sample, so the row measures the fanout of the cursor store.
  Each sample ends one rendered frame after the key press.
  The `fill handle` row is an editable grid, and the `read-only` row is a navigable grid.
  The `range figures` row is the read-only grid with `footer.rangeFigures`.
  Its figures render after the range, so its sample ends on the first rendered frame that shows the figures of the whole grid, or none after the shrink.

- [`grid-group-expand.bench.tsx`](../grid-group-expand.bench.tsx): the expand and the collapse of one group, at 10k rows grouped by carrier with every group closed at mount.
  Each sample clicks the disclosure under `flushSync` and then waits one task, so the render that drops the entering rows is in the sample.
  The sample settles on no frame.
  Before the bench registers, the file logs the time, the commits, and the renders of the grouped body for the click and for the task after it.

- [`grid-group-manager.bench.tsx`](../grid-group-manager.bench.tsx): one rename keystroke in the group editor of the column manager, at 8 groups of 40 columns and 40 ungrouped columns.
  The editor mounts on its own, and each sample commits the keystroke under `flushSync`.
  The `layout` row also reads the rect of the editor.
  Before the benches register, the file logs the zones, the rows, and the menus that one keystroke renders.

- [`grid-density.bench.tsx`](../grid-density.bench.tsx): the restyle cost of the density classes, at 1k rows with no window and fixed 120px columns, under 0, 1, and 2 density scopes.
  The status cell of each row renders a `Badge`.
  Under 0 and 1 scope the badge is a slot (`data-density="slot"`), because the grid has no slot of its own.
  Under 2 scopes it is not a slot, so each row keeps the shape of the first record, where a slot 3 deep took the wrong step.
  Three scenarios run: a mount, an asc/desc sort flip on `id`, and a switch of the root density between `sm` and `lg` through `writeRootDensity`.
  Each sample forces the style and the layout with a read of the height of the grid, and waits for no rendered frame.
  The switch also waits one task, in which the root observer renders the grid again.
  A fourth scenario measures the matched-properties cache: two grids of 1k rows, where each cell holds a span that is its own scope, with stepped classes that have equal stops at `md` and `lg`.
  In one grid each span is `md`, and in the other the rows alternate `md` and `lg`.
  A sample hides the grid, then shows it and forces the style and the layout.
  Before the benches register, the file logs the badge padding of each row, the geometry of the two cache grids, and the `RecalcStyleDuration` and the `LayoutDuration` of each scenario from the Chromium `Performance` domain, through `cdp()`.

The two group files count renders with [`render-count.ts`](../render-count.ts).
It installs a minimal React DevTools hook before `react-dom` loads, and counts each component that did work in a commit.
A component that runs and then bails out does not count, as in React DevTools.

The ui grid keeps its built-in chrome (the toolbar with export, and the accessible announcements) in each scenario.
React runs in production mode, for the reason that the intro gives.

## Standings (2026-07-10, this workstation)

Absolute numbers move with hardware: this table was re-measured on a faster machine than the round-one/two figures the optimization log's relative deltas cite, so read the deltas there, the ratios here.
Mean ms per iteration, ui (before this suite's off-engine work → after) / AG Grid / MUI X: **bold** marks a scenario where the ui number beats both rivals.
The `before` column benches the pre-off-engine grid source through the same harness on the same machine, so the before/after is a true same-machine delta.

| Scenario | ui before | ui | AG Grid | MUI X |
| --- | ---: | ---: | ---: | ---: |
| mount · 1,000 × 8 | 7.3 | **4.9** | 11.0 | 9.7 |
| mount · 10,000 × 8 | 17.5 | **5.5** | 15.6 | 10.6 |
| mount · 100,000 × 8 | 157 | **16.0** | 50.1 | 25.4 |
| update · 10,000 × 8 | 15.8 | **3.0** | 5.3 | 19.8 |
| update · 100,000 × 8 | 155 | **12.2** | 54.2 | 24.5 |
| sort · 10,000 · flip | 24.8 | 9.5 | 9.8 | 6.5 |
| sort · 100,000 · flip | 162 | 40.2 | 23.1 | 31.3 |
| scroll · 10,000 · round trip | 235 | **206.7** | 217.0 | n/a |
| scroll · 100,000 · round trip | 218 | **206.7** | 246.3 | n/a |

The structural row-model lever landed, and the board turned over: the ui grid now beats **both** competitors on every mount and every update, the 100k mount ~3× under AG (16 vs 50) and the 100k update over 4× under it (12 vs 54).
The whole linear term is gone from the untransformed paths, so mount and update barely move from 1k to 100k (5 → 16ms, 3 → 12ms) where the competitors climb.
Scroll is unchanged here: that win landed earlier (#954's lazy truncation) and still beats AG; this PR left it flat, as the before/after shows.

### Quick filter (2026-08-02, this container)

Added with the pure-core suite, so it carries no earlier baseline.
Mean ms per iteration for one apply-and-clear cycle.

| Scenario | ui | AG Grid | MUI X |
| --- | ---: | ---: | ---: |
| filter · 10,000 · apply + clear | 51.1 | 65.6 | 46.9 |
| filter · 100,000 · apply + clear | 211.9 | 204.9 | 173.5 |

The suite's second open scenario, and the only one besides sort where the module does not lead: MUI takes both sizes (1.09× at 10k, 1.22× at 100k) and AG draws level at 100k.
Filtering is the one path that still forces the engine's row model: `resolveActiveEngineTransform` (which #1388 removed) counts a non-empty query as an active transform, so a filtered grid materializes a `Row` per datum, exactly the linear term levers 5–8 took off mount, update, and sort.
The same off-engine treatment applies: a sole-filter grid can scan `rows` directly through the shared `columnAccessor`, as `sortRowsSmart` does.
Below that sits the decode (a quick filter reads every searchable cell of every row on every keystroke) which is the same cached-`SortKey` lever sort is waiting on, over the same values.

Sort took the off-engine path too and closed most of its gap: 100k sort fell from 162 to 40ms (from 7× behind AG to 1.7×, from 5× behind MUI to 1.3×), and 10k from 25 to 9.5ms (now edging AG, still behind MUI's 6.5).
A sort that is the grid's only transform now orders `rows` directly, off the engine, like mount and update, but it still trails both rivals at 100k, the suite's one open scenario.
The 40-vs-23 residual is the decode: an asc↔desc flip re-derives every row's `SortKey` (the `parseNumeric` regex work) even though only the direction changed.
The next lever is caching the decoded keys per (rows, column) so a flip re-sorts without re-decoding (a `WeakMap` keyed on the `rows` array, no manual invalidation) which should close the AG gap.
Below that, the per-cell render is the last rung: a cell-tree diet (`GridDataCell` → `TableCell` → span) for the residual per-row constant.

### Drag and edit (2026-09-25, this container)

These scenarios came with the fake frame clock, so they have no earlier baseline.
The table gives the ui grid only, in mean ms per iteration.
Each value is the median over three runs.

| Scenario | ui |
| --- | ---: |
| resize drag · 10,000 · `truncate` | 53.6 |
| resize drag · 10,000 · `truncate={false}` | 39.8 |
| resize drag · 10,000 · script only | 26.7 |
| edit · row open + close · 1,000 · un-windowed | 12.2 |
| edit · row open + close · 10,000 · windowed | 3.6 |
| edit · cell move · 1,000 · un-windowed | 9.5 |

The drag runs under `withFrameClock`, which puts a manual queue in place of `requestAnimationFrame` for the sample.
The table engine throttles each move onto a frame, and a real frame costs about 17 ms here.
Without the clock, a drag of ten moves waits out ten frames.
With the clock, each move gets one frame and no wait.
Paint is outside the sample in each scenario.
A drag row gives the script work and the layout that the rect reads force.

Three rows are the regression sentinels.
The script-only drag leaves out the layout reads, so it moves only when the script work moves.
The two edit rows at 1,000 rows have no window, so each row stays mounted, and a cost that reaches each row shows there first.
A scratch run against `81c2c35`, the commit before #1347 and #1348, proved the three rows.
There the two edit rows were 4 to 10 times slower, and the script-only drag was 19% to 25% slower, in two interleaved rounds.

### Density restyle (2026-10-14, this container)

This is the first record of [`grid-density.bench.tsx`](../grid-density.bench.tsx), on `main` with the density rungs, before each stepped class read the weights of its scope.
It is the baseline of that change, and a later record compares with it.
The nearest scope is `md`, as the bare root is.
Two scopes put `lg` outside `md`.

The badge is a slot only where the rungs on `main` ranked its depth: in the rows of 0 and 1 scope.
The root counts as no depth and the slot as one, so a slot under 2 scopes is 3 deep, and on `main` it takes the wrong step.
Without the slot, the 2-scope row has one geometry before and after the change.
The start-up check of the file logs the badge padding of each row: 5 px under 0 and 1 scope (the slot takes `sm`), and 7 px under 2 scopes (the badge takes `md`).
So the rows of one scenario do not have the same geometry.
Compare one row across the records, not one row with another.

Mean ms per iteration, in Chromium.
Each value is the median of three runs.
The wall column is the Vitest sample.
The `Performance` columns are the means of ten runs that the file logs before the benches register.

| Scenario | Row | Wall | `RecalcStyleDuration` | `LayoutDuration` |
| --- | --- | ---: | ---: | ---: |
| mount · 1,000 × 8 | 0 scopes · slot | 484.1 | 213.8 | 95.0 |
| mount · 1,000 × 8 | 1 scope · slot | 713.2 | 425.4 | 96.1 |
| mount · 1,000 × 8 | 2 scopes · no slot | 666.8 | 399.7 | 113.0 |
| sort · 1,000 · flip | 0 scopes · slot | 336.7 | 205.5 | 84.9 |
| sort · 1,000 · flip | 1 scope · slot | 562.3 | 416.7 | 97.6 |
| sort · 1,000 · flip | 2 scopes · no slot | 507.8 | 392.9 | 80.7 |
| root switch · `sm`/`lg` | 0 scopes · slot | 400.6 | 229.9 | 95.2 |
| root switch · `sm`/`lg` | 1 scope · slot | 454.8 | 423.6 | 0.0 |
| root switch · `sm`/`lg` | 2 scopes · no slot | 427.9 | 420.8 | 0.0 |
| cache · show · 1,000 × 8 | one value · `md` | 367.2 | 304.5 | 81.3 |
| cache · show · 1,000 × 8 | alternate · `md`/`lg` | 363.4 | 307.7 | 76.9 |

**Style recalc is the largest part of each sample.**
It is about half of the wall time or more in each row, and layout is less than a quarter.

**One scope doubles the style recalc of a mount and of a sort.**
A second scope with no slot costs a little less than one scope with a slot.
The rows have different geometry, so this difference is not only the cost of the rungs.

**A root switch restyles a grid that a scope holds at one step.**
Under a scope, no computed value changes, and the switch runs no layout.
The switch still costs more style recalc than under no scope.
The cause is not measured.
A cell in a scope matches the rungs of more depths, which is a possible cause.

**The switch is far past the frame budget at each count of scopes.**
Main is already past it on this grid, so compare a later build with this baseline, not with the frame budget.

**The matched-properties cache gives no measurable difference.**
The two cache grids have the same geometry (the start-up check logs a body of 40,000 × 960 px and a span padding of 12 px in each), and 4,000 of the 8,000 spans in the alternate grid are `lg`.
The style recalc of a show is within 1% between the two grids in each run, and that is less than the noise.
So the cost of the cache entries that the spans under different steps do not share is not more than the noise on this grid.

The rows are noisy.
The relative margin of error of a run was up to ±31%, and the load average of the container was between 2 and 7 on 4 cores, while other agents ran.

## Optimization log

Each entry names the change and the scenarios it moved.

1. **Cached natural collator** ([`grid-sorting-utilities.ts`](../../../modules/grid/engine/grid-sort/utilities.ts)).
   The smart comparator's string fallback ran `localeCompare(…, { numeric: true })`, which re-resolves collation machinery on every call: O(N log N) times per sort; a shared `Intl.Collator` answers the same ordering.
   Sort 100k 1,562 → ~750, sort 10k 183 → ~104.

2. **Lazily-armed truncation measure** ([`use-truncation.ts`](../../../hooks/use-truncation.ts)).
   Every mounted cell measured overflow (`scrollWidth` + two `Range`/element rect reads) in a layout effect on every commit: a scroll step remounts ~270 cells, and the census read ~350 of each per step, ~70ms of forced measurement for a flag that only gates hover/focus reveals no unvisited cell can show.
   The first pointer/focus contact now arms the element (a `flushSync` on the element-level event lands the state before the tooltip's root-delegated hover logic evaluates the same contact), and only armed elements re-measure.
   Scroll 10k round trip 3,627 → ~1,650, 100k 3,718 → ~1,680; update 100k 587 → ~435 (its remounted windows carried the same per-commit measures).

3. **Contact-mounted reveal machinery** ([`grid-cell-content.tsx`](../../../modules/grid/grid-cell-content.tsx), `contacted` from [`use-truncation.ts`](../../../hooks/use-truncation.ts)).
   Every data cell mounted the full floating-ui `Tooltip` hook stack to gate a reveal almost no cell ever opens: ~150µs of the ~250µs per-cell render, the largest single term in mount and scroll (measured by benching `cellTooltip: () => null` against the default).
   The stack now mounts on the first pointer/focus contact with a cell that measures truncated; the wrap reparents the span once at that mount, and the hook's callback ref re-binds its observation to the replacement node (the stranded-observer hazard that once kept the tooltip permanently mounted).
   Gating on *truncated*, not just contact, is a correctness condition too: an in-place editor lives inside the span, and a reparent triggered by its own focus or a passing pointer would tear down a focused editor holding a draft; a fitting cell stays a bare span through any contact.
   Scroll 10k 1,650 → 653 and 100k 1,680 → 655 (both now past AG); mount 1k 39 → 22 (past both); mount 10k 75 → 59; update 10k 73 → 47; plain 300-row mount ~700 → ~210, 500-row ~1,100 → ~340.

4. **Deferred observation, suspended drags, shared descriptors** ([`use-truncation.ts`](../../../hooks/use-truncation.ts), [`grid-row.tsx`](../../../modules/grid/grid-row.tsx), [`grid-cell-content.tsx`](../../../modules/grid/grid-cell-content.tsx)).
   The width `ResizeObserver` and `fonts.ready` subscription defer to first contact with the rest of the reveal: an unvisited cell now costs two listener registrations and nothing else per mount or recycle.
   Truncation measurement stands down entirely while a column drag-resize is in flight (`suspended`; the reveal is held closed through a drag anyway) and the settle re-measures.
   The per-cell `{ kind: 'auto' }` tooltip descriptor and the static span/tooltip classes are shared module constants rather than per-render allocations.

5. **Lite-cell body path** ([`grid-row.tsx`](../../../modules/grid/grid-row.tsx), [`grid-group-leaf-row.tsx`](../../../modules/grid/grid-group-leaf-row.tsx)).
   The body rendered every cell through the engine (`table.getRow(key).getVisibleCells()` per row, `flexRender` per cell), which forced a TanStack `Row` object per datum even on a grid no sort, filter, or grouping had touched (the engine's row construction in the profile, the whole linear term).
   Rows now render straight from `renderRows` × `visibleColumns`, calling each column's `cell(row)` inline with no engine row or cell object between; the pointer handlers resolve a clicked cell against the column list instead of the engine cells.
   The grouped body kept engine cells at first.
   It now renders from the grid's plain group tree in the same way.

6. **Materialization gated on active transform** ([`use-grid-table.ts`](../../../modules/grid/use-grid-table.ts) `resolveActiveEngineTransform`, removed by entry 19).
   With the body off the engine, the row model is built only when a transform is *actively* reshaping the rows: capability is not activity, so an empty sort list, a configured search with no query, and a filter surface with no entries all hand `rows` straight through.
   A plain mount and a data refresh no longer materialize at all.
   Mount 100k ~450 → 16 and update 100k ~440 → 13 (both now an order of magnitude past AG); mount and update stay near-flat 1k → 100k where the engine term used to dominate.

7. **Autosizer fingerprint off the row model** ([`use-grid-column-sizing.ts`](../../../modules/grid/use-grid-column-sizing.ts), [`use-grid-table.ts`](../../../modules/grid/use-grid-table.ts)).
   The column autosizer fingerprinted the rendered rows through `table.getRowModel()`, which alone materialized the engine model on every resizable-by-default grid, undoing lever 6.
   It now takes a `rowsSignature` (count and end keys) the grid already derived, so nothing touches the engine model on the plain path.
   The update bench's settle gained a one-frame yield per refresh ([`grid-update.bench.tsx`](../grid-update.bench.tsx)): a synchronous contender otherwise settles in zero frames, so the harness chained dozens of `flushSync` refreshes in one tick with no paint between, an unrealistic cadence (a polling dashboard paints between refreshes) that piled the grid's one benign post-commit re-render into React's nested-update guard.
   The frame is near-free with the frame-rate limit off and lands on every contender alike; the post-commit re-render itself (a low-priority `update`-phase commit on a data swap, pre-existing and independent of these levers) stays open as a minor cleanup.

8. **Off-engine client sort** ([`grid-sorting-utilities.ts`](../../../modules/grid/engine/grid-sort/utilities.ts) `sortRowsSmart`, [`use-grid-client-view.ts`](../../../modules/grid/use-grid-client-view.ts) `useGridClientView`).
   Sort was the last transform still forcing the engine model: a plain sorted grid built a `Row` per datum and paid a per-comparison `WeakMap` + `Map` sort-key lookup on top.
   A sort that is the grid's *sole* transform now orders `rows` directly through `sortRowsSmart`, a decorate-sort-undecorate that decodes each row's `SortKey` once and sorts pre-decoded keys: matching the engine's `makeSmartSortingFn` (which #2049 removed) exactly (empties last under both directions, multi-column priority, stable tie-break) so it interchanges with `getSortedRowModel` when a filter or grouping is also live.
   The column accessor the sort reads is the shared `columnAccessor` (one resolution sort, filter, aggregation, and export now all read through).
   Sort 100k 162 → 40 (from 7× behind AG to 1.7×, still trailing both rivals), 10k 25 → 9.5 (now edging AG, still behind MUI).
   The residual is the re-decode on a direction flip: the open `WeakMap`-cache lever above.
   The grid now runs the two halves of `sortRowsSmart` itself (`cachedSortOrder` and `materializeSort`), and `sortRowsSmart` stays as the composed form for the tests and the benchmarks.

9. **Off-engine quick search** ([`search.ts`](../../../modules/grid/engine/grid-search/search.ts) `searchRowIndices`, [`use-grid-client-view.ts`](../../../modules/grid/use-grid-client-view.ts) `useGridClientView`, 2026-09-25, this container).
   The quick search was the last common transform that forced the engine model.
   TanStack Table v9 also made that model dearer: each filter pass gives each row two new objects.
   A search that is the only transform now runs off the engine, and a sort after it orders the kept rows.
   A property test holds the kept rows equal to those of the engine filter.
   Median of three interleaved pairs against the engine search: the 100k apply-and-clear cycle fell from 229.8 to 119.1ms (−48%, each pair −44% to −49%), and the 10k cycle fell from 58.1 to 47.6ms (−18%).
   At 100k the module now leads both contenders (AG 234.7ms, MUI 177.0ms), and at 10k it sits level with MUI.
   The contenders and the sort flips stayed within noise.
   A search next to pagination, a column filter, or grouping still runs in the engine.
   The grid now runs `compileSearch` and `filterRowIndices` itself (entry 11), and `searchRowIndices` stays as the composed form for the tests.

10. **Settle through a store, not the rows** ([`settle.ts`](../../../modules/grid/engine/grid-sizing/settle.ts) `GridSettleStore`, [`use-grid-truncation.ts`](../../../modules/grid/use-grid-truncation.ts), 2026-09-25, this container).
    Each row took the settled width of every column as a prop, only so that a visited cell could measure its truncation again.
    A resize therefore rendered every row, and every cell of the resized column.
    The grid now publishes the settled widths to a store after each commit, and the store calls only the listeners of the changed columns.
    Only a visited cell subscribes, so a resize renders no row.
    Median of three interleaved pairs against the previous build, un-windowed, with truncation: 1k 109.3 → 97.1ms (−11%) and 3k 215.5 → 171.2ms (−21%).
    With the React Compiler: 1k 118.7 → 98.2ms (−17%) and 3k 225.7 → 168.1ms (−25%).
    The compiled 1k resize is now level with the plain one.

11. **Off-engine column filters** ([`filter.ts`](../../../modules/grid/engine/grid-filter/filter.ts) `compileColumnFilters`, [`query-evaluate.ts`](../../../modules/query/engine/query-evaluate.ts) `compileQuery`, [`use-grid-client-view.ts`](../../../modules/grid/use-grid-client-view.ts) `useGridClientView`, 2026-09-25, this container).
    A column filter forced the engine row model, and the engine filter walked the query tree for each row.
    The grid now compiles each filter into a row test one time for each filter change.
    The compile drops each rule that puts no constraint on the rows, so a row walks only the rules that remain.
    The column filters and the quick search then run in one pass over the rows, when no pagination or grouping is live.
    Property tests hold the kept rows equal to those of the engine filter, and the compiled test equal to `evaluateQuery`.
    The new column-filter scenario gives the median of three interleaved pairs against `main`:

    | Scenario | `main` | branch | each pair |
    | --- | ---: | ---: | --- |
    | column filter · 100,000 · plain | 150.9 | 84.6 | −44%, −45%, −38% |
    | column filter · 100,000 · compiled | 142.3 | 91.4 | −43%, −36%, −31% |
    | column filter · 10,000 · plain | 51.4 | 48.7 | −2%, −11%, −11% |
    | column filter · 10,000 · compiled | 47.7 | 47.6 | mixed |

    At 100k the module now leads both contenders in one run on the same machine (AG 119.0ms, MUI 102.5ms). At 10k all three sit near 45ms. The quick filter and the sort flips stayed within noise in both builds. A filter next to pagination or grouping still runs in the engine.

12. **Frozen offsets without a render of the rows** ([`offsets.ts`](../../../modules/grid/engine/grid-pin/offsets.ts) `FrozenOffsetStore`, [`use-grid-pinning-view.ts`](../../../modules/grid/use-grid-pinning-view.ts) `useGridPinningView`, 2026-09-25, this container).
    A width change of a frozen column moves the sticky offsets of the frozen columns behind it.
    The `pinning` view then got a new reference, so each row rendered again.
    The view now keys on the edge and the boundary role of each column only.
    A layout effect writes the moved offsets to the cells that carry `data-grid-pin`, and a cell that renders later reads the committed offset from the store.
    The resize bench adds a frozen contender, which freezes `origin` and the column after it.
    Median of three interleaved pairs against `main`:

    | Scenario | `main` | branch | each pair |
    | --- | ---: | ---: | --- |
    | resize · 1,000 · frozen · plain | 236.2 | 167.3 | −24%, −32%, −24% |
    | resize · 3,000 · frozen · plain | 928.8 | 415.1 | −29%, −56%, −55% |
    | resize · 1,000 · frozen · compiled | 196.4 | 170.9 | −3%, −13%, −17% |
    | resize · 3,000 · frozen · compiled | 520.8 | 519.9 | −2%, −7%, +4% |

    The compiled row holds its cells in a memo block, so the compiled `main` rendered few cells already, and the 3,000-row case stays level. The resizes with no frozen column stayed within noise in both builds.

    A trace of the plain 1,000-row resize gives the rest of the cost. Sticky cells add about 40ms of paint, pre-paint, and composite work, whether an offset moves or not. Each sticky cell is a paint layer of its own. The offset move then restyles the cells of the moved column. The served Tailwind CSS keeps its native nesting, because the Vite plugin flattens the CSS only in a build. The nested `**:` rules make each restyle about two times slower in this suite than in a build. The restyle numbers above therefore overstate the shipped cost.

13. **Build the row index map only for a cursor** ([`grid-data.tsx`](../../../modules/grid/grid-data.tsx), 2026-09-25, this container).
    The grid built a map from each row to its index on each change of the rows, and only the cursor reads it.
    A grid with no cursor now skips it.
    Medians of three interleaved pairs: mount 100,000 rows 57.3 → 44.5 ms (−22%), update 100,000 rows 39.4 → 25.9 ms (−34%), and the 10,000-row mount and update 10% to 12% faster.
    The contenders held level or got slower in the same pairs.
    A run without this change put the 100,000-row mount back at 58 ms and the update at 36 ms, so this change carries the mount, and most of the update.
    The same change set removed three render fan-outs, which no bench here times.
    The start and the end of a drag no longer render each truncating cell.
    A row that opens for edit renders only its own cells.
    The engine no longer holds a copy of the selection.

14. **Off-engine client pagination** ([`use-grid-client-view.ts`](../../../modules/grid/use-grid-client-view.ts) `useGridClientView`, [`pagination-view.ts`](../../../modules/grid/engine/grid-table/pagination-view.ts) `buildPaginationView`, [`grid-pagination-utilities.ts`](../../../modules/grid/engine/grid-pagination-utilities.ts) `resolvePageCount`, 2026-09-25, this container).
    Pagination forced the engine row model, so a paginated grid built a `Row` for each datum on mount and sorted through the engine.
    The grid now slices the page from its own view, after the filters and the sort.
    The footer counts the pages itself, by the rules of the engine.
    A manual pagination no longer builds the engine model either.
    Only grouping, or a filter that only the engine can apply, still builds it.
    A property test drives `useGridTable` against a stock engine table with random rows, filters, sorts, and pages, and holds the rows, the keys, and the page totals equal.
    The new pagination scenario gives the median of three interleaved pairs against `main`:

    | Scenario | `main` | branch | each pair |
    | --- | ---: | ---: | --- |
    | paginate · 100,000 · mount · plain | 159.5 | 28.1 | −83%, −83%, −81% |
    | paginate · 100,000 · mount · compiled | 172.6 | 26.7 | −84%, −85%, −85% |
    | paginate · 100,000 · sort flip · plain | 140.5 | 21.2 | −84%, −86%, −84% |
    | paginate · 100,000 · sort flip · compiled | 126.5 | 21.0 | −81%, −83%, −84% |
    | paginate · 10,000 · mount · plain | 42.0 | 28.1 | −32%, −35%, −32% |
    | paginate · 10,000 · sort flip · plain | 29.1 | 22.2 | −20%, −26%, −22% |

    The page flips stayed within noise, since both paths slice a cached order. At 100k the module now leads both contenders on the paginated mount (AG 160.3ms, MUI 84.2ms) and the paginated sort flip (AG 68.1ms, MUI 89.7ms). The quick filter and the column filter stayed within noise over seven pairs, with a median change of 4% or less.

15. **Off-engine grand total** ([`client-view.ts`](../../../modules/grid/engine/grid-table/client-view.ts) `buildGrandTotals` (which #4448 replaced with `resolveGrandTotal` in [`grid-total-row.tsx`](../../../modules/grid/grid-total-row.tsx)), [`grid-aggregate.ts`](../../../modules/grid/engine/grid-aggregate.ts) `cachedAggregate`, 2026-09-25, this container).
    A grand total read the filtered model of the engine, so a grid with a total built a `Row` for each datum on mount, even with no filter.
    Each render of the total row also parsed every cell of each summed column again.
    The total now reads the rows that the client view already keeps, and each aggregate is computed one time for each row array and column.
    A property test holds the rows of the total equal to the filtered rows of the engine.
    The new grand-total scenario gives the median of three interleaved pairs against `main`:

    | Scenario | `main` | branch | each pair |
    | --- | ---: | ---: | --- |
    | total · 100,000 · mount · plain | 204.0 | 49.2 | −77%, −78%, −75% |
    | total · 100,000 · mount · compiled | 198.0 | 46.6 | −77%, −76%, −77% |
    | total · 100,000 · filter + clear · plain | 250.2 | 106.7 | −52%, −57%, −63% |
    | total · 100,000 · filter + clear · compiled | 227.9 | 99.3 | −57%, −54%, −60% |
    | total · 100,000 · sort flip · plain | 44.6 | 35.6 | −17%, −21%, −24% |
    | total · 100,000 · sort flip · compiled | 38.7 | 34.7 | −10%, −27%, −10% |
    | total · 10,000 · mount · plain | 39.6 | 27.1 | −43%, −28%, −26% |

    The sort flips and the quick filters with no total stayed within noise in both builds. A grouped grid still reads the total from the engine, which builds its model for the groups.

16. **Off-engine facets** ([`use-grid-facet-source.ts`](../../../modules/grid/use-grid-facet-source.ts) `useFacetSource`, [`filter.ts`](../../../modules/grid/engine/grid-filter/filter.ts) `uniqueValues`, 2026-09-25, this container).
    The facets of a filter sheet read the faceted row model of the engine, so the first open built a `Row` for each datum, also on a grid with no transform.
    The grid now collects the distinct cell values itself, from the rows that pass the quick search and every other column filter.
    The facet function keeps one identity, so a search keystroke renders no filter button again.
    A property test holds the facets of each column equal to those of the engine.
    The new facet scenario gives the median of three interleaved pairs against `main`:

    | Scenario | `main` | branch | each pair |
    | --- | ---: | ---: | --- |
    | facets · 100,000 · mount + open · plain | 253.0 | 57.5 | −77%, −81%, −77% |
    | facets · 100,000 · mount + open · compiled | 271.5 | 55.8 | −80%, −75%, −78% |
    | facets · 10,000 · mount + open · plain | 47.7 | 35.8 | −17%, −42%, −24% |
    | facets · 10,000 · mount + open · compiled | 47.3 | 32.3 | −37%, −32%, −26% |

    The quick filter stayed within noise in both builds. The plain 100k column filter read +2%, +4%, and +9%, and the compiled one was mixed. The first build of this change gave the filter view a new identity on each search keystroke, and the compiled 100k quick filter read +2% to +5%. The stable facet function closed that.

17. **Cached haystack and a filtered sort order** ([`search.ts`](../../../modules/grid/engine/grid-search/search.ts) `compileSearch`, [`use-grid-client-view.ts`](../../../modules/grid/use-grid-client-view.ts) `useGridClientView`, 2026-09-25, this container).
    The quick search read, stringified, and lowercased each searched cell of each row on each keystroke.
    Each row now keeps its searched text as one lowercase haystack for each row array and column set, so a keystroke makes one substring check for each row.
    A search next to a sort also sorted the kept rows again on each keystroke.
    With the smart comparison, the grid now filters the cached full order instead.
    Property tests hold the rows equal to those of the engine.
    Median of three interleaved pairs against `main`:

    | Scenario | `main` | branch | each pair |
    | --- | ---: | ---: | --- |
    | filter · 100,000 · plain | 105.6 | 70.0 | −32%, −34%, −34% |
    | filter · 100,000 · compiled | 95.2 | 63.1 | −33%, −36%, −33% |
    | filter · 100,000 · sorted · plain | 107.6 | 63.1 | −42%, −40%, −43% |
    | filter · 100,000 · sorted · compiled | 99.1 | 60.1 | −39%, −42%, −38% |
    | filter · 10,000 · plain | 45.9 | 42.6 | −8%, −5%, −6% |
    | filter · 10,000 · sorted · plain | 42.1 | 37.4 | −11%, −5%, −14% |

    At 100k the module now runs the search in about a third of the time of AG (219.1ms) and under half of that of MUI (171.5ms), sorted or not. The sort flips and the column filters stayed within noise.

18. **Off-engine client grouping** ([`client.ts`](../../../modules/grid/engine/grid-group/client.ts) `groupMembers` and `orderGroups`, [`use-grid-group-tree.ts`](../../../modules/grid/use-grid-group-tree.ts) `useGroupTree`, 2026-09-25, this container).
    A grouped grid built the row model of the engine: a `Row` for each datum, then the grouped and the sorted models over them.
    The grid now groups the rows of its client view itself, with the rules of the engine.
    Manual grouping and the export read the client view too.
    A property test holds the groups, the rows, the grand total, and the export equal to those of a grouped stock engine table.
    The new grouping scenario gives the median of interleaved pairs against `main`.
    At 100k, one iteration of `main` took up to 800ms, so a 2-second window sometimes gave no sample:

    | Scenario | `main` | branch | each pair |
    | --- | ---: | ---: | --- |
    | group · 100,000 · mount · plain | 707.7 | 233.2 | −60% (one pair) |
    | group · 100,000 · mount · compiled | 587.7 | 190.1 | −77%, −65% |
    | group · 100,000 · filter + clear · plain | 776.3 | 270.1 | −58%, −68% |
    | group · 100,000 · sort flip · plain | 488.9 | 222.6 | −49%, −56%, −57% |
    | group · 100,000 · sort flip · compiled | 395.4 | 186.8 | −58%, −63%, −46% |
    | group · 10,000 · mount · plain | 83.4 | 44.4 | −36%, −49%, −47% |

    The sort flips with no grouping stayed within noise. The ungrouped quick filter was noisy: over seven plain pairs at 100k, the change was +38%, +3%, +22%, +33%, −5%, −4%, and +41%. The compiled pairs were mixed. The ungrouped path gained only three fields on the view object.

19. **No row model in the engine** (`features.ts`, which the grid column model removed in 2026-12, [`use-grid-client-view.ts`](../../../modules/grid/use-grid-client-view.ts) `useGridClientView`, 2026-09-25, this container).
    After entries 11 to 18, the grid computed each client row itself, and the row models of the engine were only a fallback.
    The engine now builds no row model.
    The row-model factories, the lean filtered model, and the engine paths of the grid are gone, so the grid module lost 701 lines and gained 160.
    A filter on a column that is not filterable now puts no constraint on the rows.
    The parity tests now compare the grid with a stock engine table that a test helper builds.
    This entry removes code and makes no path faster.
    Six interleaved pairs of the group and sort scenarios, and three pairs of the mount, filter, column-filter, pagination, total, and facet scenarios, stayed within noise in both builds.
    One scenario is not clear.
    The compiled grouped sort flip at 100k gave +24%, −1%, +18%, −2%, +21%, and −9% (median 97.7 → 109.2ms), and the plain build gave +1%.

20. **Fewer and cheaper fit passes** ([`grid-data-resolvers.ts`](../../../modules/grid/grid-data-resolvers.ts) `widthGateClass` (which #3063 removed), [`use-grid-column-sizing.ts`](../../../modules/grid/use-grid-column-sizing.ts), [`state.ts`](../../../modules/grid/engine/grid-table/state.ts) `hashKeys`, [`measure.ts`](../../../modules/grid/engine/grid-sizing/measure.ts), 2026-09-29, this container).
    Four changes land together.
    The width gate hides the table with `opacity-0` and not `invisible`.
    Visibility is inherited, so the reveal restyled each element of the table a second time.
    The fit measures again after web fonts load only when the fonts were still loading at the first fit.
    The rows fingerprint hashes the set of keys, so a sort that shows the same rows measures nothing.
    A `hidden` child of a cell leaf, such as the locator span of the cell cursor, no longer sends the leaf to the `max-content` read.
    The new fit scenario gives the median of two interleaved rounds.
    Each "without" column is the branch with one change taken back out:

    | Scenario | `main` | branch | without gate | without fonts | without fingerprint | without hidden child |
    | --- | ---: | ---: | ---: | ---: | ---: | ---: |
    | fit mount · 1,000 | 986 | 668 | 896 | 824 | 712 | 630 |
    | fit mount · 1,000 · navigable | 1,616 | 820 | 1,056 | 953 | 866 | 948 |
    | fit sort · 1,000 | 2,970 | 404 | 405 | 431 | 2,921 | 401 |
    | fit sort · 1,000 · navigable | 930 | 606 | 597 | 591 | 3,320 | 627 |

    Each sample holds one frame of about 17 ms. The fingerprint carries the sort. The gate and the fonts carry the mount, and the hidden child carries the rest of the navigable mount. Without the fingerprint change, the navigable sort measured slower than on `main`. This entry does not explain that gap.

21. **One fill handle overlay** ([`grid-fill-handle.tsx`](../../../modules/grid/grid-fill-handle.tsx), [`use-grid-fill-handle.ts`](../../../modules/grid/use-grid-fill-handle.ts), 2026-09-30, this container).
    The active cell held the fill handle.
    The cell turned `relative` and took a span, so each move of the cursor changed the layout of the whole table.
    One overlay after the table now shows the handle, and the grid places it on the box of the active cell.
    The cell keeps its layout.
    The medians of two rounds of each build, in ms, with one frame of about 17 ms in each sample:

    | Scenario | `main` | branch |
    | --- | ---: | ---: |
    | cursor move · 1,000 · fill handle | 31.0 | 20.0 |
    | cursor move · 1,000 · navigable | 19.3 | 19.5 |

    With the frame taken out, the handle added about 12 ms to each move, and it now adds less than 1 ms.

22. **A rename renders no column row** ([`grid-group-manager.tsx`](../../../modules/grid/grid-group-manager.tsx), [`use-grid-group-manager.ts`](../../../modules/grid/use-grid-group-manager.ts), 2026-09-30, this container).
    Each keystroke in the name of a group rendered each zone, each of the 360 column rows, and the 368 closed menus of the editor.
    The four actions of the editor are now stable events, and each column row is memoized.
    The "Move to" items read the groups from a context, and a closed menu mounts no items.
    The id lists of the two sortables keep their identity while their ids do not change.
    One keystroke now renders the 9 zones and the 8 color menus of the group headers.
    The means of two rounds of each build, in ms, under a load average of about 25 on 4 cores:

    | Scenario | `main` | branch |
    | --- | ---: | ---: |
    | rename keystroke · commit | 223 to 373 | 10 to 13 |
    | rename keystroke · layout | 255 to 371 | 10 to 11 |
    | rename keystroke · commit · compiled | 212 to 217 | 9 to 18 |
    | rename keystroke · layout · compiled | 117 to 120 | 9 to 20 |

    The expand bench measures a second question. When the entering rows of an expand lose their motion, the grouped body builds its item list and its window once more. That build took 0.5 to 1 ms of an expand of about 90 ms, in both builds. A body that held the item list through the drop changed no measured time, so the body stays as it is.

## Range figures (2026-11-22, this container)

`footer.rangeFigures` reads each cell of the range through the accessor of its column, and sums it.
An extend to the last cell thus reads each of the 8,000 cells.
The figures read deferred corners of the range, so the extend commits first and the figures follow in a render that React can interrupt.
The `range figures` sample waits for that render.
Mean and median ms of one extend or shrink, 11 samples each:

| Scenario | mean | p50 | rme |
| --- | ---: | ---: | ---: |
| 1,000 rows · read-only | 186.8 | 175.8 | 12.8% |
| 1,000 rows · range figures | 187.2 | 184.4 | 4.6% |

The two means are within the noise of the read-only row.
The median moved by about 9 ms, which is less than one frame.
The figures thus add no cost that this bench can resolve against the fanout of the cursor store.

## Flat utility CSS (2026-09-25, this container)

The suite now serves the utility CSS flat, as a build ships it (`servedTailwind` in `vitest.browser.config.ts`).
A restyle of 1,000 plain grid cells took 46ms with the nested CSS and 17.5ms with the flat CSS.
On the resize bench, the median of three interleaved pairs moved the 3,000-row frozen resize from 606.2 to 541.3ms (−14%, −5%, −11%), and the 3,000-row resize with truncation from 234.2 to 195.2ms (mixed pairs).
The 1,000-row resizes stayed within noise.

## Window threshold (2026-12-10, this container)

A scratch bench mounted Grid, List, and JsonTree at 25 to 5,000 rows in three ways: every row, every row with `content-visibility: auto`, and the window.
Each sample timed the mount, the paint of the first row, a scroll to the end, and the paint of the last row.
The values are means in ms, with an rme of 2% to 15%.
The scroll to the end favors the window a little.

| Rows | Grid full / cv / window | List full / cv / window | JsonTree full / cv / window |
|---|---|---|---|
| 25 | 19 / 20 / 23 | 7 / 7 / 8 | 6 / 7 / 24 |
| 50 | 33 / 29 / 30 | 13 / 16 / 9 | 7 / 9 / 26 |
| 100 | 58 / 57 / 35 | 33 / 22 / 13 | 11 / 13 / 26 |
| 200 | 136 / 175 / 41 | 71 / 67 / 14 | 26 / 20 / 26 |
| 500 | 250 / 230 / 28 | 108 / 100 / 12 | 49 / 36 / 26 |
| 1,000 | 384 / 383 / 35 | 255 / 234 / 11 | 80 / 57 / 25 |
| 2,000 | 913 / 1011 / 29 | 545 / 515 / 11 | 160 / 121 / 27 |
| 5,000 | 2201 / 2245 / 29 | 1566 / 1386 / 11 | 415 / 308 / 29 |

The window costs the same at each count.
Grid and List gain from the window from 50 to 100 rows, and JsonTree from 200 to 500 nodes, because its window has a fixed cost of about 20 ms.
`content-visibility` on a table row is in the noise of a full render, because CSS containment does not apply to a table row.
On each cell it cost 2.9 s at 200 rows and 14.7 s at 500.
For List and JsonTree it gained 10% to 30%, always less than the window.
Thus `WINDOW_ABOVE` in `primitives/virtual/virtual-policy.ts` is 100, and the library has no `content-visibility` tier.
Between 100 and 200 nodes a JsonTree window costs at most 15 ms more than a full render, and one value for each list is simpler than a value for each component.
Grid reads the value first, and the other lists move onto it in later changes.
