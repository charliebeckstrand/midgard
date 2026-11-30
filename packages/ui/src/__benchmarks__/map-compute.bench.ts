// @vitest-environment node

import { MAP_CANONICAL_WIDTH } from '../modules/map/engine/map-constants'
import { chromePaths } from '../modules/map/engine/map-geometry/chrome'
import {
	emitRegionPaths,
	probeCanonicalFit,
	projectAtlas,
} from '../modules/map/engine/map-geometry/projected'
import { regionCentroids, regionPaths } from '../modules/map/engine/map-geometry/region'
import { geographyFeatures } from '../modules/map/engine/map-geometry/topology'
import { rewindFeatures } from '../modules/map/engine/map-geometry/winding'
import { canonicalFit, measuredMapFit } from '../modules/map/engine/map-projection/fit'
import { invertingPiece } from '../modules/map/engine/map-projection/resolve'
import { regionCategoryIndexes, resolveCategories } from '../modules/map/engine/map-region/category'
import { rowsByRegion } from '../modules/map/engine/map-region/data'
import { regionValueJoin, resolveValueBins } from '../modules/map/engine/map-region/value'
import {
	countiesAtlas,
	makeValues,
	makeZones,
	statesAtlas,
	VALUE_RAMP,
} from './browser/map-fixtures'
import { compareBenches } from './compare'

/**
 * The map's pure compute: the projection fit, and the joins that decide every
 * region's color. `map-render.bench.tsx` times the React mount and its
 * static-geometry cache one rung up; the browser suite times the module in a
 * real browser one rung above that. This one isolates the passes underneath
 * both: each linear in the region count, and a counties atlas carries 3,108 of
 * them, so a per-region constant is worth three thousand of itself on every
 * mount.
 *
 * Node env, no DOM. The atlases and datasets are the same LCG-seeded fixtures
 * the browser suite draws, so these numbers sit directly under its
 * scenarios.
 */

// Each atlas already carries its decoded features (`prepareAtlas` in
// `browser/map-fixtures.ts`); decoding them again here would re-walk every arc
// of the 3,108 counties at collection for no new data. Its datasets are built
// once too: a counties `makeZones` allocates two 3,108-element arrays, and
// three describes below want the same one.
const ATLASES = [
	{
		label: 'states (49 regions)',
		atlas: statesAtlas,
		zones: makeZones(statesAtlas),
		values: makeValues(statesAtlas),
	},
	{
		label: 'counties (3,108 regions)',
		atlas: countiesAtlas,
		zones: makeZones(countiesAtlas),
		values: makeValues(countiesAtlas),
	},
] as const

compareBenches('map-geometry · decode + winding (before any fit)', (bench) => {
	// What an atlas costs before the projection sees it, and the two passes the
	// static-geometry cache holds behind `cachedGeographyFeatures`. Both walk the
	// whole geography, and neither had a bar: the decode re-walks every arc of the
	// topology, and the rewind measures the spherical area of every ring to settle
	// its winding and drop the degenerate ones.
	for (const { label, atlas } of ATLASES) {
		bench(`${label} · geographyFeatures (TopoJSON decode)`, () => {
			geographyFeatures(atlas.topology, undefined)
		})

		const decoded = geographyFeatures(atlas.topology, undefined)

		bench(`${label} · rewindFeatures (winding + degenerate drop)`, () => {
			rewindFeatures(decoded)
		})
	}
})

compareBenches('map-geometry · regionCentroids (the first arrow key)', (bench) => {
	// Deferred off the mount by design, only a keyboard cursor reads it, and the
	// pass measures every ring in the atlas, so a county map pays it on the first
	// arrow key rather than on every mount. `boundary/map-centroid-deferral` gates
	// that it stays off the mount; this bar is what it costs when it does run, and
	// it is the largest single pass a reader can still wait on.
	for (const { label, atlas } of ATLASES) {
		bench(label, () => {
			regionCentroids(atlas.geoJson.features)
		})
	}
})

compareBenches('map-geometry · chromePaths (opt-in graticule + sphere)', (bench) => {
	// Both parts are off by default. The graticule's lines span the part of the
	// globe that the viewBox shows, so under albers-usa the pass streams the
	// lines over the lower 48 rather than the globe's. The frame alone is the
	// floor that the bound cannot go under.
	for (const { label, atlas } of ATLASES) {
		const fit = canonicalFit('albers-usa', atlas.geoJson.features)

		if (!fit) throw new Error('fixture yielded no fit')

		const inverse = invertingPiece('albers-usa', fit.projection)

		const view = { width: MAP_CANONICAL_WIDTH, height: fit.height }

		bench(`${label} · 10° graticule + frame`, () => {
			chromePaths(fit.projection, inverse, 10, view)
		})

		bench(`${label} · frame alone (graticule off)`, () => {
			chromePaths(fit.projection, inverse, null, view)
		})
	}
})

compareBenches('map-projection · canonicalFit (the uncached fit)', (bench) => {
	// Re-projects every coordinate of every geography to measure the fitted
	// bounds. Paid once per atlas per projection and then held by the
	// static-geometry cache, but a cache miss pays it on the mount critical
	// path, and the counties atlas is where that hurts.
	//
	// It is the fallback now: the bounds a fit needs are a scan of the points the
	// projected buffer already holds, so `probeCanonicalFit` measures the frame on
	// the walk that fills it and this pass runs only where that buffer is
	// declined. The pair below prices what the fold removed: this bar plus a
	// `projectAtlas` from the region-paths describe, against one walk.
	for (const { label, atlas } of ATLASES) {
		bench(`${label} · albers-usa`, () => {
			canonicalFit('albers-usa', atlas.geoJson.features)
		})

		bench(`${label} · albers-usa · folded (fit + buffer, one walk)`, () => {
			probeCanonicalFit(atlas.geoJson.features, 'albers-usa')
		})
	}
})

// Each atlas fitted once for every describe below that draws from a fit. The
// counties fit is the slowest, and three bars want it: measuring it is
// `canonicalFit`'s own bar above, so paying it again per describe would only
// slow collection.
const FITTED = ATLASES.map(({ label, atlas }) => {
	const canonical = canonicalFit('albers-usa', atlas.geoJson.features)

	if (!canonical) throw new Error('fixture yielded no fit')

	return { label, features: atlas.geoJson.features, canonical }
})

compareBenches('map-projection · measuredMapFit (every resize frame)', (bench) => {
	// The refit a resize runs: pure arithmetic over the cached canonical
	// parameters, deliberately avoiding the bounds pass `canonicalFit` above
	// takes. Against that bar it is the whole point of the canonical cache, and
	// it must stay flat in the region count: it never touches a coordinate.
	for (const { label, canonical } of FITTED) {
		bench(`${label} · refit to 960×600`, () => {
			measuredMapFit(canonical, 960, 600)
		})
	}
})

compareBenches('map-geometry · region paths (the mount’s largest pass)', (bench) => {
	// A map shows the atlas under two fits in one mount (canonical on the first
	// commit, measured a beat later) and under one more on each resize. The
	// direct walk streams every coordinate through d3-geo for each fit. The
	// buffer pays that walk once, and the map emits the strings from it once,
	// under the canonical fit. The region layer carries those strings onto each
	// later fit, so a refit and a resize cost no emit.
	for (const { label, features, canonical } of FITTED) {
		const buffer = projectAtlas(features, canonical.projection)

		if (!buffer) throw new Error('fixture yielded no projected atlas')

		bench(`${label} · regionPaths (the direct walk, the fallback)`, () => {
			regionPaths(features, canonical.projection)
		})

		bench(`${label} · projectAtlas (the walk, once per atlas)`, () => {
			projectAtlas(features, canonical.projection)
		})

		bench(`${label} · emitRegionPaths (once per atlas, from the buffer)`, () => {
			emitRegionPaths(buffer, canonical.projection)
		})
	}
})

compareBenches('map-region/category · resolveCategories (derive + paint)', (bench) => {
	// One pass to dedupe the dataset's categories in first-appearance order, then
	// one paint lookup per category. Linear in the rows; the category count stays
	// small, so this is the rows' term of a categorical mount.
	for (const { label, zones } of ATLASES) {
		bench(`${label} · derived (no explicit list)`, () => {
			resolveCategories(zones.rows, 'zone')
		})
	}

	// An explicit category list skips the derive pass entirely: the difference
	// is what a consumer buys by declaring its categories up front.
	const counties = ATLASES[1]

	const explicit = resolveCategories(counties.zones.rows, 'zone').map(({ value, label }) => ({
		value,
		label,
	}))

	bench(`${counties.label} · explicit list`, () => {
		resolveCategories(counties.zones.rows, 'zone', explicit)
	})
})

compareBenches('map-region/category · regionCategoryIndexes (the categorical join)', (bench) => {
	// Builds a region → row Map and a category → index Map, then walks the
	// regions. Two allocations plus a lookup per region, on every mount and
	// every data update: the pass that turns rows into fills.
	for (const { label, atlas, zones } of ATLASES) {
		const categories = resolveCategories(zones.rows, 'zone')

		bench(label, () => {
			regionCategoryIndexes(atlas.ids, rowsByRegion(zones.rows, 'fips'), 'zone', categories)
		})
	}
})

/** The choropleth scale options both value benches resolve through. */
const SCALE = {
	colorRange: VALUE_RAMP,
	format: (value: number) => value.toFixed(0),
}

compareBenches('map-region/value · resolveValueBins (linear vs quantile)', (bench) => {
	// Equal-interval binning reads the extent in one pass; quantile binning sorts
	// the values to cut by rank, so it carries an O(n log n) term the linear mode
	// does not. The gap is what a consumer pays for the reading that suits
	// skewed data.
	for (const { label, values } of ATLASES) {
		for (const binning of ['linear', 'quantile'] as const) {
			bench(`${label} · ${binning}`, () => {
				resolveValueBins(values.rows, 'value', { ...SCALE, binning })
			})
		}
	}
})

compareBenches('map-region/value · regionValueJoin (the numeric join)', (bench) => {
	// The choropleth's per-region pass: bin assignment, a formatted readout
	// string, and the raw number, for every region. The format call allocates a
	// string per region whether or not a tooltip ever shows it: 3,108 of them on
	// a counties mount, and again on every data update.
	// Both formatters are hoisted, so the pair differs only in the formatter's own
	// cost: a closure rebuilt per iteration on one bar would tilt the comparison.
	const intl = new Intl.NumberFormat('en-US')

	const intlFormat = (value: number) => intl.format(value)

	for (const { label, atlas, values } of ATLASES) {
		const { assign } = resolveValueBins(values.rows, 'value', SCALE)

		for (const [readout, format] of [
			['toFixed', SCALE.format],
			['Intl', intlFormat],
		] as const) {
			bench(`${label} · ${readout} readout`, () => {
				regionValueJoin(atlas.ids, rowsByRegion(values.rows, 'fips'), 'value', assign, format)
			})
		}
	}
})
