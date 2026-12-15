import type { PlotPaint } from '../../../plot/color/paint'
import type { ChartItemClick, ChartPress } from '../../../plot/press'
import type { FrameSizing, FrameStep } from '../../../plot/use-plot-frame'
import { sameMembers } from '../../../utilities/same-elements'
import { toLegendItem } from '../engine/chart-cartesian/series'
import { MARK_GAP } from '../engine/chart-constants'
import type { ChartAspectRatio } from '../engine/chart-frame/sizing'
import { chartFrameSizing } from '../engine/chart-frame/sizing'
import type { ChartLegendItem } from '../engine/chart-legend/legend'
import { readoutCell, readoutRow } from '../engine/chart-series'
import type { ChartReadout } from '../engine/types'
import type { ChartSectorLabelOptions } from './sector-chart'

/**
 * The default ratio of a pie or a donut with a side legend and no callouts.
 * The figure holds it, and the pie and the legend share its box, as a
 * cartesian chart and its legend do.
 */
const SIDE_LEGEND_ASPECT_RATIO: ChartAspectRatio = '16/9'

/**
 * The default ratio of a pie with a side legend ({@link SIDE_LEGEND_ASPECT_RATIO}),
 * or `undefined` for its own fit. Callouts keep the fit to their own content,
 * because their columns need the width.
 *
 * @param aside - The legend is a side panel.
 * @param callouts - The pie draws callouts.
 * @internal
 */
export function sideLegendRatio(aside: boolean, callouts: boolean): ChartAspectRatio | undefined {
	return aside && !callouts ? SIDE_LEGEND_ASPECT_RATIO : undefined
}

/** Defaults both label switches off. @internal */
export function resolveLabels(
	labels: ChartSectorLabelOptions | undefined,
): Required<ChartSectorLabelOptions> {
	return { segment: labels?.segment ?? false, callouts: labels?.callouts ?? false }
}

/**
 * The public `onCategoryClick` resolved to the marks' index-based contract:
 * a slice's data index names it through the data-aligned label list.
 *
 * @internal
 */
export function sliceActivation(
	onCategoryClick: ChartItemClick | undefined,
	sliceLabels: string[],
): ((index: number, press: ChartPress) => void) | undefined {
	return (
		onCategoryClick && ((index, press) => onCategoryClick(sliceLabels[index] ?? '', index, press))
	)
}

/**
 * The hole of a donut, for its `ChartHole`. The anchor centers the content on
 * the hole rather than the plot box. Callouts shift the pie center off
 * `frameWidth / 2` to balance the two label columns, so the content follows
 * `center` into the hole. Before the frame is measured, a pie with no
 * callouts centers in the box, and a pie with `callouts` has no anchor yet.
 * The radius keeps the gap of the slices clear of the ring.
 *
 * @internal
 */
export function donutHole(
	center: { x: number; y: number },
	innerRadius: number,
	frameWidth: number,
	frameHeight: number,
	callouts: boolean,
): { anchor: { left: string; top: string } | null; radius: number | null } {
	if (frameWidth === 0 || frameHeight === 0) {
		return { anchor: callouts ? null : { left: '50%', top: '50%' }, radius: null }
	}

	return {
		anchor: {
			left: `${(center.x / frameWidth) * 100}%`,
			top: `${(center.y / frameHeight) * 100}%`,
		},
		radius: innerRadius - MARK_GAP,
	}
}

/**
 * The pie frame's sizing policy: an explicit `height` or `aspectRatio` always
 * wins, resolved the same way every cartesian chart does. Left at both
 * defaults, the frame instead fits its height to the pie's own footprint:
 * twice the width-bound radius plus the vertical margin. The callout labels
 * take their margins in a `wide` step, so they never leave an empty band the
 * aspect ratio didn't need, and a narrow pie fills its box. The box holds that
 * height through CSS from the width alone, so the pie draws inside it: the
 * tight callout fit can widen the pie only as far as the box allows. The fit is
 * a preference: a parent of definite height caps the box, and the pie takes the
 * radius that the capped box allows.
 *
 * @internal
 */
export function sectorFrameSizing(
	height: number | undefined,
	aspectRatio: ChartAspectRatio | undefined,
	hMargin: number,
	vMargin: number,
	wide?: FrameStep,
): FrameSizing {
	if (height !== undefined || aspectRatio !== undefined) {
		return chartFrameSizing(height, aspectRatio ?? 1)
	}

	return { mode: 'content', hMargin, vMargin, cap: true, ...(wide && { wide }) }
}

/**
 * The held selection narrowed to the rows that draw a slice, or `null` with no
 * selection.
 *
 * @internal
 */
export function drawnSelection(
	selected: ReadonlySet<number> | null,
	drawn: ReadonlySet<number>,
): ReadonlySet<number> | null {
	return selected && new Set([...selected].filter((index) => drawn.has(index)))
}

/**
 * Whether two held selections hold the same slices. Two `null` selections are
 * the same, and `null` differs from each set.
 *
 * @internal
 */
export function sameSelection(
	a: ReadonlySet<number> | null,
	b: ReadonlySet<number> | null,
): boolean {
	return a === b || (a !== null && b !== null && sameMembers(a, b))
}

/**
 * Each row's `0..1` share of the positive whole, indexed like `values`, or
 * `null` for a row that takes no slice (a missing, non-finite, non-positive, or
 * toggled-off value). The callouts, the legend panel, and the readout all read it, so they
 * agree on each percent.
 *
 * @internal
 */
export function sliceShares(values: (number | null)[]): (number | null)[] {
	const total = values.reduce<number>((sum, value) => sum + (sliced(value) ? value : 0), 0)

	return values.map((value) => (sliced(value) && total > 0 ? value / total : null))
}

/** Whether a value takes a slice: a finite value above zero, as `pieSlices` reads it. */
function sliced(value: number | null): value is number {
	return value !== null && Number.isFinite(value) && value > 0
}

/**
 * The values behind the slices for the tooltip and table. A slice's cell
 * trails its value with its share, for example `30 (50%)`, so the share reads
 * with no segment label or callout. A row with no slice reads its value alone.
 *
 * @internal
 */
export function sectorReadout(
	labels: string[],
	paints: PlotPaint[],
	valueLabel: string,
	values: (number | null)[],
	shares: (number | null)[],
	format: { value: (value: number) => string; percent: (share: number) => string },
): ChartReadout {
	const cells = values.map((value, index) => {
		const cell = readoutCell(value, format.value)

		const share = shares[index]

		return share == null ? cell : `${cell} (${format.percent(share)})`
	})

	return {
		categories: labels,
		rows: [readoutRow(valueLabel, cells, paints)],
	}
}

/**
 * The texts that the share of a slice in a side panel can show as slices
 * toggle. A toggle off grows the share of each slice that stays, from its share
 * of the whole up to the whole. With tabular figures, no share is wider than the
 * widest of these texts. A legend that is not a side panel shows no share, so
 * it gets no texts. Each text has its own shape of digits.
 *
 * @param values - The value of each slice, toggled off or not.
 * @internal
 */
export function sectorDetailRoom(
	values: (number | null)[],
	panel: boolean,
	percent: (share: number) => string,
): string[] | undefined {
	if (!panel) return undefined

	const texts = sliceShares(values).flatMap((share) => (share === null ? [] : [percent(share)]))

	// Tabular figures give each digit one width, so texts of one shape, such as
	// `25%` and `33%`, have one width. One text of each shape holds the room.
	const byShape = new Map([...texts, percent(1)].map((text) => [text.replace(/\d/g, '0'), text]))

	return [...byShape.values()]
}

/**
 * The legend entries, one per row of data. A side panel's entries also carry
 * the slice's live share, re-shared over the surviving whole as slices toggle.
 * The share reads as an em-dash while a slice is off or takes no slice.
 *
 * @internal
 */
export function sectorLegendItems(
	labels: string[],
	paints: PlotPaint[],
	shares: (number | null)[],
	panel: boolean,
	percent: (share: number) => string,
): ChartLegendItem[] {
	return paints.map((paint, index) => ({
		...toLegendItem({ index, label: labels[index] ?? '', paint, swatch: 'rect' }),
		detail: panel ? readoutCell(shares[index], percent) : undefined,
	}))
}
