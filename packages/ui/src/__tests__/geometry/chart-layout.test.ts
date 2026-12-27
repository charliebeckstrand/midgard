// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
	AXIS_TITLE_BAND,
	AXIS_TITLE_GAP,
	BAND_EDGE_PAD,
	BAND_LABEL_HEIGHT,
	FLOOR_LABEL_PAD,
	GUTTER_GAP,
	GUTTER_LABEL_ROOM,
	GUTTER_MAX,
	LINE_STROKE_WIDTH,
	MARKER_RADIUS,
	MARKER_RING_WIDTH,
	PLOT_TOP_PAD,
	TICK_CHAR_WIDTH,
	X_AXIS_HEIGHT,
} from '../../modules/chart/engine/chart-constants'
import type { ChartLabelAxes } from '../../modules/chart/engine/chart-label-fit'
import { rowClears } from '../../modules/chart/engine/chart-label-fit'
import type { CartesianLayoutInput, LayoutFrame } from '../../modules/chart/engine/chart-layout'
import {
	axisTitleAt,
	buildValueTicks,
	horizontalLayout,
	markReach,
	tickLabelWidth,
	valueAxisRange,
	verticalLayout,
} from '../../modules/chart/engine/chart-layout'
import type { ValueHeadroom } from '../../modules/chart/engine/chart-scale'
import { tickGap } from '../../modules/chart/engine/chart-scale'
import { MIN_TICK_GAP, chartPolicy, policyPlotHeight } from '../../modules/chart/engine/chart-tier'

/**
 * A band scale and a value scale divide the plot span, so a case checks an edge
 * to two decimal places of a frame unit.
 */
const PLOT_EDGE_TOLERANCE = 0.005

/** The room the point labels keep past the peak and the trough. */
const LABEL_ROOM = { ceiling: 26, floor: 18 }

/** A case of a layout: its input and its frame, in one flat object. */
type LayoutCase = CartesianLayoutInput & {
	frameWidth: number
	frameHeight: number
	axes: boolean
	tickTarget: number
	labeled?: ChartLabelAxes
	oneAxis?: boolean
	/** The plot height that the policy reads: `frameHeight` unless a parent grows the frame past it. */
	policyHeight?: number
}

/** Splits a case into the input and the frame that a layout reads. */
function layoutArgs({
	frameWidth,
	frameHeight,
	axes,
	tickTarget,
	labeled,
	oneAxis,
	policyHeight = frameHeight,
	...input
}: LayoutCase): [CartesianLayoutInput, LayoutFrame] {
	return [
		input,
		{
			width: frameWidth,
			height: frameHeight,
			axes,
			policy: { tickTarget, height: policyHeight },
			labeled,
			oneAxis,
		},
	]
}

const vertical = (layoutCase: LayoutCase) => verticalLayout(...layoutArgs(layoutCase))

const horizontal = (layoutCase: LayoutCase) => horizontalLayout(...layoutArgs(layoutCase))

const input = (frameHeight: number, valueHeadroom?: ValueHeadroom): LayoutCase => ({
	frameWidth: 400,
	frameHeight,
	axes: true,
	tickTarget: 4,
	zeroBaseline: false,
	value: { domainValues: [12, -6, 9, -14, 18, 7], format: String },
	categories: ['a', 'b', 'c', 'd', 'e', 'f'],
	bandKind: 'names',
	count: 6,
	visibleValues: [],
	valueHeadroom,
})

describe('verticalLayout value-label room', () => {
	it('keeps the far extreme clear when one side widens and grows the span', () => {
		// A one-sided widen grows the span, so the other unpinned extreme can fall
		// under its share of the range. The low label would then have no room.
		for (let frameHeight = 160; frameHeight <= 400; frameHeight += 1) {
			const layout = vertical({
				...input(frameHeight, LABEL_ROOM),
				tickTarget: 2,
				value: { domainValues: [23, 100], format: String },
			})

			const scale = layout.valueScale

			if (!scale) throw new Error('scale must resolve')

			expect(scale.map(100) - layout.plot.y).toBeGreaterThan(25)

			expect(layout.plot.y + layout.plot.height - scale.map(23)).toBeGreaterThan(17)

			// The floor is a tick, so the axis rule is its gridline.
			expect(scale.map(scale.ticks[0] as number)).toBe(layout.plot.y + layout.plot.height)
		}
	})
})

describe('verticalLayout value ticks', () => {
	const sales = (frameHeight: number, labeled?: 'y'): LayoutCase => ({
		...input(frameHeight),
		tickTarget: 2,
		zeroBaseline: true,
		value: { domainValues: [42_000, 118_000, 214_000, 23_000], format: String },
		labeled,
	})

	it('keeps the clean step while the ticks keep their gap', () => {
		// A target from the frame height took a step of 200,000 here, so the axis
		// ran to 400,000 and the bars filled half the plot.
		for (const layout of [vertical(sales(129)), vertical(sales(124, 'y'))]) {
			expect(layout.valueScale?.ticks).toEqual([0, 100_000, 200_000, 300_000])
		}
	})

	it('keeps the least gap between the ticks', () => {
		for (let frameHeight = 130; frameHeight <= 400; frameHeight += 1) {
			const layout = vertical(sales(frameHeight))

			expect(tickGap(layout.valueScale)).toBeGreaterThanOrEqual(MIN_TICK_GAP)
		}
	})

	it('keeps the gap where the domain rounds out past zero', () => {
		// Data from 3 to 17 rounds out to 0 and 20, an interval more than a
		// target of 3 asks for.
		for (let frameHeight = 105; frameHeight <= 400; frameHeight += 1) {
			const layout = vertical({
				...input(frameHeight),
				tickTarget: 2,
				value: { domainValues: [3, 17], format: String },
			})

			expect(tickGap(layout.valueScale)).toBeGreaterThanOrEqual(MIN_TICK_GAP)
		}
	})
})

describe('verticalLayout tick step across widths', () => {
	/**
	 * The tick step of a bar chart with a stacked legend at a frame `width`: the
	 * docs "Reference lines" example, data from 42 to 71 and rules at 55 and 80.
	 * The plot height and the policy come from the width the way the frame
	 * resolves them.
	 */
	const stepAt = (width: number) => {
		const frameHeight = policyPlotHeight(0, width, 16 / 9, { headerLines: 0, legend: true })

		const policy = chartPolicy(width, frameHeight)

		const ticks = vertical({
			...input(frameHeight),
			frameWidth: width,
			tickTarget: policy.tickTarget,
			zeroBaseline: true,
			value: { domainValues: [42, 51, 47, 63, 58, 71, 55, 80], format: String },
		}).valueScale?.ticks

		return (ticks?.[1] ?? 0) - (ticks?.[0] ?? 0)
	}

	it('changes the step in one direction as the width shrinks', () => {
		const steps: number[] = []

		// From a two-row legend down to the spark width of the plot height.
		for (let width = 384; width >= 250; width--) steps.push(stepAt(width))

		// A band row that dropped gave its length back to the ticks, so the step
		// went from 20 to a wider step and back to 20 before it widened again.
		for (let index = 1; index < steps.length; index++) {
			expect(steps[index]).toBeGreaterThanOrEqual(steps[index - 1] as number)
		}

		// The domain stays 0 to 80, so the step thins to every second tick.
		expect(new Set(steps)).toEqual(new Set([20, 40]))
	})
})

describe('verticalLayout ticks in a grown frame', () => {
	it('keeps the ticks of the height of the policy', () => {
		// A 3:1 line chart, 365 px wide, that `flex-1` grows from 121.67 px to
		// 132 px. The server draws the ticks of the ratio box, so the measured
		// drawing must keep them.
		const revenue = (frameHeight: number) =>
			vertical({
				...input(frameHeight),
				frameWidth: 365,
				tickTarget: 2,
				labeled: 'y',
				policyHeight: 365 / 3,
				value: { domainValues: [4877, 4685, 4263, 4761, 4661, 4906], format: String },
			}).valueScale?.ticks

		const ticks = revenue(365 / 3)

		for (let frameHeight = 122; frameHeight <= 240; frameHeight++) {
			expect(revenue(frameHeight)).toEqual(ticks)
		}
	})

	it('reads the frame where it is shorter than the height of the policy', () => {
		const layout = vertical({ ...input(140), tickTarget: 2, policyHeight: 400 })

		expect(layout.valueScale?.ticks).toEqual(
			vertical({ ...input(140), tickTarget: 2 }).valueScale?.ticks,
		)
	})
})

describe('verticalLayout band-edge inset', () => {
	it('holds the first and last category the margin off the plot sides', () => {
		const layout = vertical(input(300))

		const { band, plot } = layout

		// The band range is inset a fixed margin at both ends, so the first slot's
		// left edge and the last slot's right edge sit BAND_EDGE_PAD inside the plot:
		// an edge label never crowds the value gutter, and the span stays centered.
		expect(band.center(0) - band.step / 2 - plot.x).toBeNear(BAND_EDGE_PAD, PLOT_EDGE_TOLERANCE)

		expect(plot.x + plot.width - (band.center(5) + band.step / 2)).toBeNear(
			BAND_EDGE_PAD,
			PLOT_EDGE_TOLERANCE,
		)
	})
})

describe('horizontalLayout value bands', () => {
	it('reserves no bottom band when every series binds the secondary axis', () => {
		// The primary axis stands down when nothing binds to it, as the vertical
		// layout drops its left gutter. The band under the plot then holds no ticks,
		// so the plot takes its height back.
		const layout = horizontal({
			...input(300),
			value: undefined,
			value2: { domainValues: [12, -6, 9], format: String },
		})

		expect(layout.valueScale).toBeNull()

		expect(layout.plot.y + layout.plot.height).toBe(300)

		expect(layout.plot.y).toBe(PLOT_TOP_PAD + X_AXIS_HEIGHT)
	})
})

describe('horizontalLayout value labels', () => {
	const value = {
		domainValues: [0, 1_200_000],
		format: (tick: number) => `$${tick.toLocaleString('en-US')}`,
	}

	const base: LayoutCase = { ...input(300), tickTarget: 6, value }

	it('keeps the tick target where the labels clear', () => {
		const layout = horizontal({ ...base, frameWidth: 1200 })

		expect(layout.valueTicks.length).toBeGreaterThanOrEqual(6)

		expect(layout.valueClear).toBe(true)
	})

	it('takes fewer ticks until the labels clear each other in their row', () => {
		const wide = horizontal({ ...base, frameWidth: 1200 })

		const layout = horizontal({ ...base, frameWidth: 260 })

		expect(layout.valueTicks.length).toBeLessThan(wide.valueTicks.length)

		expect(layout.valueTicks.length).toBeGreaterThanOrEqual(2)

		expect(rowClears(layout.valueTicks, tickLabelWidth)).toBe(true)

		expect(layout.valueAxisLabels.y).toBe(true)

		expect(layout.valueClear).toBe(true)
	})

	it('draws no value labels and keeps the ticks where no count clears', () => {
		const layout = horizontal({ ...base, frameWidth: 120, value: { ...value, title: 'Revenue' } })

		expect(layout.valueTicks.length).toBeGreaterThan(0)

		expect(layout.valueAxisLabels.y).toBe(false)

		expect(layout.valueClear).toBe(false)

		expect(layout.titles).toEqual([])
	})

	it('gives the value row to the plot where the value axis shows no labels', () => {
		const layout = horizontal({ ...base, frameWidth: 120, labeled: 'x' })

		expect(layout.plot.y + layout.plot.height).toBe(300)
	})
})

describe('band label fit', () => {
	// Twelve categories down a 200px plot fit twelve 16px slots, but the band
	// centers spread over the plot less the two edge pads.
	const categories = Array.from({ length: 12 }, (_, index) => `c${index}`)

	it('thins by the span of the band centers, not the plot length', () => {
		const layout = horizontal({
			...input(200 + PLOT_TOP_PAD + X_AXIS_HEIGHT),
			categories,
			count: categories.length,
		})

		expect(layout.plot.height).toBe(200)

		const ticks = layout.bandTicks

		expect(ticks.length).toBeLessThan(categories.length)

		for (const [index, tick] of ticks.slice(1).entries()) {
			expect(tick.at - (ticks[index]?.at ?? 0)).toBeGreaterThanOrEqual(BAND_LABEL_HEIGHT)
		}
	})
})

describe('verticalLayout ordered labels at the frame edge', () => {
	// Wide ordered labels where the value labels drop: the first band center
	// sits about 20 px from the frame edge.
	const amounts = Array.from({ length: 24 }, (_, index) => `${(index + 1) * 125},000`)

	const layout = vertical({
		...input(400),
		frameWidth: 240,
		categories: amounts,
		bandKind: 'ordered',
		count: amounts.length,
		labeled: 'x',
	})

	it('anchors a label that would pass the frame edge inward', () => {
		expect(layout.bandTicks[0]?.anchor).toBe('start')
	})

	it('shows no label that passes the frame at each anchor', () => {
		const long = vertical({
			...input(400),
			frameWidth: 150,
			categories: ['September 30, 2024 11:59 PM'],
			bandKind: 'ordered',
			count: 1,
			labeled: 'x',
		})

		expect(long.bandTicks).toEqual([])
	})
})

describe('axisTitleAt', () => {
	const plot = { x: 40, y: 8, width: 200, height: 100 }

	const half = AXIS_TITLE_BAND / 2

	it('rotates a side title into its gutter at the frame edge, centered on the plot height', () => {
		expect(axisTitleAt('left', 'Revenue', plot, 300)).toEqual({
			text: 'Revenue',
			x: half,
			y: 58,
			rotate: -90,
		})

		expect(axisTitleAt('right', 'Share', plot, 300)).toEqual({
			text: 'Share',
			x: 300 - half,
			y: 58,
			rotate: 90,
		})
	})

	it('centers a top or bottom title on the plot width, past the tick-label band', () => {
		expect(axisTitleAt('top', 'Share', plot, 300)).toEqual({
			text: 'Share',
			x: 140,
			y: 8 - X_AXIS_HEIGHT - half,
			rotate: 0,
		})

		expect(axisTitleAt('bottom', 'Month', plot, 300)).toEqual({
			text: 'Month',
			x: 140,
			y: 108 + X_AXIS_HEIGHT + half,
			rotate: 0,
		})
	})
})

describe('markReach', () => {
	const ring = MARKER_RADIUS + MARKER_RING_WIDTH / 2

	const stroke = LINE_STROKE_WIDTH / 2

	const line = (values: (number | null)[]) => ({ swatch: 'line' as const, values })

	it('reaches the ring edge of a point marker, else the half-width of the stroke', () => {
		expect(markReach([line([1, 2, 3])], true, false)).toBe(ring)

		expect(markReach([line([1, 2, 3])], false, false)).toBe(stroke)
	})

	it('reaches the ring edge where a point with a gap on each side draws a marker', () => {
		expect(markReach([line([1, 2, 3]), line([1, null, 3])], false, false)).toBe(ring)
	})

	it('counts a gap of a stack as zero, so only a single category is a lone point', () => {
		expect(markReach([line([1, null, 3])], false, true)).toBe(stroke)

		expect(markReach([line([1])], false, true)).toBe(ring)
	})

	it('reserves nothing when no visible series draws a line', () => {
		expect(markReach([{ swatch: 'rect', values: [1, null, 3] }], true, false)).toBe(0)

		expect(markReach([], true, false)).toBe(0)
	})
})

describe('buildValueTicks', () => {
	it('places no tick without a scale', () => {
		expect(buildValueTicks(null, String)).toEqual([])
	})
})

describe('valueAxisRange', () => {
	const probe = { ticks: [0, 100], format: String }

	it('insets each end by the half-width of its end label', () => {
		// `0` is one glyph and `100` is three, so the right end takes more room.
		const [from, to] = valueAxisRange([probe], [0, 200])

		expect(from).toBeGreaterThan(0)

		expect(200 - to).toBeGreaterThan(from)
	})

	it('keeps the span when no axis has a tick', () => {
		expect(valueAxisRange([], [0, 200])).toEqual([0, 200])

		expect(valueAxisRange([{ ticks: [], format: String }], [0, 200])).toEqual([0, 200])
	})

	it('keeps the span when the frame is too narrow to seat both end labels', () => {
		expect(valueAxisRange([probe], [0, 20])).toEqual([0, 20])
	})
})

describe('verticalLayout without axes', () => {
	const spark = (frameWidth: number, markInset?: number): LayoutCase => ({
		...input(200),
		frameWidth,
		axes: false,
		markInset,
	})

	it('fills the frame and insets the band by the mark reach', () => {
		const layout = vertical(spark(400, 6.5))

		expect(layout.plot).toEqual({ x: 0, y: PLOT_TOP_PAD, width: 400, height: 200 - PLOT_TOP_PAD })

		expect(layout.band.center(0) - layout.band.step / 2).toBeNear(6.5, PLOT_EDGE_TOLERANCE)

		const scale = layout.valueScale

		expect(scale?.map(scale.domain[0])).toBeNear(200 - 6.5, PLOT_EDGE_TOLERANCE)
	})

	it('reserves no inset for a mark that ends at its coordinate', () => {
		const layout = vertical(spark(400))

		expect(layout.band.center(0) - layout.band.step / 2).toBeNear(0, PLOT_EDGE_TOLERANCE)

		const scale = layout.valueScale

		expect(scale?.map(scale.domain[0])).toBeNear(200, PLOT_EDGE_TOLERANCE)
	})

	it('keeps the band span where the frame is too narrow to seat both insets', () => {
		const layout = vertical(spark(10, 6.5))

		// An inverted band would put the last center before the first.
		expect(layout.band.center(5)).toBeGreaterThan(layout.band.center(0))

		expect(layout.band.center(0) - layout.band.step / 2).toBeNear(0, PLOT_EDGE_TOLERANCE)
	})
})

describe('verticalLayout band modes', () => {
	it('drops the band row and its title, and keeps a floor pad for the zero label', () => {
		const layout = vertical({ ...input(300), labeled: 'y', bandTitle: 'Month' })

		expect(layout.bandTicks).toEqual([])

		expect(layout.titles).toEqual([])

		expect(layout.plot.height).toBe(300 - PLOT_TOP_PAD - FLOOR_LABEL_PAD)
	})
})

describe('one labelled axis', () => {
	const dual = (labeled?: 'x' | 'y'): LayoutCase => ({
		...input(240),
		labeled,
		oneAxis: labeled !== undefined,
		value2: { domainValues: [0.2, 0.9], format: String },
	})

	it('labels each axis where the box has room', () => {
		const layout = vertical(dual())

		expect(layout.valueAxisLabels).toEqual({ y: true, y2: true })

		expect(layout.bandTicks.length).toBeGreaterThan(0)
	})

	it('gives the value gutters to the plot where the band axis keeps the labels', () => {
		const both = vertical(dual())

		const layout = vertical(dual('x'))

		expect(layout.valueAxisLabels).toEqual({ y: false, y2: false })

		expect(layout.plot.x).toBe(0)

		expect(layout.plot.width).toBe(400)

		// The ticks stay, so the gridlines stay.
		expect(layout.valueTicks.map((tick) => tick.label)).toEqual(
			both.valueTicks.map((tick) => tick.label),
		)

		expect(layout.bandTicks.length).toBeGreaterThan(0)
	})

	it('drops the band row and the secondary labels where the value axis keeps the labels', () => {
		const both = vertical(dual())

		const layout = vertical(dual('y'))

		expect(layout.valueAxisLabels).toEqual({ y: true, y2: false })

		expect(layout.bandTicks).toEqual([])

		expect(layout.plot.height).toBeGreaterThan(both.plot.height)

		// The right gutter gives its width to the plot.
		expect(layout.plot.x + layout.plot.width).toBe(400)
	})

	it('keeps the secondary labels where the band axis shows no labels by fit', () => {
		const layout = vertical({ ...dual('y'), oneAxis: false })

		expect(layout.valueAxisLabels).toEqual({ y: true, y2: true })

		expect(layout.bandTicks).toEqual([])
	})

	it('labels the secondary axis where the primary has no scale', () => {
		const layout = vertical({ ...dual('y'), value: undefined })

		expect(layout.valueAxisLabels).toEqual({ y: false, y2: true })
	})

	it('gives the value bands of a horizontal chart to the plot', () => {
		const both = horizontal(dual())

		const layout = horizontal(dual('x'))

		expect(layout.valueAxisLabels).toEqual({ y: false, y2: false })

		expect(layout.plot.height).toBe(both.plot.height + 2 * X_AXIS_HEIGHT)

		expect(layout.bandTicks.length).toBeGreaterThan(0)
	})

	it('drops the band gutter of a horizontal chart where the value axis keeps the labels', () => {
		const layout = horizontal(dual('y'))

		expect(layout.valueAxisLabels).toEqual({ y: true, y2: false })

		expect(layout.plot.x).toBe(0)

		expect(layout.bandTicks).toEqual([])
	})
})

describe('verticalLayout time axis', () => {
	/** A dated case of `months` rows, one each month from January 2026. */
	const dated = (months: number): LayoutCase => ({
		...input(300),
		frameWidth: 600,
		categories: Array.from({ length: months }, (_, index) => String.fromCharCode(97 + index)),
		bandKind: 'ordered',
		count: months,
		times: Array.from({ length: months }, (_, index) => Date.UTC(2026, index, 15)),
		locale: 'en-US',
		timeZone: 'UTC',
	})

	it('draws calendar ticks in place of the category labels', () => {
		const layout = vertical(dated(12))

		expect(layout.bandTicks.length).toBeGreaterThan(1)

		expect(layout.bandTicks.some((tick) => /^[a-l]$/.test(tick.label))).toBe(false)
	})

	it('draws the category labels where one calendar tick falls in the span', () => {
		// Six rows in 0.9 seconds cross one second, the finest boundary. One label
		// does not show the order of the axis.
		const start = Date.UTC(2026, 0, 15, 10, 0, 0, 500)

		const layout = vertical({
			...dated(6),
			times: Array.from({ length: 6 }, (_, index) => start + index * 180),
		})

		expect(layout.bandTicks.map((tick) => tick.label)).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
	})

	it('falls back to the category labels when no row carries a date', () => {
		const layout = vertical({ ...input(300), times: [null, null, null, null, null, null] })

		expect(layout.bandTicks.map((tick) => tick.label)).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
	})
})

describe('verticalLayout axis titles', () => {
	const dual: LayoutCase = {
		...input(300),
		value: { domainValues: [0, 120], format: String, title: 'Revenue' },
		value2: { domainValues: [0, 1], format: String, title: 'Share' },
		bandTitle: 'Month',
	}

	it('places each value title in its gutter and the band title under the labels', () => {
		const layout = vertical(dual)

		const { plot } = layout

		expect(layout.titles.map((title) => [title.text, title.rotate])).toEqual([
			['Revenue', -90],
			['Share', 90],
			['Month', 0],
		])

		expect(layout.titles[2]?.y).toBe(plot.y + plot.height + X_AXIS_HEIGHT + AXIS_TITLE_BAND / 2)
	})

	it('widens each titled gutter by the title band and its gap', () => {
		const titled = vertical(dual)

		const bare = vertical({
			...dual,
			value: { domainValues: [0, 120], format: String },
			value2: { domainValues: [0, 1], format: String },
		})

		expect(titled.plot.x - bare.plot.x).toBe(AXIS_TITLE_BAND + AXIS_TITLE_GAP)

		expect(bare.plot.width - titled.plot.width).toBe(2 * (AXIS_TITLE_BAND + AXIS_TITLE_GAP))
	})

	it('places no value title without axes', () => {
		expect(vertical({ ...dual, axes: false }).titles).toEqual([])
	})
})

describe('verticalLayout snap targets', () => {
	it('drops a gap, and a series whose axis has no scale, from both snap lists', () => {
		const layout = vertical({
			...input(300),
			visibleValues: [
				{ values: [1, null, 3, 4, 5, 6], axis: 'y', index: 0 },
				{ values: [2, 2, Number.NaN, 2, 2, 2], axis: 'y', index: 1 },
				{ values: [9, 9, 9, 9, 9, 9], axis: 'y2', index: 2 },
			],
		})

		expect(layout.snapSeries.slice(0, 3)).toEqual([[0, 1], [1], [0]])

		// The points and the series map must drop a series from the same slot, or the
		// keyboard cursor reads a series against the wrong lane.
		expect(layout.snapPoints.map((points) => points.length)).toEqual(
			layout.snapSeries.map((series) => series.length),
		)

		expect(layout.snapPoints[1]).toEqual([layout.valueScale?.map(2)])
	})
})

describe('verticalLayout baselines', () => {
	it('takes the zero line of the secondary scale when only it resolves', () => {
		const layout = vertical({
			...input(300),
			zeroBaseline: true,
			value: undefined,
			value2: { domainValues: [4, 9], format: String },
			visibleValues: [{ values: [4, 5, 6, 7, 8, 9], axis: 'y2', index: 0 }],
		})

		expect(layout.valueScale).toBeNull()

		expect(layout.baseline).toBe(layout.value2Scale?.map(0))

		expect(layout.value2Baseline).toBe(layout.baseline)

		expect(layout.snapSeries[0]).toEqual([0])
	})

	it('falls back to the plot floor and places no snap target without a scale', () => {
		const layout = vertical({
			...input(300),
			value: undefined,
			visibleValues: [{ values: [1, 2, 3, 4, 5, 6], axis: 'y', index: 0 }],
		})

		expect(layout.baseline).toBe(layout.plot.y + layout.plot.height)

		expect(layout.value2Baseline).toBe(layout.baseline)

		expect(layout.snapPoints).toEqual([])

		expect(layout.snapSeries).toEqual([])
	})
})

describe('horizontalLayout gutter and titles', () => {
	const categories = ['a', 'A long middle category', 'b']

	const base: LayoutCase = {
		...input(300),
		categories,
		count: categories.length,
	}

	it('frees the gutter, and drops the band title, when the band is off', () => {
		const layout = horizontal({ ...base, labeled: 'y', bandTitle: 'Region' })

		expect(layout.plot.x).toBe(0)

		expect(layout.titles).toEqual([])
	})

	it('places the value titles under and over the plot, and the band title in the far gutter', () => {
		const layout = horizontal({
			...base,
			value: { domainValues: [0, 120], format: String, title: 'Revenue' },
			value2: { domainValues: [0, 1], format: String, title: 'Share' },
			bandTitle: 'Region',
		})

		expect(layout.titles.map((title) => [title.text, title.rotate])).toEqual([
			['Revenue', 0],
			['Share', 0],
			['Region', -90],
		])

		// Each value band holds its tick row and its title band.
		expect(layout.plot.y).toBe(PLOT_TOP_PAD + X_AXIS_HEIGHT + AXIS_TITLE_BAND)

		expect(layout.plot.y + layout.plot.height).toBe(300 - X_AXIS_HEIGHT - AXIS_TITLE_BAND)

		const untitled = horizontal(base)

		expect(layout.plot.x - untitled.plot.x).toBe(AXIS_TITLE_BAND + AXIS_TITLE_GAP)
	})

	it('places no value title without axes', () => {
		const layout = horizontal({
			...base,
			axes: false,
			value: { domainValues: [0, 120], format: String, title: 'Revenue' },
			value2: { domainValues: [0, 1], format: String, title: 'Share' },
		})

		expect(layout.titles).toEqual([])
	})
})

describe('horizontalLayout without axes', () => {
	it('fills the frame and insets the value range by the mark reach', () => {
		const layout = horizontal({ ...input(300), axes: false, markInset: 6.5 })

		expect(layout.plot).toEqual({ x: 0, y: PLOT_TOP_PAD, width: 400, height: 300 - PLOT_TOP_PAD })

		const scale = layout.valueScale

		expect(scale?.map(scale.domain[0])).toBeNear(6.5, PLOT_EDGE_TOLERANCE)

		expect(scale?.map(scale.domain[1])).toBeNear(400 - 6.5, PLOT_EDGE_TOLERANCE)
	})
})

describe('cartesian layout', () => {
	const input: LayoutCase = {
		frameWidth: 400,
		frameHeight: 240,
		axes: true,
		tickTarget: 4,
		zeroBaseline: true,
		value: { domainValues: [0, 40, 80], format: (value) => String(value) },
		categories: ['Q1', 'Q2'],
		bandKind: 'names',
		count: 2,
		visibleValues: [{ values: [40, 80], axis: 'y', index: 0 }],
	}

	it('runs value up y and the band across x when vertical', () => {
		const layout = vertical(input)

		// Zero sits on the plot floor; the ceiling tick sits above it.
		expect(layout.baseline).toBeNear(layout.plot.y + layout.plot.height, PLOT_EDGE_TOLERANCE)

		expect(layout.valueTicks.at(-1)?.at).toBeLessThan(layout.baseline)

		// Band centers fall inside the horizontal plot span.
		for (const position of layout.bandPositions) {
			expect(position).toBeGreaterThanOrEqual(layout.plot.x)

			expect(position).toBeLessThanOrEqual(layout.plot.x + layout.plot.width)
		}
	})

	it('runs value along x and the band down y when horizontal', () => {
		const layout = horizontal(input)

		// Zero sits at the left edge; the ceiling tick sits to its right.
		expect(layout.baseline).toBeNear(layout.plot.x, PLOT_EDGE_TOLERANCE)

		expect(layout.valueTicks.at(-1)?.at).toBeGreaterThan(layout.baseline)

		// Band centers fall inside the vertical plot span.
		for (const position of layout.bandPositions) {
			expect(position).toBeGreaterThanOrEqual(layout.plot.y)

			expect(position).toBeLessThanOrEqual(layout.plot.y + layout.plot.height)
		}
	})

	it('sizes the horizontal gutter from the drawn band labels and cuts one past the room', () => {
		// A drawn label wider than the room comes back cut, and its cut width fills
		// the room. The gutter then stops at GUTTER_MAX.
		const width = (label: string) => (label === 'Organic search' ? GUTTER_LABEL_ROOM : 40)

		const fit = (label: string) => (label === 'Organic search' ? 'Organic se…' : label)

		const bandLabel = {
			width,
			fit,
			cut: (label: string, room: number) =>
				width(label) > room
					? { text: fit(label), width: room }
					: { text: label, width: width(label) },
		}

		const layout = horizontal({
			...input,
			count: 2,
			categories: ['Organic search', 'Direct'],
			bandLabel,
		})

		expect(layout.plot.x).toBe(GUTTER_MAX)

		expect(layout.bandTicks.map((tick) => tick.label)).toEqual(['Organic se…', 'Direct'])

		// Short labels hold only their width and the gap.
		const short = horizontal({ ...input, count: 2, categories: ['Q1', 'Q2'], bandLabel })

		expect(short.plot.x).toBe(40 + GUTTER_GAP)
	})

	it('insets the horizontal value axis so its centered end labels clear the frame', () => {
		// Wide currency-style ticks (0 … 6,000) on a narrow frame: the last label
		// centered on the plot's right edge is exactly what overhangs the SVG clip.
		const layout = horizontal({
			...input,
			frameWidth: 480,
			value: {
				domainValues: [0, 4820, 6000],
				format: (value) => value.toLocaleString('en-US'),
			},
			categories: ['Search', 'Direct'],
		})

		const halfLabel = (tick: { label: string }) => (tick.label.length * TICK_CHAR_WIDTH) / 2

		const first = layout.valueTicks.at(0)

		const last = layout.valueTicks.at(-1)

		// Both end labels stay within [0, frameWidth] rather than spilling past the edge.
		expect((first?.at ?? 0) - halfLabel(first ?? { label: '' })).toBeGreaterThanOrEqual(0)

		expect((last?.at ?? 0) + halfLabel(last ?? { label: '' })).toBeLessThanOrEqual(480)

		// The inset pulls the ceiling tick off the plot's right edge.
		expect(last?.at ?? 0).toBeLessThan(layout.plot.x + layout.plot.width)
	})
})
