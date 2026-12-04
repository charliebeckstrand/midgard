/**
 * The axes schema: the value and category axis configs a chart accepts, and the
 * resolver that reads the `axes` prop's boolean-or-object union.
 */

import { resolveOption } from '../../../../utilities/resolve-option'

/**
 * Which value axis a series or reference line reads against: the key of the
 * chart's {@link ChartCartesianAxesOptions | axes} object configuring it. That is the
 * primary `'y'` axis or the secondary `'y2'`. The names are roles, not
 * geometry. `y` lines the left gutter and `y2` the right when vertical. The
 * transpose under `orientation="horizontal"` moves them to the bottom and top,
 * with the binding reading the same either way.
 */
export type ChartValueAxisId = 'y' | 'y2'

/**
 * One value axis's configuration: a `y` / `y2` entry of a cartesian chart's
 * {@link ChartCartesianAxesOptions | axes} object, or either {@link ScatterChartAxesOptions} entry of a
 * point chart's. An independent domain, tick formatter, title, and grid-line
 * participation. Two measures of different scale each read their own axis,
 * instead of sharing one domain. That is a count against a currency, or a rate
 * against a weight.
 */
export type ChartValueAxis = {
	/** Domain floor; defaults to this axis's data (and zero on a bar-bearing chart). */
	min?: number
	/** Domain ceiling; defaults to this axis's data maximum. */
	max?: number
	/**
	 * Steps the ticks by whole numbers, at least 1, for a measure that counts
	 * things. A count of 2 then ticks 0, 1, 2, not 0, 0.5, 1, 1.5, 2.
	 * @defaultValue false
	 */
	integer?: boolean
	/**
	 * Space the axis by value or by order of magnitude. `'log'` is base 10: each
	 * tick is a power of ten (1, 10, 100) in the axis `format`, and a crowded
	 * axis ticks every few decades. A series in the thousands then does not
	 * flatten a series in the tens.
	 *
	 * A log axis cannot show zero or a negative value. Such a value draws as a
	 * gap, and the tooltip and the data table still read it. A bar grows from the
	 * floor of the axis. A `min`, a `max`, or a reference line at or below zero
	 * is ignored. With `integer`, the ticks under 1 drop.
	 * @remarks No effect on a stacked chart: on a log axis, the length of a
	 * stacked segment does not show its value.
	 * @defaultValue 'linear'
	 */
	scale?: 'linear' | 'log'
	/**
	 * Formats this axis's ticks and its series' tooltip, label, and data-table
	 * values: a currency for `y`, a percent for `y2`.
	 * @defaultValue the chart's `formatValue`, except a point chart's `x` axis, which takes the locale default.
	 */
	format?: (value: number) => string
	/** A short title drawn along the axis, naming the measure it scales. */
	title?: string
	/**
	 * Draw this axis's ticks as the chart's grid. On a cartesian chart one axis
	 * normally carries them. Two independent tick sets rarely align, and doubled
	 * hairlines read as noise. `y` therefore defaults on and `y2` off, standing in
	 * only when no `y`-bound series resolves a scale. A point chart's grid reads
	 * both ways, so both its axes default on. Set an axis's `grid` false to
	 * drop its hairlines; drop every axis's to clear the layer.
	 * @defaultValue `true`, except a cartesian chart's `y2`.
	 */
	grid?: boolean
}

/**
 * The category (band) axis of a cartesian chart: the `x` entry of its
 * {@link ChartCartesianAxesOptions | axes} object. Types the band axis (plain categories or
 * time), formats its labels, rules its between-category dividers, and titles it.
 */
export type ChartCategoryAxis = {
	/**
	 * Type the band axis. `'time'` reads each row's `xKey` as a date: a `Date`,
	 * epoch milliseconds, or an ISO string (a bare `YYYY-MM-DD` as a wall-clock
	 * day). It lines the axis with calendar-boundary ticks (year, quarter, month,
	 * week, day, hour) chosen against the tick target. Each tick sits at its true
	 * position between the evenly spaced rows, formatted for the locale through
	 * `@internationalized/date`. The dates read in the `timeZone` of the nearest
	 * `<LocaleProvider>`, else in the zone of the runtime. On a page that renders
	 * on a server, set the zone, so the server and the browser agree. The tooltip
	 * and data table read the same dates, with the time of day where a row
	 * carries one. The server and the browser can write different text for one
	 * date, so the date text waits for hydration, and the server markup leaves
	 * it blank.
	 * Rows stay index-aligned, so spacing is uniform: the ticks track time, the
	 * marks track order. Under `orientation="horizontal"` this types the vertical
	 * band axis. Falls back to plain labels when fewer than two rows carry a
	 * parseable, spanning date.
	 * @defaultValue 'category'
	 */
	type?: 'category' | 'time'
	/**
	 * Format each row's category (the band-axis labels and the tooltip and data
	 * table readout) from its raw `xKey` value. Overrides the default `String`
	 * coercion and the automatic date normalization. With no formatter set, a band
	 * axis whose every value parses as a date labels itself in the locale's own
	 * numeric month/day order. It gains the year across years. That date text
	 * waits for hydration, as the dates of a time axis do, but a `format` applies
	 * in the server markup too. Ignored on the
	 * ticks of a `type: 'time'` axis, which places and labels its own calendar
	 * ticks, though it still formats that axis's readout.
	 */
	format?: (value: unknown) => string
	/**
	 * Rule a divider between each category: one hairline at every band boundary,
	 * none at the outer edges. A dense axis then reads which marks belong to which
	 * row. `'solid'` or `'dashed'`; omitted draws none. Recessive under the marks
	 * beside the value grid, and it stands down with the rest of the chrome
	 * at the spark tier. Under `orientation="horizontal"` the dividers run between
	 * the stacked bands.
	 */
	separator?: 'solid' | 'dashed'
	/** A short title drawn along the band axis, naming what the categories enumerate. */
	title?: string
	/**
	 * Lay out category labels that would collide flat:
	 *
	 * - `'thin'` keeps every nth label, so no two labels overlap.
	 * - `'rotate'` tilts the labels. A long tilted label takes less room along
	 *   the axis than a flat one, so more of the labels draw. Short labels that
	 *   take less room flat stay flat. Where the bands are narrower than a
	 *   tilted label needs, the tilted run also thins to every nth.
	 * - `'wrap'` breaks each label at its spaces onto at most three lines inside
	 *   its band, so every label draws flat. A longer label ends its last line
	 *   with an ellipsis, and the tooltip and the data table read it in full. A
	 *   word wider than its band cannot wrap, so the axis thins instead.
	 *
	 * Labels that fit flat stay flat and whole.
	 * @remarks Vertical orientation only: under `orientation="horizontal"`
	 * category labels already run down the gutter and read straight, so this has
	 * no effect there. A `type: 'time'` axis draws its own calendar ticks, so it
	 * has no effect there either.
	 * @defaultValue 'thin'
	 */
	tickLayout?: 'thin' | 'rotate' | 'wrap'
}

/**
 * A cartesian chart's axes, one optional config under each axis's own key:
 *
 * - The category (band) axis as `x`.
 * - The primary value axis as `y`.
 * - The secondary as `y2`.
 *
 * They are the same names a series' or reference line's `axis` binding uses. An
 * omitted key keeps that axis's defaults, so a chart names only the axes it
 * tunes. `priority` names the axis that keeps its labels in a frame with room
 * for one axis only.
 */
export type ChartCartesianAxesOptions = {
	/** The category (band) axis. */
	x?: ChartCategoryAxis
	/** The primary value axis; every series reads it unless bound to `y2`. */
	y?: ChartValueAxis
	/**
	 * The secondary value axis. It appears only once a series binds to it, a
	 * reference reads against it, or its domain is pinned here.
	 */
	y2?: ChartValueAxis
	/**
	 * The axis that keeps its tick labels when the chart has room for the
	 * labels of one axis only, as in a narrow or a short frame. The other axis
	 * draws no labels, and its room goes to the plot and to the labels that
	 * stay. The gridlines stay, and the tooltip and the data table still read
	 * each value. `'x'` is the category axis and `'y'` the value axis in each
	 * orientation.
	 *
	 * A category axis that the frame drops for its height cannot keep its
	 * labels, so the value axis keeps them in its place. With two value axes,
	 * `'y'` keeps the labels of `y`, and of `y2` only where nothing reads `y`.
	 *
	 * `'auto'` gives the labels to the category axis, which names the marks.
	 * Where the category axis reads dates (a `type: 'time'` axis, or one whose
	 * every value is a date), the order shows the time, so `'auto'` gives the
	 * labels to the value axis.
	 * @defaultValue 'auto'
	 */
	priority?: 'auto' | 'x' | 'y'
}

/**
 * A point chart's axes (Scatter / Bubble), one optional config per role. Both
 * are value axes here: there is no band axis and no `y2`. Each takes the same
 * domain pins, tick formatter, title, and grid participation. `priority` names
 * the axis that keeps its labels in a frame with room for one axis only.
 */
export type ScatterChartAxesOptions = {
	/** The horizontal value axis. */
	x?: ChartValueAxis
	/** The vertical value axis. */
	y?: ChartValueAxis
	/**
	 * The axis that keeps its tick labels when the chart has room for the
	 * labels of one axis only, as in a narrow or a short frame. The other axis
	 * draws no labels, and its room goes to the plot. The gridlines stay, and
	 * the tooltip and the data table still read each value.
	 *
	 * `'auto'` gives the labels to the axis that does not cost the short side:
	 * `'x'` in a narrow frame, where the y gutter costs width, and `'y'` in a
	 * short frame, where the x row costs height.
	 * @defaultValue 'auto'
	 */
	priority?: 'auto' | 'x' | 'y'
}

/** The options of an `axes` prop that sets none: each axis at its defaults. */
const NO_AXES = {}

/**
 * Reads an `axes` prop's boolean-or-object union. It reads whether the axis
 * chrome draws at all (`false` alone drops it, the bare-marks plot), and the
 * per-axis configs. The booleans read as none: every axis at its defaults.
 *
 * @internal
 */
export function resolveAxes<A extends object>(
	axes: boolean | A | undefined,
): { draw: boolean; config: Partial<A> } {
	const options = resolveOption<Partial<A>, Partial<A>>(axes ?? true, NO_AXES)

	return { draw: options !== null, config: options ?? NO_AXES }
}
