/**
 * Pure scales for the chart module: a linear value scale with nice ticks, a
 * log value scale over it, and a band scale for categories. Framework- and style-free so the mapping math
 * is unit-testable in isolation; all outputs are in the same user-space units
 * as the `viewBox` the charts render.
 */

import { clamp } from '../../../utilities/clamp'
import { valueExtent } from '../../../utilities/color-scale'
import { isFlatSpan } from '../../../utilities/flat-span'
import { finiteOrUndefined } from '../../../utilities/parse-numeric'
import { TICK_TARGET } from './chart-constants'

/**
 * A value scale, linear or log: the resolved `domain`, the `ticks` spanning
 * it, and `map` from a domain value to a range coordinate.
 *
 * @internal
 */
export type ValueScale = {
	/** Resolved `[floor, ceiling]` after tick rounding and pinning. */
	domain: [number, number]
	/**
	 * Tick values, ascending, inside the domain: clean 1/2/5 steps on a linear
	 * scale, and whole powers of ten on a log scale, at `TICK_TARGET`. A lower
	 * target keeps every `n`th of these ticks ({@link thinTicks}), so its step
	 * is `n` times a clean step.
	 */
	ticks: number[]
	/** Maps a domain value into the range; out-of-domain values clamp to its edges. */
	map: (value: number) => number
}

/** Options for {@link linearScale}. @internal */
export type LinearScaleOptions = {
	/** Candidate values; non-finite entries are ignored when deriving the domain. */
	values: number[]
	/** Output coordinates for the domain floor and ceiling, in that order. */
	range: [number, number]
	/**
	 * The count of tick intervals to aim for; the 1/2/5 stepping lands near it,
	 * not exactly on it. The domain does not read it below `TICK_TARGET`
	 * ({@link linearScale}). A lower target draws fewer of the same ticks.
	 */
	tickTarget: number
	/**
	 * Anchor the domain at zero (bars grow from a zero baseline).
	 * @defaultValue false
	 */
	zeroBaseline?: boolean
	/** Domain floor override; pinned exactly, skipping tick rounding on that side. */
	min?: number
	/** Domain ceiling override; pinned exactly. */
	max?: number
	/**
	 * Whole-number ticks: the step is at least 1. A clean step of 1 or more is
	 * already a whole number (1, 2, or 5 times a power of ten).
	 * @defaultValue false
	 */
	integer?: boolean
	/**
	 * Pixels of clear room to keep between each data extreme and its unpinned
	 * domain edge: the room a value label needs past the peak or the trough.
	 * Applied only where the nice ceiling or floor does not already leave that
	 * much room, and never past a pinned bound. Ticks stay on their clean steps.
	 * A widened ceiling carries no tick of its own. A widened floor drops to the
	 * next step and keeps its tick.
	 */
	headroom?: ValueHeadroom
}

/**
 * Pixels of room past each data extreme, as {@link LinearScaleOptions.headroom}
 * reads them: `ceiling` past the peak, `floor` past the trough.
 *
 * @internal
 */
export type ValueHeadroom = { ceiling: number; floor: number }

/**
 * Rounds `raw` to the nearest clean tick step: 1, 2, or 5 times a power of
 * ten, whichever lands closest above the raw spacing.
 *
 * @internal
 */
function niceStep(raw: number): number {
	const magnitude = 10 ** Math.floor(Math.log10(raw))

	const unit = raw / magnitude

	if (unit <= 1) return magnitude

	if (unit <= 2) return 2 * magnitude

	if (unit <= 5) return 5 * magnitude

	return 10 * magnitude
}

/**
 * The tick step of a span: the clean step nearest `tickTarget` ticks, and at
 * least 1 on an integer axis.
 *
 * @internal
 */
function tickStep(span: number, tickTarget: number, integer: boolean): number {
	const step = niceStep(span / Math.max(1, tickTarget))

	return integer ? Math.max(1, step) : step
}

/**
 * Widens a degenerate (zero-span) domain so the scale has something to
 * divide by. An all-zero zero-baseline domain becomes `[0, 1]`, and any other
 * flat zero gets a unit of air on each side. A flat value other than zero gets
 * half its magnitude of air on each side, so the axis reads at the scale of the
 * value: a constant 0.05 reads near `[0.025, 0.075]`, not `[-1, 1.5]`.
 *
 * @internal
 */
function widen(low: number, high: number, zeroBaseline: boolean): [number, number] {
	// A step cut from a flat span is below the precision of the values, and no
	// tick loop can advance by it.
	if (!isFlatSpan(low, high)) return [low, high]

	const magnitude = Math.max(Math.abs(low), Math.abs(high))

	if (zeroBaseline && magnitude === 0) return [0, 1]

	// Half the magnitude also survives the float precision of a large value,
	// where a unit of air would not: 1e17 + 1 is 1e17.
	const air = magnitude === 0 ? 1 : magnitude / 2

	return [low - air, low + air]
}

/**
 * The tick `index` steps from zero. A fractional step divides by its inverse
 * power of ten (3 / 10 is 0.3, where 3 * 0.1 is 0.30000000000000004).
 *
 * @internal
 */
function stepMultiple(index: number, step: number): number {
	const magnitude = 10 ** Math.floor(Math.log10(step))

	const unit = Math.round(step / magnitude)

	const tick = magnitude < 1 ? (index * unit) / Math.round(1 / magnitude) : index * unit * magnitude

	// Adds zero so a tick at -0 reads as 0.
	return tick + 0
}

/**
 * The ticks from `low` to `high`. Each tick is an integer multiple of the step,
 * never a running sum. The drift of a sum thus cannot reach a tick value or its
 * key. A tiny epsilon keeps the ceiling tick.
 *
 * @internal
 */
function stepTicks(low: number, high: number, step: number): number[] {
	const ticks: number[] = []

	const first = Math.ceil(low / step - 1e-6)

	const last = Math.floor(high / step + 1e-6)

	for (let index = first; index <= last; index++) ticks.push(stepMultiple(index, step))

	return ticks
}

/**
 * Every `n`th tick of `ticks`, for the least `n` that draws at most `target`
 * intervals. The count starts at the first tick that is a multiple of the new
 * step, so the axis keeps its zero label and reads round values, else at the
 * first tick. A target of `TICK_TARGET` or
 * more keeps each tick, as the ticks already step at that target. A target of
 * `0` or less also keeps each tick.
 *
 * @param ticks - Ticks at one step, ascending.
 * @internal
 */
export function thinTicks(ticks: readonly number[], target: number): number[] {
	const most = Math.max(1, Math.floor(target))

	if (target <= 0 || target >= TICK_TARGET || ticks.length - 1 <= most) return [...ticks]

	const first = ticks[0] ?? 0

	const gap = (ticks[1] ?? first) - first

	// The index of the first tick on a multiple of `every` steps, else 0.
	const anchor = (every: number) =>
		Math.max(
			0,
			ticks.findIndex((tick) => {
				const steps = tick / (gap * every)

				return Math.abs(steps - Math.round(steps)) < 1e-6
			}),
		)

	const kept = (every: number) => {
		const from = anchor(every)

		return ticks.filter((_, index) => (((index - from) % every) + every) % every === 0)
	}

	let every = 2

	while (kept(every).length - 1 > most) every++

	return kept(every)
}

/**
 * The part of the span from `rawLow` to `rawHigh` that the pins leave visible.
 * The ticks step at this part: a step cut from data past a pin can be longer
 * than the axis. Pins that leave no span give the whole span.
 *
 * @internal
 */
function visibleSpan(
	rawLow: number,
	rawHigh: number,
	min: number | undefined,
	max: number | undefined,
): number {
	const low = min ?? rawLow

	const high = max ?? rawHigh

	return isFlatSpan(low, high) ? rawHigh - rawLow : high - low
}

/**
 * One domain bound: the pin when given, else the data extent on a tight (spark)
 * scale, else `raw` rounded outward to a clean tick step.
 *
 * @internal
 */
function niceBound(
	pin: number | undefined,
	raw: number,
	step: number,
	tight: boolean,
	round: (n: number) => number,
): number {
	if (pin !== undefined) return pin

	return tight ? raw : round(raw / step) * step
}

/**
 * The largest share of the range a headroom reservation can take per side. At
 * the cap, the gaps reserved on both sides still leave the data half the plot.
 * The floor rounds down to its tick past its gap, which can add up to one step.
 * Past the cap the plot is too short to afford the full room, so that side
 * reserves the cap, and a label that then has no room drops. The share thus
 * never falls as the plot shrinks, and a bound that widens at one height stays
 * widened at each smaller height. A bound that widened and then came back as
 * the plot shrinks would move the marks two times in a few px of a resize.
 *
 * @internal
 */
const HEADROOM_CAP = 0.25

/** No room past either extreme. @internal */
const NO_HEADROOM: ValueHeadroom = { ceiling: 0, floor: 0 }

/**
 * A `headroom` px reservation as a share of a `rangePx`-long range, at most
 * {@link HEADROOM_CAP}.
 *
 * @internal
 */
function headroomShare(headroom: number, rangePx: number): number {
	const share = rangePx > 0 && headroom > 0 ? headroom / rangePx : 0

	return Math.min(share, HEADROOM_CAP)
}

/**
 * Widens the unpinned bounds so each data extreme sits clear of its edge by
 * its {@link ValueHeadroom}: the room a value label needs past the peak or the
 * trough. `f` and `g` are the ceiling and floor rooms as shares of the range
 * ({@link headroomShare}). A bound is left alone when it is pinned, or when
 * its nice step already clears the extreme by its share.
 *
 * The floor widens by whole steps, so it is a tick of the full stepping: the
 * category axis rules the floor, and a gridline a few px above that rule would
 * draw a second line. A thinned axis can drop the tick of the floor, and then
 * its lowest gridline is a whole step or more above the rule.
 * The ceiling has no rule. It widens by the exact amount, and the widened edge
 * carries no tick. The ceiling is solved over the floor, so its share holds in
 * the final scale. A naive px→value pass under-reserves, since widening grows
 * the span. Each step down grows the span again, so the floor steps down until
 * the trough clears it at the final span.
 *
 * The floor never steps under `floorLimit`. A domain that holds no value under
 * zero has a limit of zero: a step under it would print a negative tick on a
 * count or a revenue axis. Where no step above the limit clears the trough,
 * the nice floor holds, and a trough label that has no room drops.
 *
 * @internal
 */
function reserveHeadroom(args: {
	low: number
	high: number
	rawLow: number
	rawHigh: number
	rangePx: number
	headroom: ValueHeadroom
	step: number
	floorLimit: number
	pinnedLow: boolean
	pinnedHigh: boolean
}): [number, number] {
	const { low, high, rawLow, rawHigh, rangePx, headroom, step, floorLimit, pinnedLow, pinnedHigh } =
		args

	const f = headroomShare(headroom.ceiling, rangePx)

	const g = headroomShare(headroom.floor, rangePx)

	// The lowest ceiling that clears the peak by `f` over a given floor.
	const ceiling = (floor: number) =>
		pinnedHigh || high - rawHigh >= f * (high - floor) ? high : (rawHigh - f * floor) / (1 - f)

	if (pinnedLow || g === 0) return [low, ceiling(low)]

	// Each candidate is a tick value, so the floor and its tick map to one
	// position. Each step down adds the step to the trough's clearance, and at
	// most a third of the step to the clearance it needs (`f` and `g` are at
	// most a quarter), so the loop ends, at the latest at `floorLimit`.
	for (let index = Math.round(low / step); ; index--) {
		const floor = stepMultiple(index, step)

		if (floor < floorLimit) return [low, ceiling(low)]

		const top = ceiling(floor)

		if (rawLow - floor >= g * (top - floor)) return [floor, top]
	}
}

/**
 * Builds a linear value scale over `values`, expanding unpinned bounds to
 * clean tick steps.
 *
 * @returns The scale, or `null` when no finite value (or pin) yields a domain:
 * the caller renders an empty frame.
 * @remarks Non-finite entries are ignored so a stray `NaN` doesn't collapse
 * the scale. A pinned `min`/`max` is kept exact (pinning exists to compare
 * charts on one scale), and out-of-domain values clamp to the range edges.
 * The domain steps at the full `TICK_TARGET` where the target is lower, and
 * the ticks thin to every `n`th of that step ({@link thinTicks}). A smaller
 * box thus draws fewer ticks over the same domain, and its marks keep their
 * share of the plot.
 * @internal
 */
export function linearScale({
	values,
	range,
	tickTarget,
	zeroBaseline = false,
	min: pinMin,
	max: pinMax,
	integer = false,
	headroom = NO_HEADROOM,
}: LinearScaleOptions): ValueScale | null {
	// A non-finite pin (a `parseFloat('')` from an input) would pin the domain to
	// NaN, so it counts as no pin.
	const min = finiteOrUndefined(pinMin)

	const max = finiteOrUndefined(pinMax)

	const extent = valueExtent(values)

	// Zero is an anchor, not a data extreme: no value label sits on it, so the
	// headroom must not push the domain past it when the data stays clear of it.
	const zeroFloor = zeroBaseline && extent !== null && extent[0] > 0

	const zeroCeiling = zeroBaseline && extent !== null && extent[1] < 0

	// At most five bounds, so the spread below is safe.
	const bounds = [...(extent ?? []), ...[min, max].filter((pin) => pin !== undefined)]

	// For the same reason, zero joins a domain that a value or a pin yields but
	// yields none alone. An empty zero-baseline chart then draws the same empty
	// frame as any other chart, not a `[0, 1]` grid.
	if (bounds.length === 0) return null

	if (zeroBaseline) bounds.push(0)

	const [rawLow, rawHigh] = widen(Math.min(...bounds), Math.max(...bounds), zeroBaseline)

	// A spark scale carries no axis to align to (`tickTarget` 0), so it fits the
	// domain to the data extent rather than nice-stepping it: a nice-stepped
	// sparkline sinks into a band of empty air instead of filling its box. Pins
	// still win on their own side either way.
	const tight = tickTarget <= 0

	// The domain reads at least the full tick target, so a box that aims for
	// fewer ticks keeps the domain of a large box and the marks do not move.
	const step = tight
		? 0
		: tickStep(visibleSpan(rawLow, rawHigh, min, max), Math.max(tickTarget, TICK_TARGET), integer)

	const [low, high] = reserveHeadroom({
		low: niceBound(min, rawLow, step, tight, Math.floor),
		high: niceBound(max, rawHigh, step, tight, Math.ceil),
		rawLow,
		rawHigh,
		rangePx: Math.abs(range[1] - range[0]),
		headroom: tight ? NO_HEADROOM : headroom,
		step,
		floorLimit: rawLow >= 0 ? 0 : Number.NEGATIVE_INFINITY,
		pinnedLow: min !== undefined || zeroFloor,
		pinnedHigh: max !== undefined || zeroCeiling,
	})

	const span = high - low

	// A tight spark scale draws no ticks.
	const ticks = tight ? [] : thinTicks(stepTicks(low, high, step), tickTarget)

	const [from, to] = range

	const map = (value: number) =>
		span === 0 ? (from + to) / 2 : from + clamp((value - low) / span, 0, 1) * (to - from)

	return { domain: [low, high], ticks, map }
}

/**
 * The least distance, in px, between two neighbor ticks of `scale`, or
 * `Infinity` when it has fewer than two ticks.
 *
 * @internal
 */
export function tickGap(scale: ValueScale | null): number {
	let least = Number.POSITIVE_INFINITY

	if (!scale) return least

	const at = scale.ticks.map(scale.map)

	for (let index = 1; index < at.length; index++) {
		least = Math.min(least, Math.abs((at[index] as number) - (at[index - 1] as number)))
	}

	return least
}

/** Options for {@link logScale}: the linear options less the zero baseline, which a log scale cannot reach. @internal */
export type LogScaleOptions = Omit<LinearScaleOptions, 'zeroBaseline'>

/** A finite pin above zero, else `undefined`: a log scale ignores a pin at or below zero. */
function positivePin(pin: number | undefined): number | undefined {
	const value = finiteOrUndefined(pin)

	return value !== undefined && value > 0 ? value : undefined
}

/** The power of ten at a whole `exponent`, exact: `1e-3` is `0.001`, where `10 ** -3` can drift. */
function decade(exponent: number): number {
	return Number(`1e${exponent}`)
}

/** The base-10 exponent of each finite value above zero, in order. */
function positiveExponents(values: number[]): number[] {
	const exponents: number[] = []

	for (const value of values)
		if (value > 0 && Number.isFinite(value)) exponents.push(Math.log10(value))

	return exponents
}

/** The base-10 exponent of a pin, or `undefined` for no pin. */
function toExponent(pin: number | undefined): number | undefined {
	return pin === undefined ? undefined : Math.log10(pin)
}

/**
 * The pins of a flat series in decades: the decade that holds the value, or
 * one decade on each side of a whole power of ten. No pins when the exponents
 * are not flat. The linear widen gives a flat series air in proportion to its
 * value, which in decades is no rule at all.
 */
function flatDecade(exponents: number[]): { min?: number; max?: number } {
	const [first] = exponents

	if (first === undefined || exponents.some((exponent) => exponent !== first)) return {}

	return Number.isInteger(first)
		? { min: first - 1, max: first + 1 }
		: { min: Math.floor(first), max: Math.ceil(first) }
}

/**
 * Builds a base-10 log value scale over `values`. It is {@link linearScale}
 * over the exponents of the positive values, with whole steps, so each tick is
 * a power of ten. A crowded axis steps by 2 or 5 decades, as a linear axis
 * steps by 2 or 5. The headroom and the pins then work in decades too.
 *
 * A value at or below zero has no place on the scale. It does not count toward
 * the domain, and `map` puts it at the floor, where a bar of it has no length.
 * The caller draws it as a gap. A pin at or below zero counts as no pin.
 *
 * A flat series with no pin opens the decade that holds its value, or one
 * decade on each side of a value that is a power of ten.
 *
 * With `integer`, the ticks under 1 drop: a count has no decade under one. The
 * domain stays, so a value under 1 still draws.
 *
 * @returns The scale, or `null` when no positive value (or pin) yields a domain.
 * @internal
 */
export function logScale({
	values,
	range,
	tickTarget,
	min: minOption,
	max: maxOption,
	integer = false,
	headroom,
}: LogScaleOptions): ValueScale | null {
	const pinMin = positivePin(minOption)

	const pinMax = positivePin(maxOption)

	const exponents = positiveExponents(values)

	const pins =
		pinMin === undefined && pinMax === undefined
			? flatDecade(exponents)
			: { min: toExponent(pinMin), max: toExponent(pinMax) }

	// The decades thin after the filter of the decades under one, so the
	// filter cannot take a tick that the thinning kept.
	const inner = linearScale({
		values: exponents,
		range,
		// A spark target (0) keeps its tight domain.
		tickTarget: tickTarget <= 0 ? tickTarget : Math.max(tickTarget, TICK_TARGET),
		...pins,
		integer: true,
		headroom,
	})

	if (!inner) return null

	const [from] = range

	const [lowExponent, highExponent] = inner.domain

	// A pinned bound keeps the exact pin, as a linear scale does: a power of a
	// logarithm can miss it by a float step, and a rule at the pin then drops.
	const bound = (exponent: number, pin: number | undefined) =>
		pin ?? (Number.isInteger(exponent) ? decade(exponent) : 10 ** exponent)

	return {
		domain: [bound(lowExponent, pinMin), bound(highExponent, pinMax)],
		ticks: thinTicks(
			inner.ticks.filter((exponent) => !integer || exponent >= 0),
			tickTarget,
		).map(decade),
		map: (value) => (value > 0 ? inner.map(Math.log10(value)) : from),
	}
}

/**
 * Builds the value scale of an axis: a {@link logScale} for `'log'`, else a
 * {@link linearScale}. A log scale ignores `zeroBaseline`, since it has no
 * zero: its bars grow from the floor.
 *
 * @param scale - The `scale` of the axis.
 * @internal
 */
export function valueScale(
	scale: 'linear' | 'log' | undefined,
	options: LinearScaleOptions,
): ValueScale | null {
	if (scale !== 'log') return linearScale(options)

	const { zeroBaseline: _zeroBaseline, ...log } = options

	return logScale(log)
}

/**
 * A band scale: one slot for each category across the range, each band
 * centered in its slot with symmetric air around it. The slots are of one size,
 * unless the rows take places of their own ({@link BandScaleOptions.places}).
 *
 * @internal
 */
export type BandScale = {
	/** Slot width: band plus its share of padding. With `places`, the mean slot width. */
	step: number
	/** Drawable band width inside each slot. */
	width: number
	/** The left edge of band `index`. */
	at: (index: number) => number
	/** The center of band `index`, where line points and x ticks sit. */
	center: (index: number) => number
	/**
	 * The slot that a coordinate falls in. With equal slots, it is not clamped: it
	 * can be negative or past the last band. With `places`, it is clamped to the bands.
	 */
	slotAt: (pos: number) => number
}

/** Options for {@link bandScale}. @internal */
export type BandScaleOptions = {
	/** How many categories share the range. */
	count: number
	/** Output extent `[start, end]`. */
	range: [number, number]
	/**
	 * Fraction of each slot left as air around its band.
	 * @defaultValue 0.2
	 */
	padding?: number
	/**
	 * The place of each band center between the first center (0) and the last
	 * (1), in ascending order, one for each category. A time axis gives the place
	 * of each row in time. Omitted, the centers are evenly spaced.
	 */
	places?: readonly number[]
}

/**
 * Splits the range into `count` equal slots and sizes a centered band inside
 * each; a zero or negative count yields zero-width bands rather than `NaN`s.
 *
 * With `places`, the first and the last center stay where the equal slots put
 * them, and each other center sits at its place between them. Evenly spaced
 * places thus give the equal slots. A slot then ends halfway to the next
 * center.
 *
 * @internal
 */
export function bandScale({ count, range, padding = 0.2, places }: BandScaleOptions): BandScale {
	const [from, to] = range

	const step = count > 0 ? (to - from) / count : 0

	const width = Math.max(0, step * (1 - clamp(padding, 0, 1)))

	if (places) {
		const center = (index: number) => from + step / 2 + (places[index] ?? 0) * (to - from - step)

		return {
			step,
			width,
			at: (index) => center(index) - width / 2,
			center,
			slotAt: (pos) => placedSlotAt(pos, center, count),
		}
	}

	const at = (index: number) => from + index * step + (step - width) / 2

	const center = (index: number) => from + index * step + step / 2

	return { step, width, at, center, slotAt: (pos) => Math.floor((pos - from) / step) }
}

/**
 * The slot that a coordinate falls in where each center has a place of its own:
 * the count of the slot ends at or before it. The ends ascend with the places,
 * so a binary search finds it.
 *
 * @internal
 */
function placedSlotAt(pos: number, center: (index: number) => number, count: number): number {
	let low = 0

	let high = count - 1

	while (low < high) {
		const mid = (low + high) >> 1

		if (slotEnd(center, mid) <= pos) low = mid + 1
		else high = mid
	}

	return low
}

/** The end of a slot before the last one: halfway to the next center. @internal */
function slotEnd(center: (index: number) => number, index: number): number {
	return (center(index) + center(index + 1)) / 2
}

/**
 * The internal boundaries between adjacent bands: the `count - 1` slot edges
 * that sit halfway between neighboring centers. None sits at the outer ends,
 * where the frame already bounds the plot. The category dividers rule one
 * line per gap. Empty below two bands or on a collapsed (zero-step)
 * scale.
 *
 * @internal
 */
export function bandBoundaries(scale: BandScale, count: number): number[] {
	if (count < 2 || scale.step <= 0) return []

	const boundaries = new Array<number>(count - 1)

	for (let index = 0; index < count - 1; index++) {
		boundaries[index] = slotEnd(scale.center, index)
	}

	return boundaries
}

/**
 * The slot that a coordinate falls in ({@link BandScale.slotAt}). `null` when
 * there are no bands.
 *
 * @internal
 */
function rawBandIndex(pos: number, scale: BandScale, count: number): number | null {
	if (count <= 0 || scale.step <= 0) return null

	return scale.slotAt(pos)
}

/**
 * Resolves a pointer coordinate to the index of the band under it, clamped
 * into `[0, count - 1]`; `null` when there are no bands.
 *
 * @internal
 */
export function nearestBandIndex(x: number, scale: BandScale, count: number): number | null {
	const index = rawBandIndex(x, scale, count)

	return index === null ? null : clamp(index, 0, count - 1)
}

/**
 * The index of the band that a coordinate falls in; `null` outside the range or
 * when there are no bands. The strict form of {@link nearestBandIndex}, for a
 * hit test that must miss past the ends. It reads only equal slots: a scale with
 * `places` clamps to its bands.
 *
 * @internal
 */
export function bandIndexAt(pos: number, scale: BandScale, count: number): number | null {
	const index = rawBandIndex(pos, scale, count)

	return index === null || index < 0 || index >= count ? null : index
}
