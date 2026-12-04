// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { TICK_TARGET } from '../../modules/chart/engine/chart-constants'
import {
	AXIS_TITLE_HEIGHT,
	AXIS_TITLE_WIDTH,
	BAND_ROW_HEIGHT,
	CHART_FIGURE_GAP,
	CHART_HEADER_LINE_GAP,
	CHART_HEADER_LINE_HEIGHT,
	CHART_LEGEND_ROW_HEIGHT,
	COMPACT_HEIGHT,
	COMPACT_WIDTH,
	chartChromeReserve,
	chartPolicy,
	EXPANDED_WIDTH,
	findSparkWidth,
	headerLineCount,
	labelAxis,
	MIN_TICK_GAP,
	MIN_TICK_TARGET,
	policyPlotHeight,
	SPARK_HEIGHT,
	SPARK_WIDTH,
	TICK_SPACING,
	TWO_ROW_LEGEND_HEIGHT,
	valueTickTarget,
} from '../../modules/chart/engine/chart-tier'

describe('chartPolicy tier', () => {
	it('reads spark below either spark bound', () => {
		expect(chartPolicy(SPARK_WIDTH - 1, 300).tier).toBe('spark')

		expect(chartPolicy(400, SPARK_HEIGHT - 1).tier).toBe('spark')
	})

	it('reads compact from the spark bound up to either compact bound', () => {
		// The spark boundary itself is the first compact size.
		expect(chartPolicy(SPARK_WIDTH, 300).tier).toBe('compact')

		expect(chartPolicy(COMPACT_WIDTH - 1, 300).tier).toBe('compact')

		// A wide but short box is compact by height, not width.
		expect(chartPolicy(700, COMPACT_HEIGHT - 1).tier).toBe('compact')
	})

	it('reads standard from the compact bounds up to the expanded width', () => {
		expect(chartPolicy(COMPACT_WIDTH, COMPACT_HEIGHT).tier).toBe('standard')

		expect(chartPolicy(EXPANDED_WIDTH - 1, 300).tier).toBe('standard')
	})

	it('reads expanded at or above the expanded width', () => {
		expect(chartPolicy(EXPANDED_WIDTH, 400).tier).toBe('expanded')

		expect(chartPolicy(1200, 700).tier).toBe('expanded')
	})

	it('reads an unmeasured box as framed, not spark', () => {
		// Width 0 is the server render and the client render before the first
		// measure. The chrome must be in that markup, so the box keeps it.
		for (const fill of [false, true]) {
			const unmeasured = chartPolicy(0, 0, fill)

			expect(unmeasured.tier).toBe('compact')

			expect(unmeasured.legendRows).toBe(1)
		}
	})

	it('reads an unmeasured box as spark when its known height is under the spark height', () => {
		// A fixed `height` is known before the measure, so a short fixed chart is a
		// sparkline from the first paint.
		expect(chartPolicy(0, SPARK_HEIGHT - 1).tier).toBe('spark')

		expect(chartPolicy(0, SPARK_HEIGHT).tier).toBe('compact')

		// A fill frame never sparks by height.
		expect(chartPolicy(0, SPARK_HEIGHT - 1, true).tier).toBe('compact')
	})
})

describe('chartPolicy band axis', () => {
	it('thins labels in a wide box and in a compact-width one', () => {
		expect(chartPolicy(COMPACT_WIDTH, 300).bandAxis).toBe('thinned')

		expect(chartPolicy(COMPACT_WIDTH - 1, 300).bandAxis).toBe('thinned')
	})

	it('drops the band row below the band-row height even while the gutter stays', () => {
		// A short, wide banner: band row gone, value gutter kept; the two bind to
		// different dimensions, so a single breakpoint could not say both.
		const policy = chartPolicy(800, BAND_ROW_HEIGHT - 1)

		expect(policy.bandAxis).toBe('off')

		expect(policy.tier).toBe('compact')

		expect(policy.tickTarget).toBeGreaterThan(0)
	})

	it('keeps the band labels of a short horizontal chart, whose width pays for them', () => {
		// The labels of a horizontal chart sit in a column at the start, so the
		// short frame that drops a vertical band row keeps them.
		expect(chartPolicy(800, BAND_ROW_HEIGHT - 1, false, 'horizontal').bandAxis).toBe('thinned')

		expect(chartPolicy(COMPACT_WIDTH - 1, BAND_ROW_HEIGHT - 1, false, 'horizontal').bandAxis).toBe(
			'thinned',
		)
	})

	it('drops the band at spark', () => {
		expect(chartPolicy(SPARK_WIDTH - 1, 300).bandAxis).toBe('off')

		expect(chartPolicy(SPARK_WIDTH - 1, 300, false, 'horizontal').bandAxis).toBe('off')
	})
})

describe('chartPolicy tick target', () => {
	it('targets zero ticks at spark', () => {
		expect(chartPolicy(SPARK_WIDTH - 1, 300).tickTarget).toBe(0)
	})

	it('drives the target off height, one tick per spacing', () => {
		expect(chartPolicy(800, 3 * TICK_SPACING + 1).tickTarget).toBe(3)
	})

	it('caps the target at the density ceiling', () => {
		// A tall plot would target many ticks; density holds it to the cap.
		expect(chartPolicy(800, 900).tickTarget).toBe(TICK_TARGET)
	})

	it('floors the target so a short live axis still reads two', () => {
		// A compact-by-height box: floor(height / spacing) could dip toward one, but
		// the axis is drawn, so it never targets fewer than the minimum.
		expect(chartPolicy(800, COMPACT_HEIGHT - 1).tickTarget).toBeGreaterThanOrEqual(MIN_TICK_TARGET)
	})
})

describe('valueTickTarget', () => {
	const roomy = () => Number.POSITIVE_INFINITY

	it('targets zero ticks at spark', () => {
		expect(valueTickTarget(400, 0, roomy)).toBe(0)
	})

	it('targets one tick per gap along the axis', () => {
		expect(valueTickTarget(3 * MIN_TICK_GAP, 2, roomy)).toBe(3)

		expect(valueTickTarget(3 * MIN_TICK_GAP - 1, 2, roomy)).toBe(2)
	})

	it('holds the target between the floor and the cap', () => {
		expect(valueTickTarget(10, 4, roomy)).toBe(MIN_TICK_TARGET)

		expect(valueTickTarget(900, 4, roomy)).toBe(TICK_TARGET)
	})

	it('drops the target until the drawn gap holds', () => {
		// The gap of each target: a domain that rounds out on both sides draws an
		// interval more than its target, so only a target of 2 keeps the gap.
		const gap = (target: number) => (target > 2 ? MIN_TICK_GAP - 1 : MIN_TICK_GAP)

		expect(valueTickTarget(900, 4, gap)).toBe(2)
	})
})

describe('chartPolicy compact format', () => {
	it('compacts the tick labels below the compact width and not above', () => {
		expect(chartPolicy(COMPACT_WIDTH - 1, 300).compactFormat).toBe(true)

		expect(chartPolicy(COMPACT_WIDTH, 300).compactFormat).toBe(false)
	})
})

describe('chartPolicy axis labels', () => {
	it('labels both axes above the compact lines', () => {
		expect(chartPolicy(COMPACT_WIDTH, COMPACT_HEIGHT).axisLabels).toBe('both')

		expect(chartPolicy(EXPANDED_WIDTH, 400).axisLabels).toBe('both')
	})

	it('labels one axis in a narrow or a short box', () => {
		expect(chartPolicy(COMPACT_WIDTH - 1, 300).axisLabels).toBe('narrow')

		expect(chartPolicy(700, COMPACT_HEIGHT - 1).axisLabels).toBe('short')
	})

	it('reads the side further under its compact line in a box that is both', () => {
		// Half the compact width, and most of the compact height.
		expect(chartPolicy(COMPACT_WIDTH / 2, COMPACT_HEIGHT - 8).axisLabels).toBe('narrow')

		// Most of the compact width, and just over the spark height.
		expect(chartPolicy(COMPACT_WIDTH - 8, SPARK_HEIGHT + 4).axisLabels).toBe('short')
	})
})

describe('labelAxis', () => {
	it('labels both axes where the box has room', () => {
		expect(labelAxis({ axisLabels: 'both', bandAxis: 'thinned' }, 'x')).toBeUndefined()
	})

	it('gives the labels to the priority axis where the box has room for one', () => {
		expect(labelAxis({ axisLabels: 'narrow', bandAxis: 'thinned' }, 'x')).toBe('x')

		expect(labelAxis({ axisLabels: 'short', bandAxis: 'thinned' }, 'y')).toBe('y')
	})

	it('gives the labels to the value axis where the box drops the band row', () => {
		expect(labelAxis({ axisLabels: 'short', bandAxis: 'off' }, 'x')).toBe('y')
	})
})

describe('chartPolicy axis titles', () => {
	it('draws titles only past both title bounds', () => {
		expect(chartPolicy(AXIS_TITLE_WIDTH, AXIS_TITLE_HEIGHT).axisTitles).toBe(true)

		expect(chartPolicy(AXIS_TITLE_WIDTH - 1, AXIS_TITLE_HEIGHT).axisTitles).toBe(false)

		expect(chartPolicy(AXIS_TITLE_WIDTH, AXIS_TITLE_HEIGHT - 1).axisTitles).toBe(false)
	})

	it('never draws titles at spark', () => {
		expect(chartPolicy(SPARK_WIDTH - 1, 900).axisTitles).toBe(false)
	})
})

describe('chartPolicy gridlines', () => {
	it('draws gridlines except at spark', () => {
		expect(chartPolicy(SPARK_WIDTH - 1, 300).grid).toBe(false)

		expect(chartPolicy(COMPACT_WIDTH, 300).grid).toBe(true)
	})
})

describe('chartPolicy legend rows', () => {
	it('caps a stacked band at two rows only in a wide, tall frame', () => {
		expect(chartPolicy(COMPACT_WIDTH, TWO_ROW_LEGEND_HEIGHT).legendRows).toBe(2)

		expect(chartPolicy(900, 500).legendRows).toBe(2)
	})

	it('holds one row in a narrow or short frame', () => {
		// Narrow by width (compact) even when tall.
		expect(chartPolicy(COMPACT_WIDTH - 1, 500).legendRows).toBe(1)

		// Short by height even when wide.
		expect(chartPolicy(900, TWO_ROW_LEGEND_HEIGHT - 1).legendRows).toBe(1)
	})

	it('drops the legend rows to zero at spark', () => {
		expect(chartPolicy(SPARK_WIDTH - 1, 500).legendRows).toBe(0)
	})
})

describe('chartPolicy fill frame', () => {
	it('never sparks by height, because the measured remainder is chrome-dependent there', () => {
		// The dashboard-tile crash: a fill plot short enough to read spark drops the
		// header and legend, the remainder jumps back above the floor, the tier
		// flips, forever. Under fill the spark decision must ignore the height.
		expect(chartPolicy(400, SPARK_HEIGHT - 1, true).tier).not.toBe('spark')

		expect(chartPolicy(400, 0, true).tier).not.toBe('spark')
	})

	it('still sparks by width, which no chrome decision can move', () => {
		expect(chartPolicy(SPARK_WIDTH - 1, 500, true).tier).toBe('spark')

		expect(chartPolicy(SPARK_WIDTH - 1, 500, true).legendRows).toBe(0)
	})

	it('grants the legend rows by width alone', () => {
		// A second granted row sits inside the measured remainder, so a height check
		// flips forever across the band that row spans; the width can't.
		expect(chartPolicy(900, TWO_ROW_LEGEND_HEIGHT - 1, true).legendRows).toBe(2)

		expect(chartPolicy(COMPACT_WIDTH - 1, 500, true).legendRows).toBe(1)
	})

	it('keeps the plot-internal anatomy height-responsive', () => {
		// Nothing inside the plot box can reflow it (the SVG is out of flow) so
		// the band row, tick target, and tier label still read the measured height.
		const short = chartPolicy(800, BAND_ROW_HEIGHT - 1, true)

		expect(short.bandAxis).toBe('off')

		expect(short.tickTarget).toBe(MIN_TICK_TARGET)

		expect(short.tier).toBe('compact')
	})

	it('resolves identical chrome for the two remainders the spark loop alternated between', () => {
		// The crash mechanism, replayed: with the chrome kept the remainder reads
		// container − chrome, with it dropped ~the container. Whatever the container
		// height, both remainders must grant the same chrome, or the layout-effect
		// re-measure chain has no fixed point and React aborts at max update depth.
		const chrome = chartChromeReserve({ headerLines: 2, legend: true })

		for (let container = 0; container <= 400; container += 8) {
			const kept = chartPolicy(400, Math.max(0, container - chrome), true)

			const dropped = chartPolicy(400, container, true)

			expect(kept.tier === 'spark').toBe(dropped.tier === 'spark')

			expect(kept.legendRows).toBe(dropped.legendRows)
		}
	})

	it('resolves identical chrome across a granted second legend row', () => {
		// The subtler loop: granting row two shrinks the remainder by the row it
		// granted, which a height check would read as grounds to take it back.
		for (let remainder = 0; remainder <= 400; remainder += 8) {
			const oneRow = chartPolicy(900, remainder, true)

			const twoRows = chartPolicy(900, Math.max(0, remainder - CHART_LEGEND_ROW_HEIGHT), true)

			expect(oneRow.legendRows).toBe(twoRows.legendRows)

			expect(oneRow.tier === 'spark').toBe(twoRows.tier === 'spark')
		}
	})
})

describe('headerLineCount', () => {
	it('counts the present header lines', () => {
		expect(headerLineCount(undefined, undefined)).toBe(0)

		expect(headerLineCount('Title', undefined)).toBe(1)

		expect(headerLineCount(undefined, 'Subtitle')).toBe(1)

		expect(headerLineCount('Title', 'Subtitle')).toBe(2)
	})
})

describe('chartChromeReserve', () => {
	it('reserves nothing for a bare plot', () => {
		expect(chartChromeReserve({ headerLines: 0, legend: false })).toBe(0)
	})

	it('reserves a header line plus its gap to the plot', () => {
		expect(chartChromeReserve({ headerLines: 1, legend: false })).toBe(
			CHART_HEADER_LINE_HEIGHT + CHART_FIGURE_GAP,
		)
	})

	it('reserves a two-line header with its inter-line gap', () => {
		expect(chartChromeReserve({ headerLines: 2, legend: false })).toBe(
			2 * CHART_HEADER_LINE_HEIGHT + CHART_HEADER_LINE_GAP + CHART_FIGURE_GAP,
		)
	})

	it('reserves a legend row plus its gap to the plot', () => {
		expect(chartChromeReserve({ headerLines: 0, legend: true })).toBe(
			CHART_LEGEND_ROW_HEIGHT + CHART_FIGURE_GAP,
		)
	})

	it('reserves a header, a legend, and one gap for each around the plot', () => {
		// The empirical docs-page shape: title + subtitle + a stacked legend, the
		// 104px chrome a 16/9 figure lays out around the plot.
		expect(chartChromeReserve({ headerLines: 2, legend: true })).toBe(
			2 * CHART_HEADER_LINE_HEIGHT +
				CHART_HEADER_LINE_GAP +
				CHART_LEGEND_ROW_HEIGHT +
				2 * CHART_FIGURE_GAP,
		)
	})
})

describe('policyPlotHeight', () => {
	const chrome = { headerLines: 2, legend: true } as const

	it('passes the measured height through when no figure ratio is carried', () => {
		// A fixed, fill, or side-legend frame: the measured plot height is already
		// tier-independent, so nothing is subtracted.
		expect(policyPlotHeight(200, 360, undefined, chrome)).toBe(200)
	})

	it('derives the height from the figure ratio less the chrome under aspect-fill', () => {
		// 360 wide at 16/9 → a 202.5px figure; the 104px chrome leaves the plot 98.5,
		// computed rather than measured, so a spark decision can't move it.
		const figure = 360 / (16 / 9)

		expect(policyPlotHeight(999, 360, 16 / 9, chrome)).toBe(figure - chartChromeReserve(chrome))
	})

	it('never returns a negative height when the chrome outweighs the figure', () => {
		expect(policyPlotHeight(999, 40, 16 / 9, chrome)).toBe(0)
	})

	it('passes the measured height through before the width is measured', () => {
		expect(policyPlotHeight(0, 0, 16 / 9, chrome)).toBe(0)
	})

	it('is independent of the measured remainder the loop fed back across the spark boundary', () => {
		// The docs-page failure: at ~200px the *measured* remainder oscillated; the
		// compact layout kept the 104px chrome (a sub-spark plot, so the tier read
		// spark), spark dropped it (a tall plot, so the tier read compact). The
		// computed height must ignore that measured remainder entirely, so the two
		// states the loop flipped between resolve one tier for the box.
		const ratio = 16 / 9

		for (let width = SPARK_WIDTH; width <= COMPACT_WIDTH; width += 4) {
			const chromeKept = width / ratio - chartChromeReserve(chrome)

			const chromeDropped = width / ratio

			// Feed the two remainders the loop alternated between; the computed height
			// is the same, so the resolved tier can't depend on which one was measured.
			const fromKept = policyPlotHeight(chromeKept, width, ratio, chrome)

			const fromDropped = policyPlotHeight(chromeDropped, width, ratio, chrome)

			expect(fromKept).toBe(fromDropped)

			expect(chartPolicy(width, fromKept).tier).toBe(chartPolicy(width, fromDropped).tier)
		}
	})
})

describe('findSparkWidth', () => {
	it('gives the least whole width that is not spark', () => {
		expect(findSparkWidth((width) => width < SPARK_WIDTH)).toBe(SPARK_WIDTH)

		expect(findSparkWidth((width) => width < 312.9)).toBe(313)
	})

	it('gives undefined when each width is spark', () => {
		expect(findSparkWidth(() => true)).toBeUndefined()
	})

	it('agrees with the policy of a ratio box with chrome', () => {
		const chrome = { headerLines: 1, legend: true } as const

		const ratio = 16 / 9

		const spark = (width: number) =>
			chartPolicy(width, policyPlotHeight(0, width, ratio, chrome)).tier === 'spark'

		const sparkWidth = findSparkWidth(spark)

		expect(sparkWidth).toBe(Math.ceil((SPARK_HEIGHT + chartChromeReserve(chrome)) * ratio))

		expect(spark((sparkWidth ?? 0) - 1)).toBe(true)
	})
})
