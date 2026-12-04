# Browser benchmarks

> **The chart, grid, and map modules of `ui`, and its menu, popover, icon, tooltip, and PDF-viewer components, its query builder, and its Wysiwyg, measured in real Chromium.**
> `pnpm bench:browser` runs the suite.
> The suite runs no other library, so a change reads against the earlier builds of each module.
> The jsdom benches one directory up localize a regression, and this suite sizes it.

## Why a browser suite

The grids virtualize against real scroll geometry, and the charts and maps settle against real layout, style, and event plumbing. jsdom timings of that work would not survive scrutiny.
The suite therefore runs through Vitest browser mode, on the Playwright Chromium that the test suite already uses.
Chromium launches with its frame-rate limit off, because several benches settle frames inside the timed region.
A vsync'd browser would quantize those samples to ~16ms.

**That flag does not take effect in the headless container this suite runs in, and the scenarios that settle frames are quantized anyway.**
Measured directly: a bare `await frame()` costs 17.4 ms and two cost 35.1 ms, exactly twice, while twenty pointer dispatches cost 0.044 ms.
Each row whose timed region awaits a frame therefore reads the frame rather than the work.
Most of the hover sweeps are such rows, and the ui line sweep at 16.6 ms sits on one frame period.
Read those rows as unresolved until the harness stops settling inside the sample.
The mount and update rows are unaffected: the chart and map rows commit under `flushSync` and await no frame, and the grid rows settle on a paint probe.

React runs in **production** mode ([`vitest.bench.browser.config.ts`](../../../vitest.bench.browser.config.ts) forces `NODE_ENV=production`).
The modules ship the production build, so a dev-React number would score the diagnostics of the modules rather than their shipped speed.
The gap is real, because dev React runs several times the work per render.

The utility CSS is **flat**, as a build ships it (`servedTailwind` in [`vitest.browser.config.ts`](../../../vitest.browser.config.ts)).
`@tailwindcss/vite` lowers the native nesting of the CSS in `build` only, and Vitest serves the CSS.
A nested `**:data-[slot=…]` rule restyles each element that carries `data-slot` much more slowly than its flat form, and each grid cell carries one.
A restyle of 1,000 plain grid cells took 46ms with the nested CSS and 17.5ms with the flat CSS.
Suite numbers from before 2026-09-25 carry the nested cost.
On the resize bench, the median of three interleaved pairs moved the 3,000-row frozen resize from 606.2 to 541.3ms (−14%, −5%, −11%), and the 3,000-row resize with truncation from 234.2 to 195.2ms (mixed pairs).
The 1,000-row resizes stayed within noise.

## Reading and driving improvements

Each `compareBenches` group ([`compare.ts`](../compare.ts)) is one scenario, and Vitest prints its rows in one table, with the fastest and the slowest row marked.
Where a scenario holds more than one row, such as the `truncate` variants of the resize benches, read their ratios in that table.
To hold a before/after line through an optimization, write the results to a file before the change, then run again after it:

```sh
pnpm bench:browser --reporter=default --reporter=json --outputFile.json=bench-baseline.json
# …optimize…
pnpm bench:browser
```

A change for speed lands only when an A/B of the whole page moves past the noise.
Run the two builds in turns on one machine.
Vitest has no `--compare` flag since version 5, so compare the two runs row by row.
The JSON report gives the rows of each scenario in the `benchmarks` field of its test.

`pnpm bench:browser:smoke` and `pnpm bench:smoke` run each bench of the browser suite and of the jsdom suite for one sample, with no warmup (`SMOKE` in [`compare.ts`](../compare.ts)).
The `bench` jobs of CI run them on each pull request, so a change that breaks a bench, such as a lazy chunk that a bench setup does not load, fails before it merges.
The browser setup runs a full garbage collection after each file ([`setup.ts`](setup.ts)).
Without it, the renderer keeps the shared memory of each module load, and Chromium loses its connection to Vitest partway through the suite on the GitHub runner.
A smoke run does not find a bench that times the wrong state and still passes.
Read the scenario of a changed bench to find that.
Its figures are not measurements.

When a scenario regresses, the jsdom benches (`pnpm bench`) are the ladder down to the responsible layer.
Their pure cores sit directly under these scenarios, drawing the same fixtures with no React and no DOM: `chart-scale` and per-chart `*-geometry` for the numbers going in and the paths coming out, `chart-layout` for the axis/tick/date/hit-test pass between them, `map-compute` for the projection fit, the region paths, and the region joins (with `map-render`'s cold/warm split for the geometry cache), `grid-compute` and `grid-sorting` for the pin overlay, export, and sort, `grid-group` for grouping and aggregation, `query-evaluate` for the filter walk, and `recipe` for the style resolution every one of them pays per element.

## Findings

Each area keeps its findings in one file of [`findings/`](findings): the methodology of its benches, its standings, and its optimization log.

- [Charts](findings/charts.md)
- [Grids](findings/grids.md)
- [Maps](findings/maps.md)
- [Menus](findings/menus.md)
- [Popovers and tooltips](findings/popovers.md)
- [Icons](findings/icons.md)
- [Query builder](findings/query-builder.md)
- [Chat](findings/chat.md), which records a jsdom bench
- [Wysiwyg](findings/wysiwyg.md)
- [PDF viewer](findings/pdf-viewer.md)

A benchmark records its findings in a dated section of the file of its area, and the bench file names that file and that section ([`CONVENTIONS.md`](../../../../../CONVENTIONS.md) §12.6).
A new area gets a new file and a line in this list.

**The standings and the optimization logs are dated records, and they stay as measured.**
Their AG Charts, Highcharts, AG Grid, MUI X, Highcharts Maps, and ECharts figures came from head-to-head runs that the suite no longer holds.
A new run gives the ui figures only.
