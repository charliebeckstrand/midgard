import { beforeAll, describe, expect, it, vi } from 'vitest'
import { page } from 'vitest/browser'
import { BarChart } from '../../../modules/chart/bar-chart'
import { allBySlot, bySlot, present, renderUI } from '../../helpers'
import { measureBox } from '../../helpers/geometry/box'

// The edge of a text box can extend this far past the plot from glyph metrics.
const LABEL_SLACK = 0.6

/**
 * The intrinsic tiers resolved in a real browser, where computed layout is real:
 * a chart carves a different anatomy from each box (a full gutter and thinned
 * band when it has room, a compact-format gutter when it narrows, a floor pad where a short frame sheds its band row, and bare marks
 * at spark) and no tick label ever crosses the plot's own edge. jsdom resolves
 * none of these (no layout, no text metrics), so they live here.
 */

describe('chart intrinsic tiers (real browser)', () => {
	beforeAll(() => page.viewport(1200, 800))

	// Long month names so the band must thin, and five-figure values so the compact format visibly differs from the full.
	const MONTHS = [
		{ month: 'January', revenue: 42_000 },
		{ month: 'February', revenue: 58_000 },
		{ month: 'March', revenue: 47_000 },
		{ month: 'April', revenue: 63_000 },
		{ month: 'May', revenue: 71_000 },
		{ month: 'June', revenue: 68_000 },
	]

	const chart = (width: number, height: number, priorityAxis?: 'x' | 'y') => (
		<BarChart
			aria-label="Revenue by month"
			data={MONTHS}
			series={[{ xKey: 'month', yKey: 'revenue', yName: 'Revenue' }]}
			width={width}
			height={height}
			priorityAxis={priorityAxis}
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

	it('labels one axis of a compact frame, and keeps the gridlines', () => {
		const { container } = renderUI(chart(300, 190))

		// The category axis names the bars, so it keeps its labels.
		expect(axisTexts(container, 'chart-axis-x').length).toBeGreaterThan(0)

		expect(bySlot(container, 'chart-axis-y')).toBeNull()

		expect(bySlot(container, 'chart-grid-lines')).not.toBeNull()

		// The value gutter gives its width to the plot: the first bar sits further
		// left than it does beside a labelled value axis.
		const firstBar = (root: HTMLElement) =>
			measureBox(present(allBySlot(root, 'chart-bar')[0], 'a bar')).left

		const labelled = renderUI(chart(300, 190, 'y'))

		expect(firstBar(container)).toBeLessThan(firstBar(labelled.container) - 16)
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

	it('thins the band labels of a compact frame, each whole and centered under its bar', () => {
		const { container } = renderUI(chart(300, 190))

		const band = axisTexts(container, 'chart-axis-x')

		// The widest label sets the thinning, so some labels drop and each kept
		// label draws whole.
		expect(band.length).toBeGreaterThan(1)

		expect(band.length).toBeLessThan(MONTHS.length)

		for (const text of band) {
			expect(text).toHaveAttribute('text-anchor', 'middle')

			expect(text.textContent).not.toContain('…')
		}

		// Two neighbors never meet.
		for (const [index, text] of band.entries()) {
			const next = band[index + 1]

			if (next) expect(measureBox(text).right).toBeLessThan(measureBox(next).left)
		}

		expectClearsHorizontally(container, 'chart-axis-x')
	})

	it('drops the band row of a short frame yet clears the floor value label', () => {
		// A wide, short box: compact by height, the band row shed, the value gutter
		// kept. The floor tick label needs its lower half below the plot floor, which
		// the floor pad reserves, so it stays inside the SVG instead of clipping.
		const { container } = renderUI(chart(700, 112))

		expect(bySlot(container, 'chart')).toHaveAttribute('data-tier', 'compact')

		// No band labels: the row is gone.
		expect(axisTexts(container, 'chart-axis-x')).toHaveLength(0)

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

	it('thins the band and keeps full-format ticks in a standard frame', () => {
		// A standard-but-not-wide frame, where the six long month names still collide
		// and thin: a wider frame would simply fit them all, which is not the case
		// under test here.
		const { container } = renderUI(chart(420, 280))

		const band = axisTexts(container, 'chart-axis-x')

		// More than the two ends, fewer than all six long labels: thinned.
		expect(band.length).toBeGreaterThan(2)

		expect(band.length).toBeLessThan(MONTHS.length)

		// Full format returns past the compact width: a grouping comma appears.
		const gutter = axisTexts(container, 'chart-axis-y').map((text) => text.textContent ?? '')

		expect(gutter.some((label) => label.includes(','))).toBe(true)

		expect(bySlot(container, 'chart-grid-lines')).not.toBeNull()

		expectClearsHorizontally(container, 'chart-axis-x')
	})
})
