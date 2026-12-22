import type { CSSProperties } from 'react'
import type { ContentReserve } from '../../../../plot/plot-box'
import { contentHeight } from '../../../../plot/plot-box'
import { SPARK_WIDTH } from '../../../../plot/tier'
import type { FrameReserve } from '../../../../plot/use-plot-frame'
import { clientWidthFrom } from '../../../../utilities/client-width-from'
import { once } from '../../../../utilities/once'
import type { ChartTextStyle } from '../chart-text-width'
import { tableTextAdvance } from '../chart-text-width'
import { CHART_LEGEND_ROW_HEIGHT } from '../chart-tier'
import type { LegendRowsAt } from '../use-chart-frame-sizing'
import type { LegendColumnRange, LegendRange } from './fit'
import { LEGEND_MAX_COLUMNS, legendColumnRanges, legendRanges, packLegendRow } from './fit'
import type { ChartLegendItem } from './legend'

/**
 * The height of `rows` rows of switches, with the row gap of a coarse pointer
 * between them (`LEGEND_TOUCH_ROWS`). Until the first fit, a capped row
 * clips to it. The server paint thus has the height that the fit keeps. The
 * value reads the gap on the element that declares it, so declare it on the
 * row.
 *
 * @param rows - A count, or a CSS value that gives one.
 * @internal
 */
function rowsHeight(rows: number | string): string {
	return `calc(${rows} * ${CHART_LEGEND_ROW_HEIGHT}px + (${rows} - 1) * var(--touch-target-gap-y, 0px))`
}

/**
 * The look of the name of a series switch, for the table of text widths: the
 * `text-sm` of the name, in the `font-semibold` of its button, with the
 * proportional figures of the font. @internal
 */
const LEGEND_LABEL_STYLE: ChartTextStyle = {
	className: 'text-sm font-semibold proportional-nums',
	face: 'sm-semibold-proportional',
}

/**
 * The width of a series switch less its name, by its swatch: the inline
 * padding of a `sm` button (7 px on each side), the gap of the button (4 px),
 * and the swatch at the `sm` step (an 8 px square, or a 10 px line). The button
 * and its name each set the `sm` step, so the density of the page does not
 * change the width. @internal
 */
const ENTRY_CHROME = { rect: 26, line: 28 } as const

/**
 * The look of the readout of a switch, for the table of text widths: the
 * `text-sm` of `ChartLegendDetail`, in the `font-semibold` of its
 * button, with tabular figures. @internal
 */
const LEGEND_DETAIL_STYLE: ChartTextStyle = {
	className: 'text-sm font-semibold tabular-nums',
	face: 'sm-semibold',
}

/** The gap between the name of a switch and its readout: the gap of a `sm` button. @internal */
const DETAIL_GAP = 4

/**
 * The widest name of a `beside` switch below `@sm`, where the panel is a row
 * under the plot ({@link NAME_MAX_WIDTH}). A cap in px keeps the width of a
 * switch the same at each width of the chart, so the server cuts the row as a
 * band. @internal
 */
const BESIDE_ROW_NAME_MAX = 128

/**
 * The most series switches that the server cuts before the measure. The
 * ranges of the cut start at the sum of each run of switches, so their cost
 * grows with the cube of the count. A longer legend clips to its rows, with no
 * cut, until the first fit. @internal
 */
const SERVER_CUT_MAX_ENTRIES = 64

/**
 * The width of a box of text from the table of text widths. The layout of the
 * browser takes the width of a text up to the next 1/64 px, so the width does
 * too. The table sums its advances in floating point. Thus a sum that is a
 * whole count of units can be a little over it, and stays that count.
 */
function tableBoxWidth(advance: number): number {
	return Math.ceil(advance * 64 - 1e-6) / 64
}

/**
 * The width of the readout of a switch. The readout holds the widest of
 * `texts` (`ChartLegendDetail`).
 *
 * @returns The width, or `null` when the table cannot give the extent of a text.
 */
function detailWidth(texts: readonly string[]): number | null {
	let widest = 0

	for (const text of texts) {
		const advance = tableTextAdvance(text, LEGEND_DETAIL_STYLE)

		if (advance === null) return null

		widest = Math.max(widest, tableBoxWidth(advance))
	}

	return widest
}

/** The widths of a series switch from the table of text widths ({@link switchWidths}). @internal */
type SwitchWidths = {
	/** The width of the switch less its name: its chrome, and its readout with the gap before it. */
	base: number
	/** The width of the whole name. */
	name: number
	/** The width of the readout, or `0` for a switch with none. */
	share: number
}

/**
 * The widths of each series switch, from the table of text widths, so the
 * server can lay out the legend before the measure.
 *
 * @param detailRoom - The texts whose width each readout holds.
 * @returns The widths, or `null` when the table cannot give the extent of a
 * text, or the legend has more than {@link SERVER_CUT_MAX_ENTRIES} switches.
 * @internal
 */
function switchWidths(
	items: readonly ChartLegendItem[],
	detailRoom: readonly string[] = [],
): SwitchWidths[] | null {
	if (items.length > SERVER_CUT_MAX_ENTRIES) return null

	const widths: SwitchWidths[] = []

	for (const item of items) {
		const name = tableTextAdvance(item.label, LEGEND_LABEL_STYLE)

		const share = item.detail === undefined ? 0 : detailWidth([item.detail, ...detailRoom])

		if (name === null || share === null) return null

		const readout = item.detail === undefined ? 0 : DETAIL_GAP + share

		widths.push({ base: ENTRY_CHROME[item.swatch] + readout, name: tableBoxWidth(name), share })
	}

	return widths
}

/**
 * The rows that a stacked legend takes at each width of the chart, before the
 * measure. It packs the switches at the widths of the table, as the first cut
 * does ({@link legendBeforeFit}). A legend with more switches than the server
 * cuts fills its cap. Where the table does not know a name, the legend counts
 * as one row, the row that the frame keeps for each legend.
 *
 * @param items - The series switches in render order, or `null` for no legend.
 * @param detailRoom - The texts whose width each readout holds.
 * @internal
 */
export function stackedLegendRows(
	items: readonly ChartLegendItem[] | null,
	detailRoom?: readonly string[],
): LegendRowsAt {
	const switches = once(() => switchWidths(items ?? [], detailRoom))

	return (width, cap) => {
		if (items !== null && items.length > SERVER_CUT_MAX_ENTRIES) return cap

		const widths = switches()?.map(({ base, name }) => base + name) ?? []

		const last = packLegendRow(widths, width).at(-1)

		return last === undefined ? 1 : Math.min(cap, last.row + 1)
	}
}

/** The look of a capped legend before its first fit ({@link legendBeforeFit}). @internal */
export type LegendBeforeFit = {
	/** The value of the `data-legend-range` attribute of the row. */
	id: string
	/** The style of the row, which clips it to its rows. */
	style: CSSProperties
	/** The rules that give the row its rows and its cut at the width of the chart. */
	rules: string
	/** The rules cut the row, so the row shows the `+N` chip before the fit. */
	cut: boolean
}

/** The inputs of {@link legendBeforeFit}. @internal */
type LegendBeforeFitInput = {
	/** The value of the `data-legend-range` attribute of the row. */
	id: string
	/** The series switches in render order. */
	items: readonly ChartLegendItem[]
	/** The texts whose width each readout holds. */
	detailRoom?: readonly string[]
	/** The row cap of the band, or `undefined` for a band with no cap. */
	rows: number | undefined
	/** The width of the chart from which the band takes two rows, before the measure. */
	legendWidth: number | undefined
	/** The band is the row of a `beside` panel, which wraps under the plot below `@sm`. */
	beside: boolean
	/** The fit has run. */
	fitted: boolean
	/** The text of the chip for a count of hidden switches. */
	more: (hidden: number) => string
}

/**
 * The look of a capped legend before its first fit. A container query gives the
 * row its rows and its cut at the width of the chart ({@link legendRangeRules}).
 * Before the measure, the frame gives the width from which the row takes two
 * rows. Else the row keeps its cap. The row clips to its rows, so a switch
 * that the table of text widths does not know cannot add a row. The rules of
 * the row of a `beside` panel hold only below `@sm`, where the panel is a row.
 * From `@sm`, the panel is a column, and takes the rules of its grid
 * ({@link columnRangeRules}).
 *
 * @returns The attribute of the row, its style, its rules, and whether the
 * rules cut it, or `null` for a band with no cap, or after the fit.
 * @internal
 */
export function legendBeforeFit({
	id,
	items,
	detailRoom,
	rows,
	legendWidth,
	beside,
	fitted,
	more,
}: LegendBeforeFitInput): LegendBeforeFit | null {
	if (rows === undefined || fitted) return null

	const switches = switchWidths(items, detailRoom)

	// A name truncates to its cap in the row of a `beside` panel.
	const nameMax = beside ? BESIDE_ROW_NAME_MAX : Number.POSITIVE_INFINITY

	const widths = switches?.map(({ base, name }) => base + Math.min(name, nameMax)) ?? null

	// The row of a `beside` panel keeps its cap at each width.
	const twoRowsFrom = beside || legendWidth === undefined ? undefined : clientWidthFrom(legendWidth)

	const ranges = legendRanges(
		widths,
		items.length,
		(width) => (twoRowsFrom !== undefined && width >= twoRowsFrom ? 2 : rows),
		twoRowsFrom === undefined ? [] : [twoRowsFrom],
	)

	const rules = legendRangeRules(id, ranges, items.length, widths !== null, more)

	const columns = beside && switches ? columnWidths(switches) : null

	return {
		id,
		style: { '--legend-wrap-height': rowsHeight(`var(--legend-rows, ${rows})`) } as CSSProperties,
		rules: beside
			? `@container chart (width < ${PANEL_FROM}){${rules}}${columns ? columnRangeRules(id, items.length, columns, more) : ''}`
			: rules,
		cut: widths !== null,
	}
}

/**
 * The rules that show the first `shown` of the `count` switches of `row`, and
 * show the `+N` chip with its text, or hide the chip when every switch shows.
 *
 * @param more - The text of the chip for a count of hidden switches.
 * @internal
 */
function cutRules(
	row: string,
	shown: number,
	count: number,
	more: (hidden: number) => string,
): string {
	const chip = `${row}>[data-slot="chart-legend-more"]`

	if (shown >= count) return `${chip}{display:none}`

	return `${row}>[data-slot="chart-legend-item"]:nth-child(n+${shown + 1}){display:none}${chip}{display:inline-flex;--legend-more:${JSON.stringify(more(count - shown))}}`
}

/**
 * The rules that give a stacked legend its rows and its cut at the width of
 * the chart, until the first fit ({@link legendRanges}). Each range sets the
 * rows that the row clips to. Where the switches are known (`cut`), it also
 * hides the switches past the cut, and gives the `+N` chip its text, or hides
 * the chip when every switch shows.
 *
 * @param id - The value of the `data-legend-range` attribute of the row.
 * @param more - The text of the chip for a count of hidden switches.
 * @internal
 */
function legendRangeRules(
	id: string,
	ranges: readonly LegendRange[],
	count: number,
	cut: boolean,
	more: (hidden: number) => string,
): string {
	const row = `[data-legend-range="${id}"]`

	return ranges
		.map((range, index) => {
			const next = ranges[index + 1]

			const query = [
				range.from > 0 && `(width >= ${range.from}px)`,
				next && `(width < ${next.from}px)`,
			]
				.filter(Boolean)
				.join(' and ')

			const body = `${row}{--legend-rows:${range.rows}}${cut ? cutRules(row, range.shown, count, more) : ''}`

			return query ? `@container chart ${query}{${body}}` : body
		})
		.join('')
}

/** The width of the chart from which the side panel of a pie is a column beside the plot: `@sm`. @internal */
const PANEL_FROM = '24rem'

/** The gap between the plot and the side panel of a pie (`gap-2` of the chart body). @internal */
const PLOT_GAP = 8

/**
 * The widths that cap the side panel of a pie from `@sm`. A name gets no wider
 * than `16rem` or 40% of the chart. The share after it holds its own room, so a
 * share does not take the width of a name. The panel leaves the plot the spark
 * width ({@link SPARK_WIDTH}) and the gap of the row ({@link PLOT_GAP}) at a
 * root font size of 16px. The gap grows with the root font size, so the plot
 * can be some px narrower than the spark width. The spark tier reads the box
 * that the plot and the panel share, so the plot does not strip to a
 * sparkline. Each cap is a function of the container alone.
 * {@link twoColumnsFrom} reads the same values.
 */
const PANEL_MAX = { rem: 16, share: 0.4, plotRoom: SPARK_WIDTH + PLOT_GAP } as const

/** The CSS `max-width` of the side panel of a pie from `@sm` ({@link PANEL_MAX}). */
export const PANEL_MAX_WIDTH = `calc(100cqw - ${PANEL_MAX.plotRoom}px)`

/**
 * The `max-width` class of a name in the side panel of a pie: {@link PANEL_MAX}
 * from `@sm`, and {@link BESIDE_ROW_NAME_MAX} below it. Tailwind finds a class
 * only as a whole literal, so the class repeats the values.
 */
export const NAME_MAX_WIDTH = 'max-w-32 @sm:max-w-[min(16rem,40cqw)]'

/**
 * The least width of a chart whose side panel fits two columns of switches
 * `widest` wide. Without their shares, the two switches fit the cap of one
 * name, as one switch without a share column did. With the shares, they fit
 * the room that {@link PANEL_MAX_WIDTH} gives. The server and the fit read
 * the same width, so they open the second column at one width.
 *
 * @param share - The width of the share column of a switch, or `0`.
 * @returns The width, or `Infinity` when two columns never fit.
 * @internal
 */
export function twoColumnsFrom(
	widest: number,
	share: number,
	columnGap: number,
	rem: number,
): number {
	const { names, columns } = twoColumnsWidths(widest, share, columnGap)

	if (names > PANEL_MAX.rem * rem) return Number.POSITIVE_INFINITY

	return Math.max(names / PANEL_MAX.share, columns + PANEL_MAX.plotRoom)
}

/**
 * The widths that {@link twoColumnsFrom} reads: the two names with no share,
 * and the two columns with their gap.
 *
 * @internal
 */
function twoColumnsWidths(widest: number, share: number, columnGap: number) {
	return { names: 2 * (widest - share) + columnGap, columns: 2 * widest + columnGap }
}

/**
 * {@link twoColumnsFrom} as a CSS width, from the widths of the table of text
 * widths. The names and the columns scale with the root font size ({@link rem}),
 * and the room of the plot does not.
 *
 * @returns The width, or `null` when two columns never fit.
 * @internal
 */
function twoColumnsQueryWidth(widest: number, share: number): string | null {
	const { names, columns } = twoColumnsWidths(widest, share, COLUMN_GAP)

	if (names > PANEL_MAX.rem * 16) return null

	return `max(${rem(names, 2 * SWITCH_RING)} / ${PANEL_MAX.share}, ${rem(columns, 2 * SWITCH_RING)} + ${PANEL_MAX.plotRoom}px)`
}

/** The widths that open the second column of a side panel ({@link twoColumnsFrom}). @internal */
type ColumnWidths = {
	/** The width of the widest switch, with its whole name. */
	widest: number
	/** The width of the widest share. */
	share: number
}

/** The {@link ColumnWidths} of the switches of a side panel. @internal */
function columnWidths(switches: readonly SwitchWidths[]): ColumnWidths {
	return {
		widest: Math.max(0, ...switches.map(({ base, name }) => base + name)),
		share: Math.max(0, ...switches.map(({ share }) => share)),
	}
}

/** The gap between the columns of a side panel (`gap-x-3`). @internal */
const COLUMN_GAP = 12

/** The gap between the rows of switches on a coarse pointer (`LEGEND_TOUCH_ROWS`). @internal */
const TOUCH_ROW_GAP = 12

/**
 * The px of a switch, on each axis, that do not scale with the root font size.
 * The padding of a `sm` button is a step of the spacing less 1 px on each side,
 * for its ring. @internal
 */
const SWITCH_RING = 2

/**
 * A size of the legend as CSS, from its px at a root font size of 16 px. The
 * table of text widths reads that root font size. The text, the chrome, and
 * the gaps of the switches scale with the root font size. Thus the size is in
 * `rem`, less the `ring` px that do not scale ({@link SWITCH_RING}).
 *
 * @internal
 */
function rem(px: number, ring = 0): string {
	return ring === 0 ? `${px / 16}rem` : `calc(${(px + ring) / 16}rem - ${ring}px)`
}

/**
 * A CSS length that is `atOrAbove` where the CSS length `x` is at least
 * `from`, else `below`. CSS has no condition in a value, so a shortfall stands
 * in for one. The shortfall is `0px` where `x` is at least `from`. Where `x`
 * is 1/64 px (one unit of the layout) or more below `from`, it is at least
 * 15625 px. That is more than any size of a chart, and the two lengths must
 * be less.
 *
 * @internal
 */
function lengthFrom(x: string, from: string, atOrAbove: string, below: string): string {
	const shortfall = `clamp(0px, (${from} - ${x}) * 1000000, 1000000px)`

	return `max(${atOrAbove} - ${shortfall}, min(${below}, ${shortfall}))`
}

/**
 * The height of a `content` fit at the CSS width `width` (`contentHeight`).
 * From `wide.from`, the fit takes its `wide` margins, as the plot box does,
 * and the step starts at {@link clientWidthFrom} of `wide.from`.
 *
 * @internal
 */
function contentFitHeight(reserve: ContentReserve, width: string): string {
	const narrow = contentHeight(reserve, width)

	if (!reserve.wide) return narrow

	return lengthFrom(
		width,
		`${clientWidthFrom(reserve.wide.from)}px`,
		contentHeight(reserve.wide, width),
		narrow,
	)
}

/**
 * The CSS width of the widest switch of `widths` in the side panel of a pie, as
 * the ghost gives it to each column. A name truncates at its cap
 * ({@link NAME_MAX_WIDTH}). A switch that is not wider than another in its
 * chrome and in its name cannot be the widest, so it adds no term.
 *
 * @internal
 */
function widestSwitch(widths: readonly SwitchWidths[]): string {
	const switches = [...widths].sort((a, b) => b.base - a.base || b.name - a.name)

	const terms: string[] = []

	let longest = Number.NEGATIVE_INFINITY

	for (const { base, name } of switches) {
		if (name <= longest) continue

		longest = name

		terms.push(
			`${rem(base, SWITCH_RING)} + min(${rem(name)}, ${PANEL_MAX.rem}rem, ${PANEL_MAX.share * 100}cqw)`,
		)
	}

	return `max(${terms.join(', ')})`
}

/**
 * The rules that give the chart body of a pie with a `content` reserve the
 * height of its plot from `@sm`. The body is then a size container, and the
 * rules of the panel apply ({@link columnRangeRules}). The fit of the plot
 * takes its height from the width of the plot. The plot takes the width that
 * the panel leaves. Where the chart is too narrow for two columns
 * ({@link twoColumnsFrom}), the panel has the width of one column. It also has
 * that width where the fit beside a panel of one column shows every switch.
 * Else it has the width of two, also where the taller fit beside two columns
 * shows every switch in one.
 * The rules give the panel its width, so the ghost cannot make the plot
 * wider than the fit that they choose. A coarse pointer puts a gap between
 * the rows, so it shows every switch from a greater height.
 *
 * @param id - The value of the `data-legend-panel` attribute of the panel.
 * @param reserve - How the plot box reserves its height (`useChartPlotReserve`).
 * @returns The rules, or `null` when the reserve is not `content`, or when the
 * table cannot give the width of the switches ({@link switchWidths}).
 * @internal
 */
export function contentBodyRules(
	id: string,
	items: readonly ChartLegendItem[],
	reserve: FrameReserve | null,
	detailRoom: readonly string[] = [],
): string | null {
	if (reserve?.mode !== 'content') return null

	const switches = switchWidths(items, detailRoom)

	if (switches === null) return null

	const widest = widestSwitch(switches)

	const room = `100cqw - ${PANEL_MAX.plotRoom}px`

	const fit = (panel: string) =>
		`calc(${contentFitHeight(reserve, `(100cqw - var(${panel}) - ${rem(PLOT_GAP)})`)})`

	const vars = [
		`--legend-one-panel:min(${widest}, ${room})`,
		`--legend-two-panel:min(2 * ${widest} + ${rem(COLUMN_GAP)}, ${room})`,
		`--legend-one-fit:${fit('--legend-one-panel')}`,
		`--legend-two-fit:${fit('--legend-two-panel')}`,
	].join(';')

	const body = `[data-slot="chart-body"]:has(>[data-legend-panel="${id}"])`

	const panel = `[data-legend-panel="${id}"]`

	const oneColumn = `${body}{height:var(--legend-one-fit)}${panel}{width:var(--legend-one-panel)}`

	const twoColumns = (gap: number) => {
		const all = rangeHeight({
			from: items.length * CHART_LEGEND_ROW_HEIGHT + (items.length - 1) * gap,
			fit: items.length,
		})

		const pick = (one: string, two: string) => lengthFrom('var(--legend-one-fit)', all, one, two)

		return `${body}{height:${pick('var(--legend-one-fit)', 'var(--legend-two-fit)')}}${panel}{width:${pick('var(--legend-one-panel)', 'var(--legend-two-panel)')}}`
	}

	const columns = columnWidths(switches)

	const from = twoColumnsQueryWidth(columns.widest, columns.share)

	const sizes = from
		? `${oneColumn}@container chart (width >= ${from}){${twoColumns(0)}@media (pointer: coarse){${twoColumns(TOUCH_ROW_GAP)}}}`
		: oneColumn

	return `@container chart (width >= ${PANEL_FROM}){${body}{container:chart-body/size;flex:0 1 auto;${vars}}${sizes}}`
}

/**
 * The height `from` of a range of rows ({@link legendColumnRanges}) as CSS, by
 * the count of rows that it holds ({@link rem}).
 *
 * @internal
 */
function rangeHeight({ from, fit }: Pick<LegendColumnRange, 'from' | 'fit'>): string {
	return rem(from, fit * SWITCH_RING)
}

/**
 * The rules that give the side panel of a pie its grid from `@sm`, until the
 * first fit. From `@sm`, the chart body is a size container where the frame
 * sets its height (a ratio, a fill, or a fixed height), so a container query
 * applies the grid of the height of the panel ({@link
 * legendColumnRanges}). A query on the width of the chart opens the second
 * column ({@link twoColumnsFrom}). Each range sets the rows of the switches
 * and of the ghost, which gives the panel its width where the body does not
 * ({@link contentBodyRules}), and cuts the switches ({@link cutRules}). A coarse pointer puts a gap between the rows, so its
 * ranges come after, under a media query.
 *
 * @param id - The value of the `data-legend-range` attribute of the column,
 * and of the `data-legend-ghost` attribute of its ghost.
 * @internal
 */
function columnRangeRules(
	id: string,
	count: number,
	{ widest, share }: ColumnWidths,
	more: (hidden: number) => string,
): string {
	const row = `[data-legend-range="${id}"]`

	const from = twoColumnsQueryWidth(widest, share)

	const widths =
		from === null
			? [{ query: '', columns: 1 }]
			: [
					{ query: ` and (width < ${from})`, columns: 1 },
					{ query: ` and (width >= ${from})`, columns: LEGEND_MAX_COLUMNS },
				]

	const grids = (gap: number) =>
		widths
			.map(({ query, columns }) => {
				const ranges = legendColumnRanges(count, CHART_LEGEND_ROW_HEIGHT, gap, columns)

				const body = ranges
					.map((range, index) => {
						const next = ranges[index + 1]

						const height = [
							`(height >= ${rangeHeight(range)})`,
							next && `(height < ${rangeHeight(next)})`,
						]
							.filter(Boolean)
							.join(' and ')

						return `@container chart-body ${height}{[data-legend-ghost="${id}"]{--legend-ghost-rows:${Math.ceil(count / range.columns)}}${row}{--legend-column-rows:${range.rows}}${cutRules(row, range.shown, count, more)}}`
					})
					.join('')

				return `@container chart (width >= ${PANEL_FROM})${query}{${body}}`
			})
			.join('')

	return `${grids(0)}@media (pointer: coarse){${grids(TOUCH_ROW_GAP)}}`
}
