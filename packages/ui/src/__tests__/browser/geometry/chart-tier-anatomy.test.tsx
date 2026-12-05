import { beforeAll, describe, expect, it, vi } from 'vitest'
import { page } from 'vitest/browser'
import { BarChart } from '../../../modules/chart/bar-chart'
import { FLOOR_LABEL_PAD, X_AXIS_HEIGHT } from '../../../modules/chart/engine/chart-constants'
import { allBySlot, bySlot, present, renderUI } from '../../helpers'
import { measureBox } from '../../helpers/geometry/box'
import { PIXEL } from '../../helpers/geometry/tolerance'

// The edge of a text box can extend this far past the plot from glyph metrics.
const LABEL_SLACK = 0.6

/**
 * The intrinsic tiers resolved in a real browser, where computed layout is real:
 * a chart carves a different anatomy from each box (a full gutter and each
 * name when it has room, a compact-format gutter when it narrows, one axis of
 * labels where the names cannot keep a legible cut beside the gutter, and bare
 * marks at spark) and no tick label ever crosses the plot's own edge. jsdom resolves
 * none of these (no layout, no text metrics), so they live here.
 */

describe('chart intrinsic tiers (real browser)', () => {
	beforeAll(() => page.viewport(1200, 800))

	// Long month names so the band must cut them, and five-figure values so the compact format visibly differs from the full.
	const MONTHS = [
		{ month: 'January', revenue: 42_000 },
		{ month: 'February', revenue: 58_000 },
		{ month: 'March', revenue: 47_000 },
		{ month: 'April', revenue: 63_000 },
		{ month: 'May', revenue: 71_000 },
		{ month: 'June', revenue: 68_000 },
	]

	const chart = (width: number, height: number, priority?: 'x' | 'y' | false) => (
		<BarChart
			aria-label="Revenue by month"
			data={MONTHS}
			series={[{ xKey: 'month', yKey: 'revenue', yName: 'Revenue' }]}
			width={width}
			height={height}
			axes={{ priority }}
		/>
	)

	/** The tick `<text>` labels inside a named axis group. */
	const axisTexts = (container: HTMLElement, slot: string) => [
		...(bySlot(container, slot)?.querySelectorAll('text') ?? []),
	]

	/** Asserts that every axis label sits inside the horizontal span of the plot SVG. */
	const expectClearsHorizontally = vi.defineHelper((container: HTMLElement, slot: string) => {
		const svg = bySlot(container, 'chart-plot')?.querySelector('svg')

		if (!svg) throw new Error('expected the plot drawing')

		const frame = measureBox(svg)

		// The check reads the horizontal edges only.
		for (const text of axisTexts(container, slot)) {
			expect(svg).toContainBox(
				{ ...measureBox(text), top: frame.top, bottom: frame.bottom },
				{ tolerance: LABEL_SLACK },
			)
		}
	})

	it('publishes the resolved tier on the chart root', () => {
		const spark = renderUI(chart(140, 100))
		expect(bySlot(spark.container, 'chart')).toHaveAttribute('data-tier', 'spark')

		const compact = renderUI(chart(300, 190))
		expect(bySlot(compact.container, 'chart')).toHaveAttribute('data-tier', 'compact')

		const standard = renderUI(chart(520, 300))
		expect(bySlot(standard.container, 'chart')).toHaveAttribute('data-tier', 'standard')

		const expanded = renderUI(chart(760, 420))
		expect(bySlot(expanded.container, 'chart')).toHaveAttribute('data-tier', 'expanded')
	})

	it('strips a spark frame to bare marks (no axes, no gridlines)', () => {
		const { container } = renderUI(chart(140, 100))

		expect(allBySlot(container, 'chart-bar').length).toBeGreaterThan(0)

		expect(bySlot(container, 'chart-axis-y')).toBeNull()

		expect(bySlot(container, 'chart-axis-x')).toBeNull()

		expect(bySlot(container, 'chart-grid-lines')).toBeNull()
	})

	it('labels one axis of a compact frame where the names cannot keep a legible cut', () => {
		const { container } = renderUI(chart(320, 190))

		// Six names in 320px cut to stubs beside the value gutter, and alone too,
		// so the value axis keeps its labels and the gridlines stay.
		expect(axisTexts(container, 'chart-axis-x')).toHaveLength(0)

		expect(axisTexts(container, 'chart-axis-y').length).toBeGreaterThan(0)

		expect(bySlot(container, 'chart-grid-lines')).not.toBeNull()

		// The band row gives its height to the plot: the bars reach lower in the
		// drawing than they do above a band row of short names that fit.
		const floor = (root: HTMLElement) => {
			const svg = present(bySlot(root, 'chart-plot')?.querySelector('svg'), 'the plot drawing')

			return (
				measureBox(present(allBySlot(root, 'chart-bar')[0], 'a bar')).bottom - measureBox(svg).top
			)
		}

		const short = renderUI(
			<BarChart
				aria-label="Revenue by month"
				data={MONTHS.map((row) => ({ ...row, month: row.month.slice(0, 3) }))}
				series={[{ xKey: 'month', yKey: 'revenue', yName: 'Revenue' }]}
				width={320}
				height={190}
			/>,
		)

		expect(axisTexts(short.container, 'chart-axis-x').length).toBeGreaterThan(0)

		expect(floor(container) - floor(short.container)).toBeNear(
			X_AXIS_HEIGHT - FLOOR_LABEL_PAD,
			PIXEL,
		)

		// `priority={false}` chooses no axis, but the band row with no labels
		// gives its height to the plot too.
		const unchosen = renderUI(chart(320, 190, false))

		expect(floor(unchosen.container)).toBeNear(floor(container), PIXEL)
	})

	it('keeps a compact gutter but compacts its number format', () => {
		const { container } = renderUI(chart(300, 190, 'y'))

		const gutter = axisTexts(container, 'chart-axis-y')

		expect(gutter.length).toBeGreaterThan(0)

		// Five-figure ticks read compactly (e.g. "60K"), so the gutter stays narrow;
		// a full-format tick would carry a grouping comma.
		const labels = gutter.map((text) => text.textContent ?? '')

		expect(labels.some((label) => /\d+(\.\d+)?K/.test(label))).toBe(true)

		expect(labels.every((label) => !label.includes(','))).toBe(true)

		expectClearsHorizontally(container, 'chart-axis-y')
	})

	it('cuts the names that do not fit whole, each kept and centered under its bar', () => {
		// The labels decide at a step of the ladder of the chart widths. Six names
		// have no legible cut at 448px and fit whole at 512px, so no step cuts
		// them. At 512px, a seventh name makes the room that cuts them.
		const months = [...MONTHS, { month: 'July', revenue: 66_000 }]

		const { container } = renderUI(
			<BarChart
				aria-label="Revenue by month"
				data={months}
				series={[{ xKey: 'month', yKey: 'revenue', yName: 'Revenue' }]}
				width={512}
				height={190}
			/>,
		)

		const band = axisTexts(container, 'chart-axis-x')

		// Names never thin: each one draws, whole or cut to its room.
		expect(band).toHaveLength(months.length)

		expect(band.some((text) => text.textContent?.endsWith('…'))).toBe(true)

		for (const text of band) expect(text).toHaveAttribute('text-anchor', 'middle')

		// Two neighbors never meet.
		for (const [index, text] of band.entries()) {
			const next = band[index + 1]

			if (next) expect(measureBox(text).right).toBeLessThan(measureBox(next).left)
		}

		expectClearsHorizontally(container, 'chart-axis-x')
	})

	it('keeps the band row of a short frame where its names fit, and clears the floor value label', () => {
		// A wide, short box: compact by height, but each name fits, so both axes
		// keep their labels. The floor tick label stays inside the SVG.
		const { container } = renderUI(chart(700, 112))

		expect(bySlot(container, 'chart')).toHaveAttribute('data-tier', 'compact')

		expect(axisTexts(container, 'chart-axis-x')).toHaveLength(MONTHS.length)

		const gutter = axisTexts(container, 'chart-axis-y')

		expect(gutter.length).toBeGreaterThan(0)

		const svg = present<SVGSVGElement>(
			bySlot(container, 'chart-plot')?.querySelector('svg'),
			'the chart-plot svg',
		)

		const bottom = svg.getBoundingClientRect().bottom

		// Every gutter label, the floor one included, sits inside the SVG's bottom edge.
		for (const text of gutter) {
			expect(text.getBoundingClientRect().bottom).toBeLessThanOrEqual(bottom + 0.6)
		}
	})

	it('keeps each name and full-format ticks in a standard frame', () => {
		const { container } = renderUI(chart(560, 300))

		// Names never thin: each one draws beside the value gutter.
		expect(axisTexts(container, 'chart-axis-x')).toHaveLength(MONTHS.length)

		// Full format returns past the compact width: a grouping comma appears.
		const gutter = axisTexts(container, 'chart-axis-y').map((text) => text.textContent ?? '')

		expect(gutter.some((label) => label.includes(','))).toBe(true)

		expect(bySlot(container, 'chart-grid-lines')).not.toBeNull()

		expectClearsHorizontally(container, 'chart-axis-x')
	})
})
