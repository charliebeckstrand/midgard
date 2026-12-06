import { describe, expect, it, vi } from 'vitest'
import { commands } from 'vitest/browser'
import { RangeSlider } from '../../../components/slider'
import { frames, renderUI, screen } from '../../helpers'

/**
 * A finger on a RangeSlider. The root keeps the pan along the block axis (`hannou.drag.horizontal`),
 * so a vertical swipe from each part of the slider scrolls the page and moves no thumb. A press
 * moves a thumb only when it has an intent from `createAxisGate`: a swipe along the track drags the
 * thumb nearest to where it landed, and a tap moves that thumb on the release. The mouse grabs on
 * the press, and `browser/range-slider-step-grid.test.tsx` and `browser/range-slider-read-only.test.tsx`
 * hold that half.
 *
 * Rides the coarse instance because only a real touch through the input pipeline of the browser
 * reads `touch-action`, and can cancel the pointer.
 */
describe('RangeSlider with a finger (real browser)', () => {
	const ROOT = '[data-slot="slider-range"]'

	function renderInScroller(props: Parameters<typeof RangeSlider>[0] = {}) {
		const onValueChange = vi.fn()

		renderUI(
			<div data-testid="scroller" className="h-40 overflow-y-auto">
				<div className="h-[600px] w-80 p-4">
					<RangeSlider
						aria-label="Price"
						defaultValue={[20, 80]}
						onValueChange={onValueChange}
						{...props}
					/>
				</div>
			</div>,
		)

		return { onValueChange, scroller: screen.getByTestId('scroller') }
	}

	it('scrolls the page on a vertical swipe and moves no thumb, on the track and on a thumb', async () => {
		const { onValueChange, scroller } = renderInScroller()

		// Off the thumbs, where the press used to move the nearest thumb on the touch-down.
		await commands.swipeTouch(ROOT, { x: 0.5, y: 0.5 }, [
			{ x: 0.5, y: -1 },
			{ x: 0.5, y: -3 },
			{ x: 0.5, y: -5 },
		])

		await expect.poll(() => scroller.scrollTop).toBeGreaterThan(0)

		scroller.scrollTop = 0

		// On the start thumb.
		await commands.swipeTouch(ROOT, { x: 0.2, y: 0.5 }, [
			{ x: 0.2, y: -1 },
			{ x: 0.2, y: -3 },
			{ x: 0.2, y: -5 },
		])

		await expect.poll(() => scroller.scrollTop).toBeGreaterThan(0)

		expect(onValueChange).not.toHaveBeenCalled()
	})

	it('drags the thumb nearest to the touch-down on a swipe along the track', async () => {
		const onDragStart = vi.fn()

		const onDragEnd = vi.fn()

		const { onValueChange, scroller } = renderInScroller({ onDragStart, onDragEnd })

		// The finger lands nearer the start thumb, and swipes toward the inline start.
		await commands.swipeTouch(ROOT, { x: 0.4, y: 0.5 }, [
			{ x: 0.3, y: 0.5 },
			{ x: 0.2, y: 0.55 },
			{ x: 0.1, y: 0.5 },
		])

		await frames()

		const [lo, hi] = onValueChange.mock.lastCall?.[0] ?? []

		expect(lo).toBeLessThan(20)

		expect(hi).toBe(80)

		expect(onDragStart).toHaveBeenCalledExactlyOnceWith(0)

		expect(onDragEnd).toHaveBeenCalledExactlyOnceWith(0)

		expect(scroller.scrollTop).toBe(0)
	})

	it('keeps dragging a swipe that starts along the track and then turns along the block axis', async () => {
		const { onValueChange, scroller } = renderInScroller()

		await commands.swipeTouch(ROOT, { x: 0.75, y: 0.5 }, [
			{ x: 0.85, y: 0.5 },
			{ x: 0.9, y: 1 },
			{ x: 0.95, y: 3 },
		])

		await frames()

		expect(onValueChange.mock.lastCall?.[0][1]).toBeGreaterThan(80)

		expect(scroller.scrollTop).toBe(0)
	})

	it('moves the nearest thumb on the release of a tap', async () => {
		const { onValueChange } = renderInScroller()

		await commands.tapPointer(ROOT, { x: 0.9, y: 0.5 })

		await frames()

		const [lo, hi] = onValueChange.mock.lastCall?.[0] ?? []

		expect(lo).toBe(20)

		expect(hi).toBeGreaterThan(80)

		expect(document.activeElement).toHaveAttribute('aria-label', 'Range end')
	})
})
