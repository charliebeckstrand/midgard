/**
 * Pure series plumbing shared by the chart kinds: numeric coercion and the
 * readout the tooltip and hidden table render. Color resolution lives in
 * `plot/color`.
 */

import type { PlotPaint } from '../../../plot/color/paint'
import { rawColor, textClass } from '../../../plot/color/paint'
import { READOUT_GAP } from '../../../plot/constants'
import type { ChartColorSlot } from '../../../recipes/kata/chart'
import { parseNumeric } from '../../../utilities/parse-numeric'
import type { ChartValueAxisId } from './chart-axes/schema'
import type { ChartReadout, DataKey } from './types'

/** The classes of a mark that recedes behind an emphasis. @internal */
const RECEDED_CLASS = 'opacity-25'

/**
 * The recede classes of a mark: a series group, a slice, a bar, a heatmap cell,
 * the marks layer, or a tooltip row. The legend and keyboard dim rides the
 * group wrapper of an animated mark, so the inline motion opacity of the mark
 * still composes over it. This is the one home of the recede class.
 *
 * The recede and its lift take effect at once. A mark rests in view, so it does
 * not fade its opacity (CONVENTIONS §5.14).
 *
 * @internal
 */
export function seriesGroupClass(dimmed: boolean | undefined): string {
	return dimmed ? RECEDED_CLASS : ''
}

/**
 * The readout text of one value: the value in `format`, or {@link READOUT_GAP}
 * where the datum is a gap.
 *
 * @internal
 */
export function readoutCell(
	value: number | null | undefined,
	format: (value: number) => string,
): string {
	return value == null ? READOUT_GAP : format(value)
}

/**
 * Reads one series' values off the rows through {@link parseNumeric}. A value
 * that does not parse is `null`: a gap, never a collapsed scale. A `null`,
 * blank, or missing value is therefore a gap and not a zero.
 *
 * @internal
 */
export function seriesValues<T>(data: T[], key: DataKey<T>): (number | null)[] {
	return data.map((datum) => parseNumeric(datum[key]))
}

/** One series with everything the frame parts need to draw it. @internal */
export type SeriesMeta = {
	/** The series' position in the caller's list: slot colors and toggles key off it. */
	index: number
	label: string
	paint: PlotPaint
	/** The resolved slot the texture tile keys off, or `null` for a raw color. */
	slot: ChartColorSlot | null
	/** Swatch shape, mirroring the mark. */
	swatch: 'rect' | 'line'
	values: (number | null)[]
	/** The value axis the series reads against: its scale, formatter, and baseline. */
	axis: ChartValueAxisId
	/** Draw the connecting stroke dashed rather than solid; bars have none to dash. */
	dashed?: boolean
}

/**
 * One row of a readout that is not a series of the band axis: a `label`, its
 * text `cells`, and a rect swatch. A chart that colors each category, as a
 * slice or a seat group does, gives `paints`, one paint for each cell.
 *
 * @internal
 */
export function readoutRow(
	label: string,
	cells: string[],
	paints?: PlotPaint[],
): ChartReadout['rows'][number] {
	return {
		label,
		swatchClass: '',
		swatches: paints?.map((paint) => ({
			swatchClass: textClass(paint) ?? '',
			swatchColor: rawColor(paint),
		})),
		swatch: 'rect',
		values: cells,
	}
}

/**
 * Builds the readout behind the marks: category labels crossed with each
 * series' formatted values. Each series is formatted by its own axis's
 * formatter, so a dual-axis tooltip and table read a currency beside a percent.
 * `categories` are the band-axis labels, so a time axis or a `formatCategory`
 * gives the tooltip and the table the same dates and labels that the axis
 * shows. The swatch takes the series' slot class or, for a raw color, an inline
 * `currentColor`.
 *
 * @internal
 */
export function chartReadout(
	categories: string[],
	metas: SeriesMeta[],
	format: (value: number, axis: ChartValueAxisId) => string,
): ChartReadout {
	return {
		categories,
		rows: metas.map((meta) => {
			const formatValue = (value: number) => format(value, meta.axis)

			return {
				index: meta.index,
				label: meta.label,
				swatchClass: textClass(meta.paint) ?? '',
				swatchColor: rawColor(meta.paint),
				swatch: meta.swatch,
				values: meta.values.map((value) => readoutCell(value, formatValue)),
			}
		}),
	}
}

/**
 * The data indices whose raw category sits in `selected`, compared as text, or
 * `null` when nothing is selected. A category that no datum carries selects
 * nothing.
 *
 * @internal
 */
export function selectedIndices(
	categories: readonly unknown[],
	selected: readonly string[] | undefined,
): ReadonlySet<number> | null {
	if (selected === undefined || selected.length === 0) return null

	const wanted = new Set(selected)

	const indices = new Set<number>()

	categories.forEach((category, index) => {
		if (wanted.has(String(category ?? ''))) indices.add(index)
	})

	return indices
}
