// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { ChartAxisTick } from '../../modules/chart/engine/chart-axes/axis'
import {
	type CartesianDrawing,
	type CartesianSource,
	tableDrawing,
} from '../../modules/chart/engine/chart-cartesian/drawing'
import {
	BAND_LABEL_HEIGHT,
	FLOOR_LABEL_PAD,
	GUTTER_GAP,
	LABEL_CHAR_WIDTH,
	LEGIBLE_CHARS,
	TICK_CHAR_WIDTH,
} from '../../modules/chart/engine/chart-constants'
import {
	type HeatmapGrid,
	type HeatmapText,
	heatmapPlane,
} from '../../modules/chart/engine/chart-geometry/heatmap'
import {
	type ChartLabelAxes,
	type ChartLabelKind,
	oneAxisOrder,
} from '../../modules/chart/engine/chart-label-fit'
import type { ChartOrientation } from '../../modules/chart/engine/chart-orientation'
import { TICK_TEXT_STYLE, tableTextWidth } from '../../modules/chart/engine/chart-text-width'
import { chartPolicy, SPARK_WIDTH } from '../../modules/chart/engine/chart-tier'
import {
	scatterDrawing,
	scatterMetas,
} from '../../modules/chart/scatter-chart/scatter-chart-layout'
import { FLOAT } from '../helpers/geometry/tolerance'

/**
 * A sweep of the drawing of a chart across each whole px of width,
 * as the prepaint reads it. At each width, no label is clipped by the frame
 * or overlaps its neighbor, a name draws whole or cut to a legible prefix,
 * and more room never moves the labels to a layout later in the order.
 */

/** The widest frame of the sweep. */
const SWEEP_MAX = 1200

/** The height of a box at a width: the 16:9 ratio of a chart by default. */
const heightAt = (width: number) => Math.round((width * 9) / 16)

/** The boxes of a sweep: the ratio, a tall box, and a short box. */
const BOXES: [string, (width: number) => number][] = [
	['the ratio', heightAt],
	['a tall', () => 480],
	['a short', () => 120],
]

/** The widths of the tick text, as the table gives them. */
const tickWidth = tableTextWidth(TICK_TEXT_STYLE, TICK_CHAR_WIDTH).width

const MONTHS = [
	'January',
	'February',
	'March',
	'April',
	'May',
	'June',
	'July',
	'August',
	'September',
	'October',
	'November',
	'December',
]

const DAY_MS = 86_400_000

const DAY_FORMAT = new Intl.DateTimeFormat('en-US', {
	month: 'short',
	day: 'numeric',
	year: 'numeric',
	timeZone: 'UTC',
})

const DAYS = Array.from({ length: 60 }, (_, index) => Date.UTC(2026, 2, 1) + index * DAY_MS)

/** A data set of the sweep: its category labels, their kind, and the row instants of a time axis. */
type Data = {
	name: string
	categories: string[]
	kind: ChartLabelKind
	times?: number[]
}

const DATA: Data[] = [
	{
		name: 'regions',
		categories: ['Northeast', 'Southeast', 'Midwest', 'Southwest', 'Mountain', 'Pacific'],
		kind: 'names',
	},
	{ name: 'months', categories: MONTHS, kind: 'names' },
	{
		name: 'dates',
		// A time axis writes its category labels as its readout does.
		categories: DAYS.map((day) => DAY_FORMAT.format(day)),
		kind: 'ordered',
		times: DAYS,
	},
	{
		name: 'years',
		categories: Array.from({ length: 24 }, (_, index) => String(2001 + index)),
		kind: 'ordered',
	},
	{
		// Wide ordered labels, whose edge labels pass the frame where they center.
		name: 'amounts',
		categories: Array.from({ length: 24 }, (_, index) =>
			((index + 1) * 125_000).toLocaleString('en-US'),
		),
		kind: 'ordered',
	},
]

/** The source of a bar chart of one series over `data`, with values in the thousands. */
function source(data: Data, orientation: ChartOrientation): CartesianSource {
	const values = data.categories.map((_, index) => 12_000 + ((index * 7919) % 50) * 1000)

	return {
		input: {
			zeroBaseline: true,
			categories: data.categories,
			bandKind: data.kind,
			times: data.times,
			locale: 'en-US',
			timeZone: 'UTC',
			count: data.categories.length,
			visibleValues: [{ values, axis: 'y', index: 0 }],
		},
		orientation,
		draw: true,
		axes: {},
		priority: undefined,
		plotted: [],
		zeroRule: true,
		valueAxes: (policy) => ({
			value: {
				domainValues: values,
				format: (value) =>
					policy.compactFormat ? `${Math.round(value / 1000)}K` : value.toLocaleString('en-US'),
			},
		}),
		room: () => ({}),
	}
}

/** The drawing at a width, at the height of the box at that width. */
function drawingAt(
	chart: CartesianSource,
	width: number,
	boxHeight: (width: number) => number,
): CartesianDrawing {
	const height = boxHeight(width)

	return tableDrawing(chart, { width, height, policy: chartPolicy(width, height) })
}

/** The span, in px, of a label along an axis of labels in a row. */
function rowSpan(tick: ChartAxisTick): [number, number] {
	const width = tickWidth(tick.label)

	if (tick.anchor === 'start') return [tick.at, tick.at + width]

	if (tick.anchor === 'end') return [tick.at - width, tick.at]

	return [tick.at - width / 2, tick.at + width / 2]
}

/** The problems of a row of labels along an axis of `length` px: a clip or an overlap. */
function rowProblems(ticks: readonly ChartAxisTick[], length: number): string[] {
	const spans = ticks.filter((tick) => tick.label !== '').map(rowSpan)

	return spans.flatMap(([start, end], index) => {
		const problems = start < -FLOAT || end > length + FLOAT ? [`clips at ${start}..${end}`] : []

		const next = spans[index + 1]

		return next && next[0] < end - FLOAT
			? [...problems, `overlaps at ${end} > ${next[0]}`]
			: problems
	})
}

/** The problems of a column of labels in a gutter that ends at `edge`: a clip or an overlap. */
function columnProblems(ticks: readonly ChartAxisTick[], edge: number, room: number): string[] {
	return ticks.flatMap((tick, index) => {
		const width = tableTextWidth(TICK_TEXT_STYLE, LABEL_CHAR_WIDTH).width(tick.label)

		const problems = edge - width < 0 || width > room ? [`clips ${tick.label}`] : []

		const next = ticks[index + 1]

		return next && next.at - tick.at < BAND_LABEL_HEIGHT - FLOAT
			? [...problems, `overlaps ${tick.label}`]
			: problems
	})
}

/** The count of the characters of a cut name before its ellipsis, less the spaces. */
const keptChars = (text: string) => [...text.slice(0, -1).replace(/\s/g, '')].length

/** The problems of the names of an axis: a thinned axis, or a cut that a reader cannot use. */
function nameProblems(drawn: readonly string[], names: readonly string[]): string[] {
	if (drawn.length === 0) return []

	if (drawn.length !== names.length) return [`thins to ${drawn.length} of ${names.length}`]

	const cuts = drawn.flatMap((label, index) => {
		const name = names[index] ?? ''

		if (label === name) return []

		const prefix = label.endsWith('…') && name.startsWith(label.slice(0, -1))

		return prefix && keptChars(label) >= LEGIBLE_CHARS ? [] : [`cuts ${name} to ${label}`]
	})

	return new Set(drawn).size === drawn.length ? cuts : [...cuts, 'repeats a cut']
}

/** The problems of the ordered labels of an axis: a cut label, as an ordered axis thins and never cuts. */
function orderedProblems(drawn: readonly string[]): string[] {
	return drawn.filter((label) => label.endsWith('…')).map((label) => `cuts to ${label}`)
}

/** The layout of the labels of a drawing: the axes that show labels. */
function labeledAxes(drawing: CartesianDrawing): Labeled {
	return labeledPair({ x: drawing.bandTicks.length > 0, y: drawing.valueAxisLabels.y })
}

/** The axes that show labels, or `'none'` where no axis shows labels. */
type Labeled = ChartLabelAxes | 'none'

/** The layout of the labels of a pair of axes that each show labels or not. */
function labeledPair({ x, y }: { x: boolean; y: boolean }): Labeled {
	if (x && y) return 'both'

	if (x || y) return x ? 'x' : 'y'

	return 'none'
}

/** The rank of a layout in `order`. A drawing with no labels comes after each layout. */
function findRank(order: readonly ChartLabelAxes[], labeled: Labeled): number {
	return labeled === 'none' ? order.length : order.indexOf(labeled)
}

/** Each problem of the drawing at a width. */
function problemsAt(chart: CartesianSource, data: Data, drawing: CartesianDrawing): string[] {
	const { plot, width } = drawing

	const band = drawing.bandTicks

	const value = drawing.valueAxisLabels.y ? drawing.valueTicks : []

	if (chart.orientation === 'vertical') {
		return [
			...rowProblems(band, width),
			...value.flatMap((tick) =>
				tickWidth(tick.label) > plot.x - GUTTER_GAP ? [`clips ${tick.label}`] : [],
			),
			...(data.kind === 'names'
				? nameProblems(
						band.map((tick) => tick.label),
						data.categories,
					)
				: orderedProblems(band.map((tick) => tick.label))),
		]
	}

	// A value axis with no labels gives its row to the plot.
	const emptyRow = !drawing.valueAxisLabels.y && plot.y + plot.height < drawing.height

	return [
		...columnProblems(band, plot.x - GUTTER_GAP, plot.x - GUTTER_GAP),
		...rowProblems(value, width),
		...(emptyRow ? ['keeps an empty value row'] : []),
		...(data.kind === 'names'
			? nameProblems(
					band.map((tick) => tick.label),
					data.categories,
				)
			: []),
	]
}

describe.each<ChartOrientation>(['vertical', 'horizontal'])('%s label sweep', (orientation) => {
	it.each(
		DATA.flatMap((data) =>
			BOXES.map(([box, boxHeight]) => [data.name, box, data, boxHeight] as const),
		),
	)('draws usable %s labels at each width of %s box', (_, _box, data, boxHeight) => {
		const chart = source(data, orientation)

		const problems: string[] = []

		let rank = Number.POSITIVE_INFINITY

		for (let width = SPARK_WIDTH; width <= SWEEP_MAX; width++) {
			const drawing = drawingAt(chart, width, boxHeight)

			for (const problem of problemsAt(chart, data, drawing))
				problems.push(`${width}px: ${problem}`)

			// A row of labels takes height, and a gutter takes width.
			const sides =
				orientation === 'horizontal'
					? { x: width, y: drawing.height }
					: { x: drawing.height, y: width }

			const order = [
				'both' as const,
				...oneAxisOrder({ kinds: { x: data.kind, y: 'ordered' }, sides }),
			]

			const at = findRank(order, labeledAxes(drawing))

			if (at > rank) problems.push(`${width}px: moves back to ${labeledAxes(drawing)}`)

			rank = Math.min(rank, at)
		}

		expect(problems.slice(0, 12)).toEqual([])
	})
})

describe('point chart label sweep', () => {
	// Spend against revenue: thousands on x, tens of thousands on y.
	const points = Array.from({ length: 40 }, (_, index) => ({
		spend: 1000 + ((index * 7919) % 97) * 530,
		revenue: 12_000 + ((index * 104_729) % 89) * 4100,
	}))

	const chart = {
		visible: scatterMetas(points, [{ xKey: 'spend', yKey: 'revenue', yName: 'Revenue' }]),
		draw: true,
		axes: {},
		formatValue: undefined,
		locale: 'en-US',
	}

	it.each([
		['the ratio', heightAt],
		['a tall', () => 320],
		['a short', () => 120],
	])('draws usable labels at each width of %s box', (_, boxHeight) => {
		const problems: string[] = []

		let rank = Number.POSITIVE_INFINITY

		for (let width = SPARK_WIDTH; width <= SWEEP_MAX; width++) {
			const height = boxHeight(width)

			const drawing = scatterDrawing(chart, { width, height, policy: chartPolicy(width, height) })

			const x = drawing.labels.x ? drawing.xTicks : []

			const y = drawing.labels.y ? drawing.yTicks : []

			const clipped = y.filter((tick) => tickWidth(tick.label) > drawing.plot.x - GUTTER_GAP)

			for (const problem of [
				...rowProblems(x, width),
				...clipped.map((tick) => `clips ${tick.label}`),
			]) {
				problems.push(`${width}px: ${problem}`)
			}

			// A row of labels takes height, and a gutter takes width.
			const order = [
				'both' as const,
				...oneAxisOrder({ kinds: { x: 'ordered', y: 'ordered' }, sides: { x: height, y: width } }),
			]

			const labeled = labeledPair(drawing.labels)

			const at = findRank(order, labeled)

			if (at > rank) problems.push(`${width}px: moves back to ${labeled}`)

			rank = Math.min(rank, at)
		}

		expect(problems.slice(0, 12)).toEqual([])
	})
})

describe('heatmap label sweep', () => {
	const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

	const HOUR_FORMAT = new Intl.DateTimeFormat('en-US', { hour: 'numeric', timeZone: 'UTC' })

	const hours = Array.from({ length: 24 }, (_, hour) => hour)

	const REGIONS = [
		'North America',
		'South America',
		'Europe',
		'Middle East',
		'Africa',
		'Asia Pacific',
	]

	const GRIDS: [string, HeatmapGrid][] = [
		[
			'hours by weekday',
			{
				columns: hours.map(String),
				rows: WEEKDAYS,
				kinds: { x: 'ordered', y: 'names' },
				values: [],
			},
		],
		[
			'formatted hours by weekday',
			{
				columns: hours.map((hour) => HOUR_FORMAT.format(Date.UTC(2026, 0, 1, hour))),
				rows: WEEKDAYS,
				kinds: { x: 'ordered', y: 'names' },
				values: [],
			},
		],
		[
			'months by region',
			{ columns: MONTHS, rows: REGIONS, kinds: { x: 'names', y: 'names' }, values: [] },
		],
	]

	const text: HeatmapText = {
		rows: tableTextWidth(TICK_TEXT_STYLE, LABEL_CHAR_WIDTH).cut,
		columns: tableTextWidth(TICK_TEXT_STYLE, TICK_CHAR_WIDTH).cut,
	}

	it.each(GRIDS)('draws usable labels at each width of %s', (_, grid) => {
		// The default ratio of a heatmap: the shape of its grid, held between 1/2 and 4.
		const ratio = Math.min(4, Math.max(1 / 2, grid.columns.length / grid.rows.length))

		const problems: string[] = []

		let rank = Number.POSITIVE_INFINITY

		for (let width = SPARK_WIDTH; width <= SWEEP_MAX; width++) {
			const height = width / ratio

			const { plot, ticks } = heatmapPlane(grid, text, { width, height, axes: true })

			const names = (axis: 'x' | 'y', labels: string[]) =>
				grid.kinds[axis] === 'names'
					? nameProblems(
							ticks[axis].map((tick) => tick.label),
							labels,
						)
					: []

			for (const problem of [
				...rowProblems(ticks.x, width),
				...columnProblems(ticks.y, plot.x - GUTTER_GAP, plot.x - GUTTER_GAP),
				...names('x', grid.columns),
				...names('y', grid.rows),
			]) {
				problems.push(`${width}px: ${problem}`)
			}

			// A row of labels takes height, and a gutter takes width.
			const order = [
				'both' as const,
				...oneAxisOrder({ kinds: grid.kinds, sides: { x: height, y: width } }),
			]

			const labeled = labeledPair({ x: ticks.x.length > 0, y: ticks.y.length > 0 })

			const at = findRank(order, labeled)

			if (at > rank) problems.push(`${width}px: moves back to ${labeled}`)

			rank = Math.min(rank, at)
		}

		expect(problems.slice(0, 12)).toEqual([])
	})
})

describe('an axis with no labels at a priority of false', () => {
	/** Each width of the sweep up to `max`, with the drawing of `chart` at that width. */
	const sweepTo = <D>(max: number, drawAt: (width: number, height: number) => D) =>
		Array.from({ length: max - SPARK_WIDTH + 1 }, (_, index) => {
			const width = SPARK_WIDTH + index

			const height = heightAt(width)

			return { width, height, drawing: drawAt(width, height) }
		})

	it.each(DATA.filter((data) => !data.times))(
		'gives the band row of a vertical chart of $name to the plot',
		(data) => {
			const chart = { ...source(data, 'vertical'), priority: false as const }

			const unlabeled = sweepTo(600, (width, height) =>
				tableDrawing(chart, { width, height, policy: chartPolicy(width, height) }),
			).filter(({ drawing }) => drawing.axes && drawing.bandTicks.length === 0)

			expect(unlabeled.length).toBeGreaterThan(0)

			for (const { height, drawing } of unlabeled) {
				expect(drawing.plot.y + drawing.plot.height).toBe(height - FLOOR_LABEL_PAD)
			}
		},
	)

	it('gives the value row of a horizontal chart to the plot', () => {
		const base = source(DATA[0] as Data, 'horizontal')

		// A long value format, so that narrow boxes find no tick count whose labels clear.
		const chart: CartesianSource = {
			...base,
			priority: false,
			valueAxes: (policy) => {
				const { value } = base.valueAxes(policy)

				return {
					value: value && {
						...value,
						format: (tick) => `${tick.toLocaleString('en-US')} US dollars a quarter`,
					},
				}
			},
		}

		const unlabeled = sweepTo(400, (width, height) =>
			tableDrawing(chart, { width, height, policy: chartPolicy(width, height) }),
		).filter(({ drawing }) => drawing.axes && !drawing.valueAxisLabels.y)

		expect(unlabeled.length).toBeGreaterThan(0)

		for (const { height, drawing } of unlabeled) {
			expect(drawing.plot.y + drawing.plot.height).toBe(height)
		}
	})

	it('shows the band labels of a horizontal chart that fit in the room of the value row', () => {
		const base = source(DATA[0] as Data, 'horizontal')

		// A long value format, so that narrow boxes find no tick count whose labels clear.
		const chart = (priority: 'x' | false): CartesianSource => ({
			...base,
			priority,
			valueAxes: (policy) => {
				const { value } = base.valueAxes(policy)

				return {
					value: value && {
						...value,
						format: (tick) => `${tick.toLocaleString('en-US')} US dollars a quarter`,
					},
				}
			},
		})

		const drawAt = (priority: 'x' | false) =>
			sweepTo(400, (width, height) =>
				tableDrawing(chart(priority), { width, height, policy: chartPolicy(width, height) }),
			)

		const unlabeled = drawAt(false)

		// The band axis shows its labels wherever it shows them as the priority axis.
		const lost = drawAt('x')
			.filter(({ drawing }, index) => {
				const kept = unlabeled[index]?.drawing

				return drawing.bandTicks.length > 0 && kept?.bandTicks.length === 0
			})
			.map(({ width }) => width)

		expect(lost).toEqual([])
	})

	it('gives the x row of a point chart to the plot', () => {
		const points = Array.from({ length: 40 }, (_, index) => ({
			spend: 1_000_000 + ((index * 7919) % 97) * 530_000,
			revenue: 12_000 + ((index * 104_729) % 89) * 4100,
		}))

		const chart = {
			visible: scatterMetas(points, [{ xKey: 'spend', yKey: 'revenue', yName: 'Revenue' }]),
			draw: true,
			// A long x format, so that narrow boxes find no tick count whose labels clear.
			axes: {
				priority: false as const,
				x: { format: (value: number) => `${value.toLocaleString('en-US')} spent` },
			},
			formatValue: undefined,
			locale: 'en-US',
		}

		const unlabeled = sweepTo(400, (width, height) =>
			scatterDrawing(chart, { width, height, policy: chartPolicy(width, height) }),
		).filter(({ drawing }) => !drawing.spark && !drawing.labels.x)

		expect(unlabeled.length).toBeGreaterThan(0)

		for (const { height, drawing } of unlabeled) {
			expect(drawing.plot.y + drawing.plot.height).toBe(height - FLOOR_LABEL_PAD)
		}
	})
})
