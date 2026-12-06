# Charts

## Methodology

Each scenario draws a deterministic dataset ([`fixtures.ts`](../fixtures.ts), LCG-seeded) at a fixed 800px width with the animations off ([`charts.tsx`](../charts.tsx) gives the heights).
The ui module renders through React (`createRoot` + `flushSync`), which is the synchronous commit that a consumer pays, and it draws synchronously.

- [`chart-mount.bench.tsx`](../chart-mount.bench.tsx): full mount-to-painted-DOM plus teardown per iteration: line at 100 / 1k / 10k × 1 series and 1k × 5, bar at 50 / 500 × 2, a horizontal bar at 50 × 2, scatter at 1k / 10k, a pie with callouts at 8 slices, and a heatmap at 24 × 8 cells.
  The horizontal bar, the pie, and the heatmap measure their label text before the first paint.
  Plus the line scenarios again over ISO-date categories (`makeDatedTrend`, 1k / 10k), the time-series dashboard shape.
  The band axis of the ui module probes whether all categories parse as dates before it formats them through `Intl`, and a plain-label axis exits that pass on its first value.
  Held beside the plain scenario of the same size, the pair prices the date path end to end; `chart-layout` splits it into the probe and the per-row labeling that follows.

- [`chart-update.bench.tsx`](../chart-update.bench.tsx): redraw on a live chart, alternating two same-shape datasets so no iteration bails on an equality guard.
  The ui module re-renders through its root.
  The callout pie alternates between two sets of percents, and the heatmap and the horizontal bar between two sets of values under the same labels, so each prices a redraw whose label texts it already measured.

- [`chart-hover.bench.tsx`](../chart-hover.bench.tsx): a 20-step pointer sweep across the plot plus one settled frame: hit-testing, crosshair/tooltip work, and frame-deferred drawing.
  Each step dispatches the `pointermove` + `mousemove` pair that a real mouse sends.

The ui module keeps its built-in accessible output in each scenario: the visually-hidden data table, with one row per datum.
The table renders in a deferred pass of low priority.
A mount or an update sample commits under `flushSync` and yields no task, so the table falls outside it.
The rows also pay React reconciliation.

## Standings (2026-07-10, this container)

Absolute numbers move with hardware; the ratios are the signal.
Mean ms per iteration, ui / AG / Highcharts: **bold** marks a scenario where ui beats both.

| Scenario | ui | AG Charts | Highcharts |
| --- | ---: | ---: | ---: |
| mount · line · 100 × 1 | **5.1** | 34.9 | 31.9 |
| mount · line · 1,000 × 1 | **9.9** | 34.3 | 36.5 |
| mount · line · 10,000 × 1 | **62.5** | 70.5 | 82.2 |
| mount · line · 1,000 × 5 | **36.1** | 66.4 | 62.6 |
| mount · bar · 50 × 2 | **10.1** | 34.4 | 33.1 |
| mount · bar · 500 × 2 | **21.3** | 58.6 | 87.6 |
| mount · scatter · 1,000 | **10.0** | 52.2 | 70.3 |
| mount · scatter · 10,000 | **77.0** | 92.8 | 466.2 |
| update · line · 1,000 × 1 | **5.1** | 13.8 | 11.3 |
| update · line · 10,000 × 1 | **20.7** | 50.7 | 51.9 |
| update · line · 1,000 × 5 | **14.6** | 34.5 | 29.1 |
| update · bar · 500 × 2 | **8.2** | 21.2 | 33.1 |
| update · scatter · 10,000 | **51.0** | 52.9 | 563.4 |
| hover · line · 1,000 · sweep | 18.4 | 17.2 | 33.6 |
| hover · scatter · 10,000 · sweep | 19.6 | 17.2 | 79.2 |

The module beats **Highcharts on all fifteen** scenarios and **AG Charts on thirteen**: every mount and every update, the 10,000-point canvas cases included.
The two it still trails are the hover sweeps, both within one or two milliseconds of AG (and the line sweep has read as a dead heat on other runs; the 10,000-point scatter update sits on the same boundary in the other direction, so read those edges as ties).
The hover residual is not the marks (memoized single path per series) or the hit test (a squared-distance scan costing well under a millisecond) but a React commit per pointer move driving the crosshair and tooltip, against AG's vanilla canvas redraw; closing it means moving the shared hover layer to imperative DOM writes: a trade of the declarative hover model for the last millisecond, open by choice.

## Optimization log

Each entry names the change and the scenarios it moved; the levers are ordered as they landed.

1. **Production React in the bench** (methodology).
   Measuring the shipped build instead of the dev one cut every ui number ~2.6×: the largest single move, and the honest baseline the rest build on.

2. **Deferred data table** ([`frame.tsx`](../../../modules/chart/engine/chart-frame/frame.tsx), `useDeferredValue`).
   The visually-hidden table holds one row per datum; taking its build off the urgent render dropped the line mounts most (1k line mount 235 → ~12 under dev React at the time), since a line's marks are one path and the table was the whole linear term.
   Parity is unchanged: the table converges one low-priority commit behind.

3. **Single-path plain scatter** ([`scatter-chart-marks.tsx`](../../../modules/chart/scatter-chart/scatter-chart-marks.tsx)).
   A plain series draws as one `<path>` of every disc rather than a circle apiece, and isolation dims the group then re-draws the one lit disc over it, so a pointer crossing rebuilds nothing.
   Scatter 1k mount 66 → 16 (beats both); 10k mount 711 → 137, update 616 → 63, hover 30 → 25 (all now past Highcharts, closing on AG's canvas).
   Bubbles keep a circle each: their translucent fills must composite disc over disc.

4. **Single-path bars** ([`bar.tsx`](../../../modules/chart/engine/chart-marks/bar.tsx)).
   Each series' bars concatenate into one `<path>` (bars are opaque and never overlap, so it reads identically) with the same group-dim-plus-overlay isolation the scatter path uses.
   Bar 500 mount 138 → 24 and update 67 → 8, both now past AG and Highcharts; the combo and dual-axis bars ride the same renderer.

5. **Constant-radius disc path** ([`scatter.ts`](../../../modules/chart/engine/chart-geometry/scatter.ts)).
   A plain scatter series shares one radius across every disc, so the two arc commands are identical for all of them; the builder caches that suffix and formats only the one moving coordinate per disc.
   Scatter 10k update 67 → 60, past AG.

6. **Sub-pixel path coordinates** ([`chart-coords.ts`](../../../modules/chart/engine/chart-coords.ts)).
   Path `d` strings round to three decimals (two when this lever was measured; three make a 10k line path 13% longer), a fraction of the full-float size; a structural cleanup that shrinks the DOM payload the large-N paths ship.

7. **Lazy readout** ([`types.ts`](../../../modules/chart/engine/types.ts) `ChartReadoutSource`, every chart body).
   Building the readout formats every category × series cell through `Intl`: at 10,000 rows that outweighed drawing the marks, and it ran on the mount-critical render even after the table's render was deferred.
   Charts now hand the frame a cached thunk (`once`): the mount render only decides a readout exists, the hover tooltip materializes it on the first pointed frame, the deferred table a low-priority beat after mount, CSV export on selection.
   Line 10k mount 92 → ~66, scatter 10k mount 127 → ~81: both past AG's canvas.
   Parity unchanged; the cache is shared by every consumer.

8. **Squared-distance hit test** ([`scatter.ts`](../../../modules/chart/engine/chart-geometry/scatter.ts) `scatterMarkAt`).
   The per-move scan stays in squared distances end to end (the held-disc hysteresis already compared squares) and rejects on each axis before multiplying, so the far discs cost two compares and no arithmetic; `Math.hypot`, which the scan called ten thousand times per move, is gone.
   Scatter 10k hover 23.5 → ~18, from ~3.5ms of scan to well under one.

9. **Early-exit date detection** ([`chart-time.ts`](../../../modules/chart/engine/chart-time.ts) `dateCategoryFormat`).
   The band axis's are-these-all-dates probe parsed every category (`Date.parse` per row) before answering; a non-date axis now fails on its first value, one parse instead of ten thousand.
   Worth ~11ms of the line 10k mount.

Open: the scatter hover sweep still trails AG by a whisker (~18 vs ~17); the residual is a React commit per pointer move against AG's vanilla redraw, closable only by moving the shared crosshair/tooltip tracking to imperative DOM writes.
The ten-thousand-row date axis trails both rivals; see below.
Every other scenario stands beaten or tied.

### Date-axis mounts (2026-08-02, this container)

Added with the pure-core suite, so these carry no earlier baseline.
Mean ms per iteration, each rung the median of three runs, beside the plain-label scenario of the same size.

| Scenario | ui | AG Charts | Highcharts |
| --- | ---: | ---: | ---: |
| mount · line · 1,000 × 1 | **8.6** | 30.2 | 22.0 |
| mount · line · dated · 1,000 × 1 | **10.2** | 27.5 | 22.7 |
| mount · line · 10,000 × 1 | **39.7** | 53.8 | 60.5 |
| mount · line · dated · 10,000 × 1 | 60.3 | 55.4 | **55.0** |

A date axis costs the module ~1.6ms at a thousand rows and ~20ms at ten thousand, where it gives up a 1.35× lead and lands ~1.1× behind both rivals.
Neither rival pays a comparable surcharge.
The pure cores account for the whole 20ms: the are-these-dates probe parses every category (3.8ms at ten thousand, against ~0.0004ms for a non-date axis, which exits on its first value), and `resolveCategories` then labels every row through the resolved formatter, a second parse plus an `Intl` format apiece, 15.6ms at ten thousand.

Open: the axis draws about a dozen labels whatever the row count, so most of that labeling is discarded.
Formatting on demand does not reach it alone, because `verticalLayout` sizes the band gutter from the longest label and so measures every one; the whole array has to exist before the layout can run.
Closing it means giving the gutter estimate a width it can reach without the labels: the two rungs above put ~20ms behind that change.

## Frame awaits (2026-09, this container)

The headless container does not take the flag that turns off the frame-rate limit of Chromium.
A bare `await frame()` cost 17.4 ms, and two cost 35.1 ms, exactly twice, while twenty pointer dispatches cost 0.044 ms.
Each row whose timed region awaits a frame therefore reads the frame rather than the work.
The ui line sweep at 16.6 ms sits on one frame period.
