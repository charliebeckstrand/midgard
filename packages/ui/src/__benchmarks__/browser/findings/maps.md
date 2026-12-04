# Maps

## Methodology

Each scenario draws the prepared `us-atlas` geometry ([`map-fixtures.ts`](../map-fixtures.ts)) into a fixed 800×450 box with the animations off, joined to LCG-seeded rows by FIPS id ([`maps.tsx`](../maps.tsx)).
The ui module renders `MapPlat` through React, under its `albers-usa` projection.

The geometry is the conterminous US: `states-10m` (49 regions) and `counties-10m` (3,108 regions).
The fixtures filter out the territories and the non-conterminous states.
The territories fall outside the `albers-usa` composite, and the same scope keeps the logged figures below comparable.

- [`map-mount.bench.tsx`](../map-mount.bench.tsx): full mount-to-painted-DOM plus teardown per iteration, at steady state: the static-geometry cache of the ui module warms during the uncounted warmup iterations, so the timed region is the remount a dashboard actually pays.
  The cold decode-and-fit path keeps its own jsdom bench (`map-render`).

- [`map-update.bench.tsx`](../map-update.bench.tsx): recolor on a live map, alternating two same-shape datasets: re-zoning every region in the categorical scenarios, re-valuing every region in the choropleth.
  The ui module re-renders through its root.
  Geometry never changes: an update moves data, not the atlas.

- [`map-hover.bench.tsx`](../map-hover.bench.tsx): a 20-step pointer sweep across the plot plus one settled frame.
  Each step dispatches the `pointermove` + `mousemove` pair that a real mouse sends.
  The regions of the ui module are their own hit targets: the native SVG hit test of the browser retargets a real pointer, at no script cost.
  The target of each step therefore resolves to the region under its point once, outside the timed region.

- [`map-emphasis.bench.tsx`](../map-emphasis.bench.tsx): a legend-emphasis flip on the live county atlas: emphasize the first category (every region outside it recedes), settle two frames, release, settle again.
  The ui module takes real pointer events on the switchboard chip of its legend.

- [`map-overlay.bench.tsx`](../map-overlay.bench.tsx): the overlay marks, which every scenario above draws none of.
  Three groups run.
  Two hundred dots mount as one `MapPoints` against one `MapPoint` each: the plural form registers one legend entry, where the singular registers two hundred in one commit and draws two hundred legend rows.
  The same dots then mount over a coverage territory (`COVERAGE_AREA`: every conterminous state's rings, 140 of them, ~9,900 vertices), and a third group notches that scene's zoom in and back out from the plot's own keyboard.
  The zone scenarios exist because a dot on a zone sizes its pointer target against the room that zone can spare, so every dot reads every visible zone once per rebuild: a coupling no bench on bare geography can see, and one that shipped a regression before these existed.
  Reintroducing it scores the mount at 23.7ms against 12.9 and the zoom cycle at 60.2 against 48.0, both far outside their ~5% run-to-run spread.

- [`map-selection.bench.tsx`](../map-selection.bench.tsx): a selection change on a live map, alternating two selections over fixed rows.
  The states scenario picks one region and clears it.
  The counties scenario adds a region to a held set of 300 and removes it again, which is the shape of a dashboard cross-filter or a chat citation.
  The rows and the geometry never change, so the region layer holds its render, and the timed work is the one ring path and the resolve of the ids.
  The table rows whose name changes render in the deferred pass, outside the sample.

The ui module keeps its built-in accessible output in each scenario: the visually-hidden region table, deferred one low-priority commit behind the geography and outside the mount and update samples.
Its default legend, the switchboard, stays on.
The choropleth samples one five-stop ramp.
One county (Falls Church, VA) projects below sub-pixel size and draws no path, so the county map renders 3,107 paths for 3,108 regions.

## Standings (2026-07-10, this container)

Mean ms per iteration, ui / Highcharts Maps / ECharts: **bold** marks a scenario where ui beats both.

| Scenario | ui | Highcharts | ECharts |
| --- | ---: | ---: | ---: |
| mount · states · 49 × 4 zones | **6.8** | 29.0 | 20.4 |
| mount · counties · 3,108 × 4 zones | **102.4** | 339.2 | 287.3 |
| mount · counties choropleth · 3,108 | **101.5** | 331.4 | 305.8 |
| update · states · re-zone | **0.6** | 11.8 | 19.6 |
| update · counties · re-zone | **9.1** | 224.3 | 286.5 |
| update · counties choropleth · re-value | **11.2** | 208.8 | 282.4 |
| hover · states · sweep | **12.5** | 17.9 | 12.6 |
| hover · counties · sweep | **9.3** | 18.7 | 25.8 |
| emphasis · counties · isolate zone + release | **62.0** | 291.4 | 131.6 |

(Every contender's absolutes ran ~1.6× an earlier same-day session here, from container drift; the ratios are the comparison.)
The module beats **Highcharts Maps on all nine** scenarios and **ECharts on eight, with the ninth a dead heat**: the states hover sweep (the suite's one standing deficit, the React-commit-per-crossing residual shared with the chart suite's scatter hover) reads 12.5 vs ECharts' 12.6 by mean since the layer-recede round, without the imperative-DOM trade (by median it still trails, ~17 vs ~13: an iteration that commits waits out the settle frame, one that converges on its previous end state bails at sub-millisecond cost).
The choropleth's mount premium over the categorical map is fully erased, and the emphasis flip (the layer-recede round's own scenario) runs 2.1× ahead of ECharts' focus actions and 4.7× ahead of Highcharts' inactive-state hover: one recede transition plus the lit copies against their per-point state writes.
The updates are not close (19–31×) because the memoized region layer holds its geometry and React recolors fills in place, while the rivals rebuild their scene from the new data; that is the dashboard refresh path the module was shaped for.

## Optimization log

The baseline run (suite as first landed) had the counties mounts at 476–505ms against rivals near 200–235, every mount trailing both; three levers closed it, sized by a stub-probed breakdown of the 476ms categorical mount before any landed.

1. **Deferred region table** ([`map-plat.tsx`](../../../modules/map/map-plat.tsx), `useDeferredValue`): the lever 2 of [`charts.md`](charts.md) applied to the map.
   The visually-hidden table renders one row per region, ~190ms of the county mount's urgent render; the geography now commits first and the table hydrates a low-priority beat behind, and a data update's urgent recolor no longer carries the 3,108-row re-map either (counties update 15.1 → 8.3, choropleth 17.6 → 7.7).
   Parity unchanged: the table always converges, one commit behind.

2. **Flattened static region tree** ([`map-regions.tsx`](../../../modules/map/map-regions.tsx)).
   Every region carried a `<g>` wrapper whose only job was the legend-emphasis dim; a static map now carries the dim class on the path itself, halving the region layer's element count (~40ms of the county commit).
   The wrapper survives under `animate`, where the dim's opacity transition would collide with the color wash's `transition-colors` on one element.

3. **Measured-paths memo** ([`map-geometry/cache.ts`](../../../modules/map/engine/map-geometry/cache.ts) `measuredRegionPaths`).
   The measured refit reprojected and restringified every region on each mount (~116ms on the county atlas) though for a named projection it is a pure function of the cached geometry and the frame box.
   The shared cache now keeps the last measured fit's paths per geometry (one slot; a resize replaces it), so a remount at the same box (a tab switch, a dashboard's small multiples) reuses them the way the canonical stage already reused its fit.
   States mount 24.3 → 4.7, counties 476 → 113, choropleth 505 → 139: every mount now ahead of both rivals.
   The memo is gone now: lever 10 carries the canonical paths under a transform, and each geography takes that route.

4. **Slot-less region paths** ([`map-regions.tsx`](../../../modules/map/map-regions.tsx)).
   A bare-`<path>` floor probe put the county mount ~30ms above it, and bisecting the per-region props landed the whole gap on one attribute: `data-slot="map-region"`.
   The stylesheet carries `[data-slot=…]` attribute selectors for other components, so every element bearing the attribute pays attribute-rule matching at first style resolution: 3,108 paths × the sheet's `data-slot` rules, for an anchor nothing styles by.
   Regions now anchor on `data-region-index` alone (free: no selector in the sheet reads it, and the hover provider's scroll resolve already read it); the layer keeps its `map-regions` slot, and the tests and this suite's sweep resolver target the index attribute.
   Counties mount 94.6 → 61.0 on this container.

5. **Attribute fill for numeric bins** ([`map-regions.tsx`](../../../modules/map/map-regions.tsx)).
   The choropleth's bin color rode a per-region inline `style`, and 3,108 CSSOM style declarations priced ~24ms: nearly the whole categorical → choropleth mount gap.
   The color now rides the `fill` presentation attribute: a value paint never carries a fill class, so nothing in the cascade sits above it, and the color wash's `transition-colors` animates either way.
   Choropleth mount 123.5 → 68.6 with lever 4, update 6.6 → 6.1.

6. **Per-category paints, memoized regions, and a snap dim** ([`map-region/paint.ts`](../../../modules/map/engine/map-region/paint.ts) for the paints, [`map-regions.tsx`](../../../modules/map/map-regions.tsx) for the memoized `Region` and its track handler, `region.dim` in [`kata/map`](../../../recipes/kata/map.ts), which lever 7 removed).
   Two edge probes motivated this: a legend-focus flip on a live county atlas cost ~990ms settled (~85% of it the ~2,300 simultaneous per-path `transition-opacity` runs, the rest a 3,107-component re-render) and the pointed-mark isolation (#952) put that same shape on every region crossing, doubling the counties hover sweep (8.6 → 17.1 on its container).
   Three moves land together: each category's classes and fill resolve once for the whole layer (they resolved once for each region; now once for each category); `Region` is memoized on resolved primitives with one shared track handler reading the index off the path's own anchor attribute, so a crossing re-renders the two regions whose dim flipped rather than the atlas; and the region dim snaps (`k.region.dim`, deliberately transition-free) instead of fading; an untransitioned opacity also composes with the wash's `transition-colors` on one element, so the `animate` wrapper is gone and an animated tree is one element per region too.
   Legend flip 990 → 142ms settled; the counties hover sweep back ahead of both rivals with sub-millisecond bail iterations; mounts and updates hold their ratios.

7. **Layer recede with lit copies** ([`map-regions-lit.tsx`](../../../modules/map/map-regions-lit.tsx), wired from [`map-regions.tsx`](../../../modules/map/map-regions.tsx)).
   The chart marks' own isolation pattern (levers 3–4 of [`charts.md`](charts.md): dim the group, redraw the lit mark over it) applied to the region layer, superseding lever 6's snap: the emphasis dim moves off the individual paths onto one recede wrapper (`k.group` at the layer: one transition), and the emphasized marks redraw lit above it as `pointer-events-none` copies over identical geometry: the pointed region alone, or a legend focus's whole category.
   The enter/leave fade lever 6 traded away returns at one animated element instead of thousands, `k.region.dim` and the per-region dim machinery go, and the base tree is blind to the shared emphasis: a crossing re-renders one copy path where lever 6 still ran 3,107 memo compares.
   Legend flip 142 → 56ms settled (990 before lever 6: now faster *and* fading again); counties hover 15.2 → 9.3; states hover 16.8 → 12.5, pulling the suite's one open deficit to a dead heat with ECharts' canvas without the imperative-DOM trade.
   Lever 6's per-category paints, memoized `Region`, and shared track handler stay: they now serve toggles and the reveal.
   The flip graduated into the suite as its own competitive scenario ([`map-emphasis.bench.tsx`](../map-emphasis.bench.tsx)).

8. **One projection walk per atlas** ([`map-geometry/projected.ts`](../../../modules/map/engine/map-geometry/projected.ts), read from [`map-geometry/cache.ts`](../../../modules/map/engine/map-geometry/cache.ts)).
   A map draws the atlas under two fits in one mount and another on every resize, and each streamed every coordinate through d3-geo afresh.
   The geography is now walked once into a flat buffer of frame coordinates and each fit's paths are emitted from it by arithmetic: sound because two fits of one projection differ by a scale and a translation on the frame, the same fact `measuredMapFit` already derives the measured fit from, and checked per emit against a witness position the buffer keeps rather than assumed.
   The strings come out byte for byte identical wherever d3 would resample the geography alike at both fits, which every quantized atlas satisfies; a sparse polygon at a frame far from the one the buffer was drawn at parts by vertex density along a curve, never by placement, and both halves are pinned across `states-10m` under `albers-usa`.
   Formatting turned out to be 21.0 of the emit's 22.4 ms (one decimal divides to a tenth no double holds, so every coordinate took V8's shortest-representation search) so the emit formats from the integer `Math.round` already produced.
   Counties 246.3 → 12.8 ms per fit and states 33.4 → 2.0 ms on the new `map-compute` rung; the counties mount 230.4 → 170.9 ms and the states cold rung 94.2 → 80.0 ms on `map-render`.
   Deliberately invisible in the table above, which is why the rung landed in `map-compute` rather than as a scenario here: this suite warms the cross-instance caches in its uncounted iterations, so the pass is already paid before it times anything and every scenario reads unchanged; what the lever moves is the first county map on a page, and every resize after it, where a drag re-drew the whole atlas at each committed size because the measured slot holds one box.

9. **The fit measured from the buffer** ([`map-geometry/projected.ts`](../../../modules/map/engine/map-geometry/projected.ts) `probeCanonicalFit`, with d3's fit arithmetic factored into [`map-projection/resolve.ts`](../../../modules/map/engine/map-projection/resolve.ts)).
   Lever 8 left two walks over the same coordinates a step apart: `fitProjectionWidth` streamed the geography at a probe scale to read its bounds, and the buffer streamed it again to record the points.
   Bounds are a scan of those points, so one walk now does both: counties 124.8 + 144.2 → 132.9 ms, states 16.1 + 18.1 → 16.2 ms, and the states cold rung 80.0 → 48.9 ms on `map-render`.
   The buffer is drawn at probe scale and read several times larger, so the probe walk resolves a curve four times finer than d3's default (`PROBE_REFINEMENT`), which costs a quantized atlas nothing (`counties-10m` streams the same 63,888 points either way) and keeps the frame bit-identical and every path byte for byte the walk's own.
   Invisible here for lever 8's reason; the cost was that a `deferPaint` map (an option that #1970 removed) kept the buffer whether or not it paints, traded against the bounds walk it no longer runs.

10. **The refit as a transform, not a rewrite** ([`use-map-shape.ts`](../../../modules/map/use-map-shape.ts) `regionFrame`, applied in [`map-regions.tsx`](../../../modules/map/map-regions.tsx)).
    The measured fit is a scale and a translation on the canonical one, so the region layer carries the paths it already drew under one group transform instead of emitting them again and rewriting every `d`.
    In isolation: 3,107 `d` attributes plus forced layout 47.05 ms against 0.15 ms for the transform.
    End to end, a settled county resize 88.96 → 53.95 ms: ~35 ms of that is the two frames the measurement waits out either way, so the work falls ~54 → ~19 ms.
    Constant-pixel specs in that layer divide by the frame's scale on top of the zoom scale, so a seam stays one device pixel; overlays, chrome and hit targets are untouched, still placed in measured units.

	Invisible in the mount and update rows, and this time for a reason worth recording: `mountBenches` tears down inside the same microtask, and the refit rides the plot frame's transition priority, so it never commits before teardown.
	The rows above read the same either side of this change: measured by stashing it and re-running, not by comparing against a figure from another session, which is how container drift once made this lever look 2× larger than it is.

Probed and rejected: **a direct projection walk in place of d3's stream**.
The walk is what a mount now costs, and almost none of it is projection: `geoStream`'s structural pass over `counties-10m` is 1.6 ms and calling `projection(point)` on every coordinate is 16.8 ms, against 180–209 ms for the same geography through `geoPath`.
The rest is the pipeline (antimeridian preclip, the resample stream, the clip extents, and a stream adapter per layer) and `albers-usa` pays it three times over, because `geoAlbersUsa` multiplexes every coordinate through all three sub-projections whatever accepts it (geography holding only lower-48 counties still costs 179.6 ms against mercator's 67.4).
It does not survive the guard it needs. d3 subdivides a segment only when its squared frame chord exceeds `4 · delta2`, which is cheap and exact to test, but it is a *necessary* condition, not a sufficient one, and the three inner tests that follow read the raw projection at the great-circle midpoint of *rotated* coordinates, neither of which d3 exposes.
Testing only the necessary condition is sound and takes 88% of county features at probe scale (blended 37.6 ms against 207.6, zero mismatches) while taking 11% of states, 2% of the world atlas under equal-earth, and none of it under mercator: the win needs many small features, and it needs `PROBE_REFINEMENT` back at 1, which is the sparse-geography guard above.
Approximating the inner tests instead (a lon/lat midpoint rather than the great-circle one) takes 97% and draws one country wrong out of 175.
Reopen only with a faithful port of `resample`'s recursion, and only for a consumer whose geography is counties-shaped.

Probed, not landed: lazy value labels (the shape of lever 7 of [`charts.md`](charts.md): the region value labels off the urgent render) measured ~2.7ms on the choropleth mount, the default `String` format being nothing like the chart's per-cell `Intl` work; dropping the `hover:brightness-110` filter measured ~1.1ms of the states sweep; the destroy half of the mount-plus-teardown scenarios measured ~10ms of ~150.
Each priced below its complexity.
Path precision was already spent when the module landed (`REGION_PATH_DIGITS = 1`: the shape of lever 6 of [`charts.md`](charts.md)).

Open: nothing stands beaten against the module by mean; the states hover sweep's residual median gap (~17 vs ~13, the settle frame around a committing iteration) is the last trace of the React-commit-per-crossing trade, shared with the chart suite's scatter hover.

## Findings from the roadmap (2026-08-06 to 2026-08-13)

The Map roadmap kept these figures in its Status section until 2026-11-07.
Each entry gives the date and the pull request that measured it.
Levers 8 to 10 of the optimization log above hold the other figures of the same work.

- **Point sets** (2026-08-06, #1064).
  Two hundred dots mount in 5.0 ms as one `MapPoints`, and in 16.3 ms as one `MapPoint` each.
  The plural form is 3.3× faster.

- **Deferred centroids** (2026-08-06, #1064).
  The centroid pass of the keyboard cursor takes ~30 ms across about 3,000 counties, against a mount of ~70 ms.
  The plat therefore defers the pass to the first arrow key.

- **One props factory for dot targets** (2026-08-07, #1075).
  A component for each dot target cost ~1.6 µs for each fiber, across two hundred dots.
  That set renders at each pointed-mark crossing.

- **Coverage placement** (2026-08-07, #1079).
  Against the 2010 Illinois ZCTA file, the box rule places 1,187 of 1,384 codes with no measurement.
  It takes the pass of a ten-prefix territory from 224 ms to 29 ms.
  The move of the rewind to the measurement takes the cut of a 393-code territory from 61 ms to under 1 ms.

- **Fit from the probe pass** (2026-08-10, #1096).
  `fitProjectionWidth` takes the probe pass of d3 itself, which halves the fit on the `map-compute` bar.
  Across 3,108 counties the fit falls from 218.8 ms to 94.4 ms, and across 49 states from 25.2 ms to 13.4 ms.

- **The walk and the emit** (2026-08-13, #1100).
  A direct walk through `d3-geo` cost 246.3 ms for each fit across 3,108 counties.
  Against that, the walk cost 160.4 ms, and the strings at its end cost 12.8 ms.
  Of the 22.4 ms emit, the affine multiply took 1.4 ms and the concatenation 0.8 ms.
  The format from the integer took the emit to 12.8 ms on counties, and from 4.4 ms to 2.0 ms on 49 states.

- **The buffer and the probe frame** (2026-08-13, #1100).
  The buffer of a county atlas comes to about 1 MiB.
  At `PROBE_REFINEMENT`, the frame is bit-identical to the frame of the default walk (585.000128913205 both ways).
  Every path matches byte for byte at the canonical frame, and at 800, 317, and 3,840 wide.
