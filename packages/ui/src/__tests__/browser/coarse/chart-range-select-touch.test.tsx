import { describe, expect, it, vi } from 'vitest'
import { commands } from 'vitest/browser'
import { BarChart } from '../../../modules/chart'
import { renderUI, screen } from '../../helpers'

/**
 * A finger on a chart that takes a range. A sideways swipe draws the range, and
 * a swipe up scrolls the box around the chart. The jsdom half is in
 * `modules/chart-range-select.test.tsx`.
 *
 * Rides the coarse instance because only a real touch through the input
 * pipeline of the browser reads `touch-action`.
 */
describe('chart range select with a finger (real browser)', () => {
	const rows = ['Jan', 'Feb', 'Mar', 'Apr', 'May'].map((month, at) => ({ month, a: 10 + at }))

	const HIT = '[data-slot="chart-hit"]'

	function setup() {
		const onRange = vi.fn()

		const onClick = vi.fn()

		renderUI(
			<div data-testid="scroller" className="h-[400px] overflow-y-auto">
				<div className="h-[1600px]">
					<BarChart
						aria-label="Signups"
						data={rows}
						series={[{ xKey: 'month', yKey: 'a', yName: 'A' }]}
						width={350}
						onCategoryRangeSelect={onRange}
						onCategoryClick={onClick}
					/>
				</div>
			</div>,
		)

		return { onRange, onClick, scroller: screen.getByTestId('scroller') }
	}

	it('selects on a sideways swipe, and scrolls nothing when the finger then drifts', async () => {
		const { onRange, onClick, scroller } = setup()

		await commands.swipeTouch(HIT, { x: 0.3, y: 0.5 }, [
			{ x: 0.5, y: 0.5 },
			{ x: 0.7, y: 0.3 },
			{ x: 0.7, y: 0.1 },
		])

		expect(onRange).toHaveBeenCalledExactlyOnceWith(['Feb', 'Mar', 'Apr'], {
			pointerType: 'touch',
			count: 1,
		})

		expect(onClick).not.toHaveBeenCalled()

		expect(scroller.scrollTop).toBe(0)
	})

	it('scrolls on a swipe up, and selects nothing', async () => {
		const { onRange, onClick, scroller } = setup()

		await commands.swipeTouch(HIT, { x: 0.5, y: 0.9 }, [
			{ x: 0.5, y: 0.6 },
			{ x: 0.5, y: 0.3 },
			{ x: 0.5, y: 0.1 },
		])

		await vi.waitFor(() => expect(scroller.scrollTop).toBeGreaterThan(0))

		expect(onRange).not.toHaveBeenCalled()

		expect(onClick).not.toHaveBeenCalled()
	})
})
