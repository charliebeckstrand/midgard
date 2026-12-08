import { describe, expect, it } from 'vitest'
import { commands } from 'vitest/browser'
import type { HeatmapChartSeries } from '../../../modules/chart'
import { HeatmapChart } from '../../../modules/chart'
import { getSlot, renderUI, screen } from '../../helpers'

/**
 * A swipe of a finger on the range legend of a heatmap. The bar keeps the pan
 * across its axis (`k.drag` of the chart kata, from `hannou.drag`), so a swipe
 * across the bar scrolls the box around it. A swipe along the bar scrubs it. A
 * side bar lies flat in a narrow box and stands beside the plot from the `sm`
 * container breakpoint, and its pan turns with it. The jsdom half, with the
 * press gate of `createAxisGate`, is in `modules/chart-touch-hold.test.tsx`.
 *
 * Rides the coarse instance because only a real touch through the input
 * pipeline of the browser reads `touch-action`, and a container query lays
 * out the bar.
 */
describe('range legend swipe with a finger (real browser)', () => {
	type Row = { day: string; hour: string; commits: number }

	const rows: Row[] = [
		{ day: 'Mon', hour: '9', commits: 0 },
		{ day: 'Mon', hour: '10', commits: 10 },
		{ day: 'Tue', hour: '9', commits: 5 },
		{ day: 'Tue', hour: '10', commits: 3 },
	]

	const series = [
		{ xKey: 'hour', yKey: 'day', colorKey: 'commits', colorRange: ['#f7fee7', '#365314'] },
	] satisfies [HeatmapChartSeries<Row>]

	const TRACK = '[data-slot="heatmap-range-track"]'

	/** Renders a heatmap `width` px wide in a box that scrolls along `axis`. */
	function renderIn(axis: 'x' | 'y', width: number) {
		const { container } = renderUI(
			<div
				data-testid="scroller"
				className={axis === 'y' ? 'h-[600px] overflow-y-auto' : 'overflow-x-auto'}
			>
				<div className={axis === 'y' ? 'h-[1200px] pt-4' : 'w-[1200px]'}>
					<HeatmapChart aria-label="Commits" data={rows} series={series} width={width} />
				</div>
			</div>,
		)

		const track = getSlot(container, 'heatmap-range-track')

		// Each value that the bar reads during a swipe.
		const reads: string[] = []

		new MutationObserver(() => reads.push(track.getAttribute('aria-valuenow') ?? '')).observe(
			track,
			{ attributeFilter: ['aria-valuenow'] },
		)

		return { track, reads, scroller: screen.getByTestId('scroller') }
	}

	it('stands from the sm breakpoint, and scrubs on a swipe along it, with no scroll', async () => {
		const { track, reads, scroller } = renderIn('y', 400)

		const box = track.getBoundingClientRect()

		expect(box.height).toBeGreaterThan(box.width)

		await commands.swipeTouch(TRACK, { x: 0.5, y: 0.9 }, [
			{ x: 0.5, y: 0.7 },
			{ x: 0.5, y: 0.5 },
			{ x: 0.5, y: 0.3 },
		])

		expect(new Set(reads).size).toBeGreaterThan(2)

		expect(scroller.scrollTop).toBe(0)
	})

	it('scrolls the box on a swipe across a standing bar, and keeps no reading', async () => {
		const { track, scroller } = renderIn('x', 400)

		const box = track.getBoundingClientRect()

		expect(box.height).toBeGreaterThan(box.width)

		await commands.swipeTouch(TRACK, { x: 0.5, y: 0.5 }, [
			{ x: -2, y: 0.5 },
			{ x: -4, y: 0.5 },
			{ x: -6, y: 0.5 },
		])

		await expect.poll(() => scroller.scrollLeft).toBeGreaterThan(0)

		expect(track).toHaveAttribute('aria-valuenow', '0')
	})

	it('lies flat below the sm breakpoint, and scrolls the box on a swipe across it', async () => {
		const { track, scroller } = renderIn('y', 300)

		const box = track.getBoundingClientRect()

		expect(box.width).toBeGreaterThan(box.height)

		await commands.swipeTouch(TRACK, { x: 0.5, y: 0.5 }, [
			{ x: 0.5, y: -2 },
			{ x: 0.5, y: -4 },
			{ x: 0.5, y: -6 },
		])

		await expect.poll(() => scroller.scrollTop).toBeGreaterThan(0)

		expect(track).toHaveAttribute('aria-valuenow', '0')
	})
})
