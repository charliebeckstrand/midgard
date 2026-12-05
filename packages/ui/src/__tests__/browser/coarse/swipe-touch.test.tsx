import { describe, expect, it, vi } from 'vitest'
import { commands } from 'vitest/browser'
import { renderUI, screen } from '../../helpers'

/**
 * The `swipeTouch` command of `vitest.browser.config.ts`. The finger rests before it lifts, so
 * a swipe starts no fling. Chromium suppresses the tap of a touch that stops a fling. When
 * a swipe started a fling, the next tap on the shared page of the instance thus came with no
 * click, and the case of that tap failed in another file.
 */
describe('swipeTouch (real browser)', () => {
	it('lets the next tap click, directly after a swipe that scrolls a box beside it', async () => {
		const onClick = vi.fn()

		renderUI(
			<>
				<div data-testid="scroller" className="h-40 overflow-y-auto">
					<div className="h-[6000px]" />
				</div>
				<button type="button" className="h-11 w-24" onClick={onClick}>
					Save
				</button>
			</>,
		)

		const scroller = screen.getByTestId('scroller')

		await commands.swipeTouch('[data-testid="scroller"]', { x: 0.5, y: 0.9 }, [
			{ x: 0.5, y: 0.7 },
			{ x: 0.5, y: 0.5 },
			{ x: 0.5, y: 0.3 },
		])

		await expect.poll(() => scroller.scrollTop).toBeGreaterThan(0)

		// A fling of the long box would still run here, and would take the tap.
		await commands.tapPointer('button')

		await expect.poll(() => onClick.mock.calls.length).toBe(1)
	})
})
