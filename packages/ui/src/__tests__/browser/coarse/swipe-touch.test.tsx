import { describe, expect, it, vi } from 'vitest'
import { commands } from 'vitest/browser'
import { renderUI, screen } from '../../helpers'

/**
 * The `swipeTouch` command of `vitest.browser.config.ts`. The finger rests before it lifts, so
 * a swipe starts no fling. Chromium suppresses the tap of a touch that stops a fling. When
 * a swipe started a fling, the next tap on the shared page of the instance thus came with no
 * click, and the case of that tap failed in another file.
 *
 * A swipe that fails after its touch start lifts its finger with a cancel. A finger that stays
 * down stays down for each later file of the instance.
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

	it('lifts its finger when it fails after the touch start, so the next tap is one finger', async () => {
		const onClick = vi.fn()

		const down = new Set<number>()

		const lift = (event: { pointerId: number }) => down.delete(event.pointerId)

		renderUI(
			<button
				type="button"
				className="h-11 w-24"
				onClick={onClick}
				onPointerDown={(event) => down.add(event.pointerId)}
				onPointerUp={lift}
				onPointerCancel={lift}
			>
				Save
			</button>,
		)

		// The command cannot read a null point, so it fails after the touch start, as a failure
		// of a touch move does.
		await expect(
			commands.swipeTouch('button', { x: 0.5, y: 0.5 }, [null as never]),
		).rejects.toThrow()

		// A finger that stays down keeps its pointer here, and the next tap reads as that finger.
		await expect.poll(() => [...down]).toEqual([])

		await commands.tapPointer('button')

		await expect.poll(() => onClick.mock.calls.length).toBe(1)

		expect([...down]).toEqual([])
	})
})
