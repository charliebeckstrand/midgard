/**
 * Sequential color-scale primitives shared by the data-driven color charts:
 * the choropleth and the heatmap. The primitives sample an ordered color ramp,
 * and quantize a numeric domain into equal-interval bins painted from it. Pure
 * and dependency-light so the mapping math is unit-testable in isolation and
 * both modules read one scale rather than forking it.
 *
 * `colorRange` is an ordered list of CSS color stops, low → high: the
 * data-driven scale the consumer owns (mirrors AG Charts / ECharts / Vega). An
 * exact stop passes through verbatim, so any CSS color works when a sample
 * lands on one (bins = stops). Interpolation between stops goes through
 * {@link readColor}, so `#rgb`, `rgb(…)`, `oklch(…)`, and the `white` / `black`
 * keywords all mix here. The browser mixes any other CSS color, such as a named
 * color, `hsl(…)`, or `var(…)`.
 */

import { clamp } from './clamp'

import { readColor } from './contrast'

/**
 * The color `t` (0–1) of the way along the ordered `stops`, interpolated in
 * sRGB. An exact stop is returned verbatim; a sample between two stops mixes
 * their channels and returns an `rgb(…)` string. Where {@link readColor} cannot
 * read a stop, it returns a `color-mix(…)` of the two stops instead.
 *
 * @remarks Out-of-range `t` clamps to `[0, 1]`; a single stop passes through
 * for any `t`.
 * @internal
 */
export function sampleRange(stops: string[], t: number): string {
	const first = stops[0] ?? '#000000'

	if (stops.length === 1) return first

	const pos = clamp(t, 0, 1) * (stops.length - 1)

	const index = Math.min(stops.length - 2, Math.floor(pos))

	const frac = pos - index

	const lo = stops[index] ?? first

	if (frac === 0) return lo

	const hi = stops[index + 1] ?? lo

	if (frac === 1) return hi

	const from = readColor(lo)

	const to = readColor(hi)

	if (!from || !to) return `color-mix(in srgb, ${hi} ${Math.round(frac * 100)}%, ${lo})`

	const [r1, g1, b1] = from

	const [r2, g2, b2] = to

	const mix = (a: number, b: number): number => Math.round((a + (b - a) * frac) * 255)

	return `rgb(${mix(r1, r2)} ${mix(g1, g2)} ${mix(b1, b2)})`
}

/** `n` colors evenly sampled from `range`, low → high. @internal */
export function binColors(range: string[], n: number): string[] {
	if (n <= 1) return [sampleRange(range, 0)]

	return Array.from({ length: n }, (_, i) => sampleRange(range, i / (n - 1)))
}

/** One equal-interval bin: its color and the `[lo, hi]` value range it covers. */
export type ColorBin = {
	/** The bin's fill, sampled from the color range. */
	color: string
	/** The bin's lower value edge (inclusive). */
	lo: number
	/** The bin's upper value edge: the domain max on the last bin. */
	hi: number
}

/**
 * The numeric extent of `values`: the explicit override when given, else the
 * `[min, max]` of the finite entries. `null` when nothing pins or spans a
 * domain, so the caller renders no scale.
 */
export function valueExtent(
	values: number[],
	explicit?: [number, number],
): [number, number] | null {
	if (explicit) return explicit

	// A running scan, not `Math.min(...values)`: spreading a large array
	// (a heatmap's flattened cells) overflows the engine's argument limit.
	let min = Number.POSITIVE_INFINITY

	let max = Number.NEGATIVE_INFINITY

	for (const value of values) {
		if (!Number.isFinite(value)) continue

		if (value < min) min = value

		if (value > max) max = value
	}

	return min > max ? null : [min, max]
}

/**
 * Quantizes `domain` into equal-interval {@link ColorBin}s sampled from
 * `colorRange`, low → high. The default is one bin per color stop, or `bins`
 * buckets resampled from the stops when set. The last bin's `hi` is pinned to
 * the domain max so the top edge folds in rather than opening a bucket past it.
 * A domain with no span is one bin, as {@link resolveQuantileBins} gives, because
 * {@link binIndex} puts every value of that domain in bin `0`.
 *
 * @internal
 */
export function resolveColorBins(
	domain: [number, number],
	colorRange: string[],
	bins?: number,
): ColorBin[] {
	const [min, max] = domain

	const count = max > min ? Math.max(1, bins ?? colorRange.length) : 1

	const step = (max - min) / count

	return binColors(colorRange, count).map((color, bin) => ({
		color,
		lo: min + bin * step,
		hi: bin === count - 1 ? max : min + (bin + 1) * step,
	}))
}

/**
 * The equal-interval bin index `value` falls in across a `count`-bucket
 * `domain`:
 *
 * - The top edge clamps into the last bin.
 * - A zero-span domain places every value in bin `0`.
 * - A non-finite value or a non-positive `count` reads `null`, the no-data
 *   case.
 */
export function binIndex(value: number, domain: [number, number], count: number): number | null {
	if (count < 1 || !Number.isFinite(value)) return null

	const [min, max] = domain

	const span = max - min

	if (span <= 0) return 0

	return clamp(Math.floor(((value - min) / span) * count), 0, count - 1)
}

/**
 * The `p`-quantile (0–1) of an ascending, non-empty `sorted` array, linearly
 * interpolated between the two straddling samples; `p` clamps to `[0, 1]`.
 *
 * @internal
 */
function quantileAt(sorted: number[], p: number): number {
	const last = sorted.length - 1

	if (last <= 0) return sorted[0] ?? 0

	const pos = clamp(p, 0, 1) * last

	const lo = Math.floor(pos)

	const frac = pos - lo

	const a = sorted[lo] as number

	const b = sorted[Math.min(last, lo + 1)] as number

	return a + (b - a) * frac
}

/**
 * The interior cut points, at most `count - 1`, splitting `values` into `count`
 * equal-count (quantile) buckets: the value at each `i / count` quantile of the
 * sorted finite values. Empty when there is nothing to split (no finite values,
 * a flat domain, or `count < 2`), so the caller paints a single bin.
 *
 * The edges ascend, and each bucket holds a value. A value that many entries
 * share can fill more than one bucket, and its edges then repeat. Such a value
 * keeps one bucket: the repeated edge moves up to the next greater value, so
 * that value starts the next bucket. An edge that then does not pass the edge
 * before it drops, as does an edge that leaves no value in the bucket below it.
 * `values` then has fewer than `count` buckets.
 *
 * @internal
 */
export function quantileThresholds(values: number[], count: number): number[] {
	return sortedThresholds(sortedFinite(values), count)
}

/** The finite members of `values`, ascending. @internal */
function sortedFinite(values: number[]): number[] {
	return values.filter(Number.isFinite).sort((a, b) => a - b)
}

/** {@link quantileThresholds} over an already-sorted ascending finite array. @internal */
function sortedThresholds(sorted: number[], count: number): number[] {
	const first = sorted[0]

	const last = sorted.at(-1)

	if (count < 2 || first === undefined || first === last) return []

	const thresholds: number[] = []

	let floor = first

	// The place of the first value of the bucket that the next edge closes.
	let start = 0

	for (let cut = 1; cut < count; cut++) {
		const quantile = quantileAt(sorted, cut / count)

		const edge =
			quantile > floor ? quantile : sorted[firstIndex(sorted, (value) => value > quantile)]

		if (edge === undefined || edge <= floor) continue

		const next = firstIndex(sorted, (value) => value >= edge)

		if (next === start) continue

		thresholds.push(edge)

		floor = edge

		start = next
	}

	return thresholds
}

/**
 * The first place in the ascending `sorted` whose value passes `test`, or its
 * length with none. Each value after one that passes must pass too.
 *
 * @internal
 */
function firstIndex(sorted: number[], test: (value: number) => boolean): number {
	let low = 0

	let high = sorted.length

	while (low < high) {
		const middle = (low + high) >> 1

		if (test(sorted[middle] as number)) high = middle
		else low = middle + 1
	}

	return low
}

/**
 * The bin index `value` falls in for the quantile `thresholds` (from {@link
 * quantileThresholds}): the number of thresholds it meets or exceeds. A value
 * sitting on an edge therefore reads into the upper bucket (a right-bisect).
 * `null` for a non-finite value (the no-data case) and bin `0` for every
 * finite value when there are no thresholds (a single bucket).
 */
export function quantileBinIndex(value: number, thresholds: readonly number[]): number | null {
	if (!Number.isFinite(value)) return null

	let bin = 0

	while (bin < thresholds.length && value >= (thresholds[bin] as number)) bin++

	return bin
}

/**
 * Splits `values` into equal-count quantile {@link ColorBin}s painted from
 * `colorRange`, low → high. It is the skew-aware counterpart to {@link
 * resolveColorBins}'s equal-interval buckets. Each shade covers a similar
 * number of rows rather than a similar value span. Returns the bins and the
 * {@link quantileThresholds} rows are assigned by ({@link quantileBinIndex}).
 * `bins` buckets by default one per color stop. Ties or a flat domain yield
 * fewer real buckets. The painted bin count therefore tracks the actual edges,
 * rather than mapping a color onto a bucket the data can't fill.
 *
 * @internal
 */
export function resolveQuantileBins(
	values: number[],
	colorRange: string[],
	bins?: number,
): { bins: ColorBin[]; thresholds: number[] } {
	// One filter + sort feeds the extent and the thresholds; the sorted ends
	// replace a `Math.min(...)` spread, which overflows on large arrays.
	const sorted = sortedFinite(values)

	const min = sorted[0]

	if (min === undefined) return { bins: [], thresholds: [] }

	const max = sorted.at(-1) as number

	const thresholds = sortedThresholds(sorted, Math.max(1, bins ?? colorRange.length))

	// The painted buckets are the edges the data actually produced: `min`, each
	// threshold, `max`. A flat domain (no thresholds) is one bin, otherwise at
	// most the requested count. A color thus never maps onto a bucket the data
	// can't fill.
	const edges = [min, ...thresholds, max]

	return {
		bins: binColors(colorRange, thresholds.length + 1).map((color, i) => ({
			color,
			lo: edges[i] as number,
			hi: edges[i + 1] as number,
		})),
		thresholds,
	}
}

/** How a {@link resolveBinScale} cuts its domain into bins. @internal */
export type Binning = 'linear' | 'quantile'

/** The painted bins of one color scale, and the rule that assigns a value to one of them. */
export type BinScale = {
	/** The painted bins, low → high. */
	bins: ColorBin[]
	/** The class edges that `assign` reads under `'quantile'` binning; absent under `'linear'`. */
	thresholds?: number[]
	/** Maps a raw value to its bin index; `null` is the no-data fill. */
	assign: (value: number) => number | null
}

/**
 * Resolves one color scale: its painted bins and the `assign` rule that its
 * marks read.
 *
 * @remarks
 * The bins and the `assign` come from one resolution. Thus the fills and the
 * legend put a value at a bin edge into the same bin. Under `'linear'`, the
 * bins are equal intervals of `domain`. Under `'quantile'`, the bins cut
 * `values` into equal counts, and `domain` is not used.
 *
 * @param values - The values of the marks.
 * @param domain - The extent of the linear scale, from {@link valueExtent}.
 * @param colorRange - The ordered color stops, low → high.
 * @param bins - The number of bins. The default is one bin for each color stop.
 * @param binning - How to cut the domain. The default is `'linear'`.
 * @returns The bins, the quantile thresholds, and the `assign` rule.
 */
export function resolveBinScale(
	values: number[],
	domain: [number, number],
	colorRange: string[],
	bins?: number,
	binning: Binning = 'linear',
): BinScale {
	if (binning === 'quantile') {
		const quantile = resolveQuantileBins(values, colorRange, bins)

		return {
			bins: quantile.bins,
			thresholds: quantile.thresholds,
			assign: (value) => quantileBinIndex(value, quantile.thresholds),
		}
	}

	const linear = resolveColorBins(domain, colorRange, bins)

	return { bins: linear, assign: (value) => binIndex(value, domain, linear.length) }
}
