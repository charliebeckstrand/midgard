import { describe, expect, it, vi } from 'vitest'
import { commands } from 'vitest/browser'
import { ColorPanel } from '../../../components/color'
import { frames, renderUI, screen } from '../../helpers'

/**
 * A swipe of a finger on the hue and the alpha tracks of a ColorPanel. A track drags along the
 * inline axis only, so it keeps the vertical pan of the page (`hannou.drag.horizontal`). A sideways
 * swipe sets the channel, a tap sets the channel under it, and a vertical swipe that starts on a
 * track scrolls the box around the panel. The area drags along both axes, so a vertical swipe on
 * it sets the color and scrolls nothing. The jsdom half is in `components/use-color-drag.test.ts`.
 *
 * Rides the coarse instance because only a real touch through the input pipeline of the browser
 * reads `touch-action`, and can cancel the pointer.
 */
/**
 * The slack of a hue, in degrees. The touch point is a whole CSS px on the track, and the input
 * rounds the hue to a whole degree, so the value can miss the fraction of the track by a step.
 */
const HUE_SLACK = 2

/** The slack of an alpha: the same rounding, on the step of 0.01 that the input keeps. */
const ALPHA_SLACK = 0.02

describe('ColorPanel tracks under a finger (real browser)', () => {
	const HUE = '[data-slot="color-slider"][data-channel="hue"]'

	const ALPHA = '[data-slot="color-slider"][data-channel="alpha"]'

	const AREA = '[data-slot="color-area"]'

	const input = (channel: 'hue' | 'alpha') =>
		document.querySelector<HTMLInputElement>(
			`[data-slot="color-slider"][data-channel="${channel}"] input`,
		)

	/** A panel in a box that scrolls along the block axis. */
	const renderInScroller = (onValueChange = vi.fn()) => {
		renderUI(
			<div data-testid="scroller" className="h-60 overflow-y-auto">
				<div className="h-[1200px] p-4">
					<ColorPanel alpha defaultValue="#ff0000" onValueChange={onValueChange} />
				</div>
			</div>,
		)

		return { scroller: screen.getByTestId('scroller'), onValueChange }
	}

	it('sets the hue with a sideways swipe on the track', async () => {
		renderInScroller()

		await commands.swipeTouch(HUE, { x: 0.1, y: 0.5 }, [
			{ x: 0.2, y: 0.5 },
			{ x: 0.35, y: 0.5 },
			{ x: 0.5, y: 0.5 },
		])

		await frames()

		expect(Number(input('hue')?.value)).toBeNear(180, HUE_SLACK)
	})

	it('sets the alpha with a sideways swipe that starts on the wash of the track', async () => {
		renderInScroller()

		await commands.swipeTouch(ALPHA, { x: 0.9, y: 0.5 }, [
			{ x: 0.8, y: 0.5 },
			{ x: 0.6, y: 0.5 },
			{ x: 0.25, y: 0.5 },
		])

		await frames()

		expect(Number(input('alpha')?.value)).toBeNear(0.25, ALPHA_SLACK)
	})

	it('keeps dragging a swipe that starts sideways and then turns along the block axis', async () => {
		const { scroller } = renderInScroller()

		await commands.swipeTouch(HUE, { x: 0.1, y: 0.5 }, [
			{ x: 0.3, y: 0.5 },
			{ x: 0.4, y: 1 },
			{ x: 0.5, y: 3 },
		])

		await frames()

		expect(Number(input('hue')?.value)).toBeNear(180, HUE_SLACK)

		expect(scroller.scrollTop).toBe(0)
	})

	it('sets the hue under a tap', async () => {
		renderInScroller()

		await commands.tapPointer(HUE, { x: 0.5, y: 0.5 })

		await frames()

		expect(Number(input('hue')?.value)).toBeNear(180, HUE_SLACK)

		expect(document.activeElement).toBe(input('hue'))
	})

	it.each([
		['hue', HUE],
		['alpha', ALPHA],
	])('scrolls the box on a vertical swipe from the %s track', async (_name, track) => {
		const { scroller, onValueChange } = renderInScroller()

		await commands.swipeTouch(track, { x: 0.5, y: 0.5 }, [
			{ x: 0.5, y: -1 },
			{ x: 0.5, y: -3 },
			{ x: 0.5, y: -5 },
		])

		await expect.poll(() => scroller.scrollTop).toBeGreaterThan(0)

		expect(onValueChange).not.toHaveBeenCalled()
	})

	it('keeps each pan of the area, so a vertical swipe on it sets the color', async () => {
		const { scroller, onValueChange } = renderInScroller()

		await commands.swipeTouch(AREA, { x: 0.5, y: 0.2 }, [
			{ x: 0.5, y: 0.4 },
			{ x: 0.5, y: 0.6 },
			{ x: 0.5, y: 0.8 },
		])

		await frames()

		expect(onValueChange).toHaveBeenCalled()

		expect(scroller.scrollTop).toBe(0)
	})
})
