/**
 * The {@link HeatmapChart}'s schema: the one series it reads, and the pure
 * pivot from flat rows to the row-major matrix the geometry projects. The
 * series carries two categorical keys and a value key with a data-driven color
 * scale. It mirrors {@link ChoroplethChartSeries} (the module's other
 * sequential-color chart) and AG Charts' heatmap series (`xKey` / `yKey` /
 * `colorKey` / `colorRange` / `colorDomain` / `colorName`). The two
 * color-scaled charts therefore read the same.
 *
 * The frame props reuse {@link ChartBaseProps}, less five props that the heatmap
 * does not wire. A heatmap adds no
 * value axis (both axes are categorical), so it takes none of the cartesian
 * value-domain or crosshair switches.
 */

import type { ChartRangeLegendOptions } from '../../../plot/legend/range'
import type { ChartLegendPlacement } from '../../../plot/legend/schema'
import type { ChartPress } from '../../../plot/press'
import type { AccessibleName } from '../../../types/accessible-name'
import type { Binning } from '../../../utilities/color-scale'
import { getOrCompute } from '../../../utilities/get-or-compute'
import { parseNumeric } from '../../../utilities/parse-numeric'
import { sameElements } from '../../../utilities/same-elements'
import { labelKind } from '../engine/chart-cartesian/categories'
import type { HeatmapGrid } from '../engine/chart-geometry/heatmap'
import type { ChartBaseProps, DataKey } from '../engine/types'

/**
 * The one series a heatmap shades cells with. It holds the two fields that
 * place a cell on the grid, and the numeric field the sequential scale colors
 * it by.
 *
 * @remarks `colorKey` is read as a number: a number passes through and a
 * numeric string parses. A `null`, a blank, or a value that does not parse
 * draws the cell in the neutral no-data fill and an em-dash table row. It does
 * not pull on the color domain.
 */
export type HeatmapChartSeries<T> = {
	/** The field holding each row's column category: the x (band) axis. AG Charts' `xKey`. */
	xKey: DataKey<T>
	/** The field holding each row's row category: the y (band) axis. AG Charts' `yKey`. */
	yKey: DataKey<T>
	/** The numeric field the scale shades by. AG Charts' `colorKey`. */
	colorKey: DataKey<T>
	/**
	 * The color scale as ordered CSS color stops, low → high: the data-driven
	 * range (AG Charts' `colorRange`). The bins sample it. The range legend paints
	 * it as a continuous bar, as the choropleth's range legend does.
	 */
	colorRange: string[]
	/**
	 * Fixed `[min, max]`; derived from the data extent when omitted. AG Charts'
	 * `colorDomain`. It applies to `'linear'` binning. Quantile bins cut the data,
	 * so under `'quantile'` the scale spans the data extent and this is ignored.
	 */
	colorDomain?: [number, number]
	/**
	 * The value's display name: the legend caption, and the corner header of the
	 * data table and the CSV. AG Charts' `colorName`.
	 */
	colorName?: string
	/**
	 * Bin count for the scale and its legend.
	 * @defaultValue one bin per `colorRange` stop.
	 */
	bins?: number
	/**
	 * How the bins divide the data. `'linear'` cuts the domain into equal
	 * intervals. `'quantile'` cuts it so each bin holds about as many cells,
	 * which separates a skewed field that a linear scale flattens into one
	 * color.
	 *
	 * The choropleth takes the same option, under the same name. Under
	 * `'quantile'` the color-to-value mapping is non-linear, so the range legend
	 * bar shows only an approximation of where the breaks fall.
	 *
	 * @defaultValue 'linear'
	 */
	binning?: Binning
}

/**
 * One axis of a heatmap: the `x` (column) or the `y` (row) entry of its
 * {@link HeatmapChartAxesOptions | axes} object.
 */
export type HeatmapChartAxis = {
	/**
	 * Format each label of the axis from its raw `xKey` or `yKey` value. The
	 * tooltip and the data table read the same labels. It replaces the default
	 * `String` coercion, and it applies in the server markup too.
	 *
	 * The labels of an axis whose every raw value is a number or a date read in
	 * order, so they can show every nth label where all do not fit. The labels
	 * of any other axis are names. A name never thins: it cuts to its room, or
	 * the axis shows no labels. A format does not change the kind of an axis.
	 * Thus, to keep hours in order, give the hours as numbers, and format them.
	 *
	 * Give an empty label from a format that waits for hydration, such as one
	 * from `useDateFormat`, until it has its text. Thus the server paints no
	 * text that hydration changes, as with the date labels of a cartesian chart.
	 *
	 * A new function pivots the grid again, so keep one function across
	 * renders, for example with `useMemo`.
	 */
	format?: (value: unknown) => string
	/**
	 * A short title along the axis that names what its labels count, such as
	 * "Hour" or "Day". The column title sits under the column labels, and the
	 * row title runs up the left edge, past the row labels. A title shows only
	 * while the labels of its axis show, and only where the chart is at least
	 * 512 px wide and 224 px tall, as on the other charts.
	 */
	title?: string
}

/**
 * The axes of a heatmap, each under its own key: the columns are `x`, and the
 * rows are `y`. An omitted key keeps the defaults of that axis.
 */
export type HeatmapChartAxesOptions = {
	/** The column axis, under the plot. */
	x?: HeatmapChartAxis
	/** The row axis, in the gutter at the left of the plot. */
	y?: HeatmapChartAxis
	/**
	 * The axis that keeps its labels when the plot has no room for the labels
	 * of both axes. Both axes show their labels wherever both fit. The other
	 * axis then draws no labels, and its room goes to the plot. The tooltip and
	 * the data table still name each cell.
	 *
	 * Absent, the axis whose labels are in order (numbers or dates) keeps its
	 * labels where the other axis holds names, and else the rows keep them.
	 * With `false`, no axis gives way: each axis shows the labels that fit.
	 * @defaultValue the ordered axis, else `'y'`
	 */
	priority?: 'x' | 'y' | false
}

/**
 * Props for {@link HeatmapChart}. Requires an accessible name (`aria-label` or
 * `aria-labelledby`): the plot is `role="img"`. Cell values also ship in the
 * visually-hidden data table (categories × rows). The grid therefore carries
 * full value parity without the pointer, the way every chart in the module does.
 *
 * @remarks The grid wires no `texture`, and the heatmap draws no series
 * header, so it takes neither that nor `subtitle`. It takes its own `animate`,
 * a color wash and not the reveal of the marks. `legend`
 * controls the continuous range scale bar, which is the only legend of the
 * heatmap. The object form holds only a `placement`. The name joins outside the
 * `Omit`: an `Omit` of the name union keeps only the keys common to its arms,
 * so it drops both names.
 */
export type HeatmapChartProps<T = never> = AccessibleName &
	Omit<
		ChartBaseProps<T>,
		| 'legend'
		| 'hiddenItems'
		| 'defaultHiddenItems'
		| 'onHiddenItemsChange'
		| 'animate'
		| 'texture'
		| 'title'
		| 'subtitle'
		| 'aria-label'
		| 'aria-labelledby'
	> & {
		/**
		 * The chart's name for its context menu: it heads the fullscreen view and
		 * starts the name of each exported file. The heatmap draws no heading, so
		 * the title does not show above the grid.
		 */
		title?: string
		/**
		 * The one series to shade cells with. A one-element tuple, as pie and donut
		 * take: the heatmap draws one color scale, so a second entry had no reading.
		 * Empty reserves the frame and shades nothing.
		 */
		series: [] | [HeatmapChartSeries<T>]
		/**
		 * The labels of the columns and the rows. `true` (the default) draws both
		 * at their defaults; `false` drops them, and the cells fill the frame. The
		 * object form sets the format and the title of each axis under its own
		 * key, and the axis that keeps its labels ({@link HeatmapChartAxesOptions}).
		 *
		 * Both axes show their labels where both fit. Else one axis shows its
		 * labels, and the other gives its room to the cells: the `priority` axis,
		 * else the ordered labels before the names, as ordered labels thin and
		 * names only cut, else the rows. The other axis takes the labels only
		 * where that axis has no room. The tooltip and the data table name each cell.
		 * @defaultValue true
		 */
		axes?: boolean | HeatmapChartAxesOptions
		/**
		 * Fires when a click lands on a cell, with the cell's two keys, its
		 * `[row, col]` position in the matrix, and the {@link ChartPress} that picked
		 * it. A key is the `String` of the raw `xKey` or `yKey` value, which an
		 * axis `format` does not change.
		 *
		 * The cross-filter hook the cartesian charts' `onCategoryClick` is, in the
		 * address space a heatmap has. A cell is named by a pair and not by one id,
		 * so this does not take the module's shared `ChartItemClick`. Setting it
		 * makes the plot interactive on its own, where the pointer layer otherwise
		 * mounts only for a tooltip. On a touch screen, a tap fires it on either
		 * trigger. A touch opens no readout. On the keyboard, Enter and Space on the
		 * plot fire it for the cell under the cursor. Space then does not scroll the
		 * page.
		 */
		onCellClick?: (
			cell: { x: string; y: string },
			at: [row: number, col: number],
			press: ChartPress,
		) => void
		/**
		 * Washes the colors in on mount. The grid paints the neutral no-data fill at
		 * once, and then the color of every cell washes in. `'sweep'` washes the
		 * cells in column by column, from the first column to the last. It is the
		 * reveal of the choropleth, which washes its regions in the same way. Past
		 * the reveal, a change to the data crossfades each cell to its new color at
		 * once, so a re-query (say a dashboard filter change) transitions rather
		 * than snapping. A resize plays nothing. A reduced-motion preference shows
		 * each color at once, and so does a grid that the server painted, which
		 * mounts at rest. Off by default: a static heatmap stays a plain-SVG
		 * tree with no transition.
		 * @defaultValue false
		 */
		animate?: boolean | 'sweep'
		/**
		 * The cell that reads as selected, by the two keys that
		 * `onCellClick` reports. Pair the two to hold a selection, for example the
		 * source of a dashboard cross-filter: the cell that a click hands back
		 * comes straight back as the cell to mark. The chart holds no selection
		 * state of its own.
		 *
		 * The selected cell takes a ring in the selection ink, the ink that marks a
		 * picked map region. It never dims the rest of the grid, so each cell keeps
		 * its color for comparison. A pair that names no cell of the grid marks
		 * nothing, and `null` (or no value) selects nothing.
		 *
		 * The keyboard cursor says "selected" on a step onto the selected cell.
		 * After Enter or Space, a change of the selection for the cell under the
		 * cursor speaks its new state.
		 */
		selectedCell?: { x: string; y: string } | null
		/**
		 * Show the range scale bar, and where it sits. `true` (the default) stands it
		 * vertical on the right; `false` drops it. A placement moves it: a horizontal
		 * row above (`'top'`) or below (`'bottom'`) the plot, or a vertical rail
		 * beside it (`'left'` / `'right'`). The object form `{ placement }` names the
		 * same placement explicitly. Following the categorical legend, the bar sheds
		 * at the spark tier. A side bar goes beside the plot only at a frame width
		 * of 24rem (`@sm`) or more. Below that width, it lies flat in a row under
		 * the plot.
		 * @defaultValue true
		 */
		legend?: boolean | ChartLegendPlacement | ChartRangeLegendOptions
	}

/**
 * The pivot from flat rows to the geometry's row-major matrix. The distinct
 * `yKey` values become rows (first-seen order), and the distinct `xKey` values
 * columns. Each `[row][col]` holds the matching row's `colorKey` value, or
 * `null` where a pair has no row or a non-finite value. Preserving first-seen
 * order keeps the axes stable across data updates rather than resorting.
 * `columns` and `rows` hold the labels as they draw, and `keys` holds the
 * `String` of each raw value, which names a cell to a click.
 *
 * @internal
 */
export type HeatmapMatrix = HeatmapGrid & {
	/** The `String` of the raw value of each column (`x`) and each row (`y`), in the order of the labels. */
	keys: { x: string[]; y: string[] }
}

/**
 * Builds the {@link HeatmapMatrix} from the rows. Last write wins on a repeated
 * `(xKey, yKey)` pair, matching the readout the hidden table renders from the
 * same source. The `format` of each axis writes its labels.
 *
 * @internal
 */
export function resolveMatrix<T>(
	data: T[],
	{ xKey, yKey, colorKey }: HeatmapChartSeries<T>,
	axes: HeatmapChartAxesOptions = {},
): HeatmapMatrix {
	// The axes are fixed first, so the matrix is rectangular before it fills.
	const x = bandAxis(
		data.map((datum) => datum[xKey]),
		axes.x?.format,
	)

	const y = bandAxis(
		data.map((datum) => datum[yKey]),
		axes.y?.format,
	)

	const values: (number | null)[][] = y.keys.map(() => x.keys.map(() => null))

	for (const datum of data) {
		const col = x.index.get(String(datum[xKey]))
		const row = y.index.get(String(datum[yKey]))

		if (col === undefined || row === undefined) continue

		const cells = values[row]

		if (cells) cells[col] = parseNumeric(datum[colorKey])
	}

	return {
		columns: x.labels,
		rows: y.labels,
		keys: { x: x.keys, y: y.keys },
		kinds: { x: x.kind, y: y.kind },
		values,
	}
}

/**
 * One axis of the matrix from the raw value of each row: the distinct keys in
 * first-seen order, the index of each key, the label of each key, and the kind
 * of the labels, which the raw values give ({@link labelKind}).
 *
 * @internal
 */
function bandAxis(raws: unknown[], format: (value: unknown) => string = String) {
	const index = new Map<string, number>()

	const keys: string[] = []

	const labels: string[] = []

	for (const raw of raws) {
		getOrCompute(index, String(raw), (key) => {
			keys.push(key)

			labels.push(format(raw))

			return keys.length - 1
		})
	}

	return { index, keys, labels, kind: labelKind(raws) }
}

/**
 * Whether two heatmap series read the same fields and paint the same scale. A
 * series literal is a new object on each render of the caller, so the heatmap
 * holds the series by its content and its grid memos hold with it.
 *
 * @internal
 */
export function sameHeatmapSeries<T>(
	a: HeatmapChartSeries<T> | undefined,
	b: HeatmapChartSeries<T> | undefined,
): boolean {
	if (a === b) return true

	if (a === undefined || b === undefined) return false

	return (
		a.xKey === b.xKey &&
		a.yKey === b.yKey &&
		a.colorKey === b.colorKey &&
		a.colorName === b.colorName &&
		a.bins === b.bins &&
		a.binning === b.binning &&
		sameElements(a.colorRange, b.colorRange) &&
		sameElements(a.colorDomain, b.colorDomain)
	)
}
