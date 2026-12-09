// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
	GUTTER_EDGE_PAD,
	GUTTER_GAP,
	PLOT_TOP_PAD,
	TICK_CHAR_WIDTH,
	X_AXIS_HEIGHT,
} from '../../modules/chart/engine/chart-constants'
import { chartFrameLayout, chartFrameSizing } from '../../modules/chart/engine/chart-frame/sizing'
import { plotRect } from '../../modules/chart/engine/chart-layout'
import { framePolicy, ladderBox } from '../../modules/chart/engine/use-chart-frame-sizing'

describe('plotRect', () => {
	it('reserves the label gutter and axis band with edge slack', () => {
		const plot = plotRect(400, 240, true, ['0', '1,000'])

		// The widest label is 5 chars; the gutter rounds the count up to an even 6,
		// so a one-character magnitude swing never shifts the plot.
		expect(plot.x).toBe(Math.ceil(6 * TICK_CHAR_WIDTH) + GUTTER_GAP + GUTTER_EDGE_PAD)

		expect(plot.y).toBe(PLOT_TOP_PAD)

		expect(plot.width).toBe(400 - plot.x)

		expect(plot.height).toBe(240 - PLOT_TOP_PAD - X_AXIS_HEIGHT)
	})

	it('collapses the reservations without axes', () => {
		expect(plotRect(300, 200, false, ['1,000'])).toEqual({
			x: 0,
			y: PLOT_TOP_PAD,
			width: 300,
			height: 200 - PLOT_TOP_PAD,
		})
	})

	it('holds the gutter across a one-character change in the widest label', () => {
		// A nice-tick axis topping out at 8,000 (5 chars) and one at 40,000 (6)
		// reserve the same gutter, so switching between two charts in a tile (or a
		// filter shifting the magnitude by a digit) never slides the plot and its
		// right-anchored labels sideways.
		const thousands = plotRect(400, 240, true, ['0', '8,000'])

		const tenThousands = plotRect(400, 240, true, ['0', '40,000'])

		expect(tenThousands.x).toBe(thousands.x)
	})
})

describe('chartFrameSizing', () => {
	it('lets an explicit height win as a fixed pixel box', () => {
		expect(chartFrameSizing(240, '16/9')).toEqual({ mode: 'fixed', height: 240 })

		// The explicit height wins even with the ratio off.
		expect(chartFrameSizing(240, false)).toEqual({ mode: 'fixed', height: 240 })
	})

	it('derives from a live ratio, numeric or "w/h"', () => {
		expect(chartFrameSizing(undefined, '16/9')).toEqual({
			mode: 'aspect',
			ratio: 16 / 9,
			cap: true,
		})

		expect(chartFrameSizing(undefined, 2)).toEqual({ mode: 'aspect', ratio: 2, cap: true })
	})

	it('falls to fill when the ratio is off or unparseable', () => {
		expect(chartFrameSizing(undefined, false)).toEqual({ mode: 'fill' })

		expect(chartFrameSizing(undefined, 0)).toEqual({ mode: 'fill' })
	})

	it('rejects a negative "w/h" ratio, filling rather than reserving a negative box', () => {
		// `'-4/3'` is a well-typed prop value, so it must fall through to fill the
		// way its numeric twin does.
		expect(chartFrameSizing(undefined, '-4/3')).toEqual({ mode: 'fill' })

		expect(chartFrameSizing(undefined, -4 / 3)).toEqual({ mode: 'fill' })
	})
})

describe('chartFrameLayout', () => {
	it('carries a live ratio on the figure, and on the plot box beside a legend', () => {
		expect(chartFrameLayout(chartFrameSizing(undefined, '16/9'), false)).toEqual({
			sizing: { mode: 'aspect-fill', ratio: 16 / 9 },
			aspect: 16 / 9,
		})

		expect(chartFrameLayout(chartFrameSizing(undefined, '16/9'), true)).toEqual({
			sizing: { mode: 'aspect', ratio: 16 / 9, cap: true },
		})
	})

	// The figure carries `aspect` as a CSS `aspect-ratio` and the plot resolves
	// its height from the ratio, so a negative one would both drop the
	// declaration and give the drawing a negative `viewBox` height.
	it('rejects a negative "w/h" ratio on both the figure and the plot box', () => {
		expect(chartFrameLayout(chartFrameSizing(undefined, '-4/3'), false)).toEqual({
			sizing: { mode: 'fill' },
		})

		expect(chartFrameLayout(chartFrameSizing(undefined, '-4/3'), true)).toEqual({
			sizing: { mode: 'fill' },
		})
	})

	it('leaves a fixed or a content frame as it is', () => {
		const content = { mode: 'content', hMargin: 8, vMargin: 8 } as const

		expect(chartFrameLayout(chartFrameSizing(240, '16/9'), false)).toEqual({
			sizing: { mode: 'fixed', height: 240 },
		})

		expect(chartFrameLayout(content, false)).toEqual({ sizing: content })
	})
})

describe('ladderBox', () => {
	it('gives a ratio box its share of the height at the floor of the width', () => {
		const sizing = chartFrameSizing(undefined, 2)

		expect(ladderBox(sizing, 400, 200)).toEqual({ width: 384, height: 192 })
	})

	it('keeps a cap under the height that the ratio gives the floor', () => {
		// The ratio gives 200 px at 400 px and 192 px at the floor, 384 px. A
		// parent caps the box at 150 px, so the floor box keeps the cap.
		expect(ladderBox(chartFrameSizing(undefined, 2), 400, 150)).toEqual({
			width: 384,
			height: 150,
		})
	})

	it('keeps a fixed height at the floor of the width', () => {
		expect(ladderBox(chartFrameSizing(240, 2), 400, 240)).toEqual({ width: 384, height: 240 })
	})

	it('keeps the box of a fixed width, which does not resize', () => {
		expect(ladderBox(chartFrameSizing(undefined, 2), 400, 200, 400)).toEqual({
			width: 400,
			height: 200,
		})
	})
})

describe('framePolicy', () => {
	// A 16:9 chart whose figure carries the ratio, with a header and a stacked
	// legend.
	const layout = chartFrameLayout(chartFrameSizing(undefined, 16 / 9), false)

	const chrome = { headerLines: 1, legend: true } as const

	/** The policy at `width`, in a figure `figure` px high with `chromePx` of measured chrome. */
	const at = (width: number, figure: number, chromePx: number) =>
		framePolicy({
			sizing: layout.sizing,
			aspect: layout.aspect,
			chrome,
			beside: false,
			box: {
				width,
				height: figure - chromePx,
				natural: figure - chromePx,
				containerWidth: 0,
				containerHeight: figure,
			},
			fixedWidth: undefined,
		})

	it('keeps the box of a capped figure in each width of a step', () => {
		// A parent caps the figure at 220 px. 896 px and 1023 px share the floor 896 px,
		// whose ratio gives 504 px, so both read the cap.
		const low = at(896, 220, 80)

		const high = at(1023, 220, 80)

		expect(high.width).toBe(896)

		expect(high.height).toBe(low.height)

		expect(high.tickTarget).toBe(low.tickTarget)

		expect(high.fitHeight).toBe(low.fitHeight)
	})

	it('fits the labels to the floor figure less the measured chrome', () => {
		// The legend takes a second row, so the measured chrome is one row more
		// than the estimate. The fit keeps the measured chrome at each width.
		const ratio = 16 / 9

		const fits = [896, 960, 1023].map((width) =>
			Math.round(at(width, Math.round(width / ratio), 112).fitHeight ?? 0),
		)

		expect(new Set(fits).size).toBe(1)

		expect(fits[0]).toBe(Math.round(896 / ratio - 112))
	})

	it('keeps a capped figure beside a panel framed in each width of a step', () => {
		// A 3:2 figure with a title and a `beside` legend, capped at 140 px. The
		// plot under the title is 104 px high at each width.
		const beside = chartFrameLayout(chartFrameSizing(undefined, 1.5), true, true)

		const policyAt = (width: number) =>
			framePolicy({
				sizing: beside.sizing,
				aspect: beside.aspect,
				chrome: { headerLines: 1, legend: false },
				beside: true,
				box: { width, height: 104, natural: 104, containerWidth: 0, containerHeight: 140 },
				fixedWidth: undefined,
			})

		const policies = [384, 408, 440, 447].map(policyAt)

		expect(policies.map((policy) => policy.tier)).toEqual(policies.map(() => 'compact'))

		expect(new Set(policies.map((policy) => policy.height)).size).toBe(1)
	})

	it('reads the spark tier of a square beside a panel from the box that they share', () => {
		// A 3:2 figure with a `beside` legend. The plot is a square of 150 px in a
		// body of 480 px. The spark tier drops the panel, so the plot would then
		// take the 480 px.
		const beside = chartFrameLayout(chartFrameSizing(undefined, 1.5), true, true)

		const policyAt = (containerWidth: number) =>
			framePolicy({
				sizing: beside.sizing,
				aspect: beside.aspect,
				chrome: { headerLines: 0, legend: false },
				beside: true,
				box: { width: 150, height: 150, natural: 150, containerWidth, containerHeight: 150 },
				fixedWidth: undefined,
			})

		expect(policyAt(480).tier).not.toBe('spark')

		expect(policyAt(0).tier).toBe('spark')
	})

	it('reads the spark tier from the box that a side legend shares', () => {
		// A pie with callouts fits its height to its width. The panel leaves the plot
		// 158 px of a 480 px body. The spark tier drops the panel, so the plot would
		// then take the 480 px.
		const content = chartFrameLayout({ mode: 'content', hMargin: 0, vMargin: 0 }, true, true)

		const policyAt = (width: number, containerWidth: number) =>
			framePolicy({
				sizing: content.sizing,
				aspect: content.aspect,
				chrome: { headerLines: 0, legend: false },
				beside: true,
				box: { width, height: 200, natural: 200, containerWidth, containerHeight: 0 },
				fixedWidth: undefined,
			})

		expect(policyAt(158, 480).tier).not.toBe('spark')

		expect(policyAt(158, 0).tier).toBe('spark')

		expect(policyAt(158, 158).tier).toBe('spark')
	})
})
