import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { commands } from 'vitest/browser'
import { Slider } from '../../../components/slider'
import { frames, getSlot, renderUI, screen } from '../../helpers'

/**
 * A finger on a Slider. The native range of Chromium moves its value on the touch-down, also of a
 * vertical swipe that scrolls the page, and `touch-action` does not stop it. So the host takes the
 * pointer with the touch rule of a one-axis drag (`hannou.drag.horizontal`), and the native input
 * takes none. A vertical swipe from each part of the slider scrolls the page and sets no value. A
 * swipe along the track drags the thumb, and a tap sets the value on the release. The mouse half is
 * in `browser/slider-pointer.test.tsx`.
 *
 * Rides the coarse instance because only a real touch through the input pipeline of the browser
 * reads `touch-action`, and can cancel the pointer.
 */
describe('Slider with a finger (real browser)', () => {
	const HOST = '[data-slot="slider-control"]'

	function renderInScroller(props: Parameters<typeof Slider>[0] = {}) {
		const onValueChange = vi.fn()

		const onChange = vi.fn()

		const { container } = renderUI(
			<div data-testid="scroller" className="h-40 overflow-y-auto">
				<div className="h-[600px] w-80 p-4">
					<Slider aria-label="Volume" defaultValue={50} onValueChange={onValueChange} {...props} />
				</div>
			</div>,
		)

		const input = getSlot<HTMLInputElement>(container, 'slider')

		input.addEventListener('change', onChange)

		return { onValueChange, onChange, input, scroller: screen.getByTestId('scroller') }
	}

	it('scrolls the page on a vertical swipe and sets no value, on the track and on the thumb', async () => {
		const { onValueChange, scroller } = renderInScroller()

		// Off the thumb, where the native range used to move the value on the touch-down.
		await commands.swipeTouch(HOST, { x: 0.9, y: 0.5 }, [
			{ x: 0.9, y: -1 },
			{ x: 0.9, y: -3 },
			{ x: 0.9, y: -5 },
		])

		await expect.poll(() => scroller.scrollTop).toBeGreaterThan(0)

		scroller.scrollTop = 0

		// On the thumb.
		await commands.swipeTouch(HOST, { x: 0.5, y: 0.5 }, [
			{ x: 0.5, y: -1 },
			{ x: 0.5, y: -3 },
			{ x: 0.5, y: -5 },
		])

		await expect.poll(() => scroller.scrollTop).toBeGreaterThan(0)

		expect(onValueChange).not.toHaveBeenCalled()
	})

	it('drags the thumb on a swipe along the track, and fires one change at the release', async () => {
		const { onValueChange, onChange, input, scroller } = renderInScroller()

		await commands.swipeTouch(HOST, { x: 0.5, y: 0.5 }, [
			{ x: 0.6, y: 0.5 },
			{ x: 0.7, y: 0.55 },
			{ x: 0.8, y: 0.5 },
		])

		await frames()

		expect(onValueChange.mock.lastCall?.[0]).toBeGreaterThan(70)

		expect(onChange).toHaveBeenCalledOnce()

		expect(input).toHaveFocus()

		expect(scroller.scrollTop).toBe(0)
	})

	it('keeps dragging a swipe that starts along the track and then turns along the block axis', async () => {
		const { onValueChange, scroller } = renderInScroller()

		await commands.swipeTouch(HOST, { x: 0.5, y: 0.5 }, [
			{ x: 0.6, y: 0.5 },
			{ x: 0.65, y: 1 },
			{ x: 0.7, y: 3 },
		])

		await frames()

		expect(onValueChange.mock.lastCall?.[0]).toBeGreaterThan(60)

		expect(scroller.scrollTop).toBe(0)
	})

	/** Whether each touch move that reaches the window was canceled, for the moves of one case. */
	function recordTouchMoves() {
		const canceled: boolean[] = []

		const record = (event: TouchEvent) => canceled.push(event.defaultPrevented)

		window.addEventListener('touchmove', record, { passive: true })

		onTestFinished(() => window.removeEventListener('touchmove', record))

		return canceled
	}

	// WebKit on iOS can scroll the page along the block axis while the thumb follows the finger,
	// and only a canceled touch move stops it. Chromium does not scroll there, so the case reads
	// the cancel of the moves, which each engine honors.
	it('cancels the touch moves of a drag, also those that turn, and none of a vertical swipe', async () => {
		renderInScroller()

		const canceled = recordTouchMoves()

		await commands.swipeTouch(HOST, { x: 0.5, y: 0.5 }, [
			{ x: 0.6, y: 0.5 },
			{ x: 0.65, y: 1 },
			{ x: 0.7, y: 3 },
		])

		expect(canceled.length).toBeGreaterThan(0)

		expect(canceled.at(-1)).toBe(true)

		canceled.length = 0

		await commands.swipeTouch(HOST, { x: 0.9, y: 0.5 }, [
			{ x: 0.9, y: -1 },
			{ x: 0.9, y: -3 },
			{ x: 0.9, y: -5 },
		])

		expect(canceled.length).toBeGreaterThan(0)

		expect(canceled).not.toContain(true)
	})

	it('sets the value on the release of a tap', async () => {
		const { onValueChange, input } = renderInScroller()

		await commands.tapPointer(HOST, { x: 0.9, y: 0.5 })

		await frames()

		expect(onValueChange.mock.lastCall?.[0]).toBeGreaterThan(80)

		expect(input).toHaveFocus()
	})
})
