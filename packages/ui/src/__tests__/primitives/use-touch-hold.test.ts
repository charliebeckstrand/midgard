import { renderHook } from '@testing-library/react'
import type { PointerEvent } from 'react'
import { describe, expect, vi } from 'vitest'
import { useTouchHold } from '../../primitives/touch/use-touch-hold'
import { TOUCH_TAP_THRESHOLD } from '../../primitives/touch/use-touch-tap'
import { it, onFakeClock } from '../helpers/fake-clock'

const target = document.createElement('div')

function press(clientX: number, clientY: number, extra: Record<string, unknown> = {}) {
	return {
		pointerType: 'touch',
		pointerId: 1,
		isPrimary: true,
		button: 0,
		ctrlKey: false,
		clientX,
		clientY,
		target,
		...extra,
	} as unknown as PointerEvent
}

describe('useTouchHold', () => {
	onFakeClock()

	function setup() {
		const onHold = vi.fn()

		const { result, unmount } = renderHook(() => useTouchHold(onHold))

		return { onHold, hold: () => result.current, unmount }
	}

	it('fires with the press after the delay', async ({ clock }) => {
		const { onHold, hold } = setup()

		expect(hold().start(press(40, 60), 500)).toBe(true)

		await clock.advance(499)

		expect(onHold).not.toHaveBeenCalled()

		await clock.advance(1)

		expect(onHold).toHaveBeenCalledWith({ id: 1, x: 40, y: 60, target })
	})

	it('keeps a pending hold whose pointer moves inside the threshold', async ({ clock }) => {
		const { onHold, hold } = setup()

		hold().start(press(40, 60), 500)

		expect(hold().move(press(40 + TOUCH_TAP_THRESHOLD, 60))).toBe(false)

		await clock.advance(500)

		expect(onHold).toHaveBeenCalledOnce()
	})

	it('ends a pending hold whose pointer moves past the threshold', async ({ clock }) => {
		const { onHold, hold } = setup()

		hold().start(press(40, 60), 500)

		expect(hold().move(press(40 + TOUCH_TAP_THRESHOLD + 1, 60))).toBe(true)

		expect(hold().active()).toBe(false)

		await clock.advance(500)

		expect(onHold).not.toHaveBeenCalled()
	})

	it('ignores the moves of another pointer', async ({ clock }) => {
		const { onHold, hold } = setup()

		hold().start(press(40, 60), 500)

		expect(hold().move(press(200, 200, { pointerId: 2 }))).toBe(false)

		await clock.advance(500)

		expect(onHold).toHaveBeenCalledOnce()
	})

	it('keeps a fired hold, and its pointer, until it is canceled', async ({ clock }) => {
		const { hold } = setup()

		hold().start(press(40, 60), 500)

		await clock.advance(500)

		// A held finger moves freely: the threshold ends only a pending hold.
		expect(hold().move(press(300, 300))).toBe(false)

		expect(hold().active(1)).toBe(true)

		expect(hold().active(2)).toBe(false)

		hold().cancel()

		expect(hold().active()).toBe(false)
	})

	it('leaves the held press alone when a second finger lands', async ({ clock }) => {
		const { onHold, hold } = setup()

		hold().start(press(40, 60), 500)

		expect(hold().start(press(90, 90, { pointerId: 2, isPrimary: false }), 500)).toBe(false)

		expect(hold().active(1)).toBe(true)

		await clock.advance(500)

		expect(onHold).toHaveBeenCalledExactlyOnceWith({ id: 1, x: 40, y: 60, target })
	})

	// While a pen holds, the touch of a palm is the primary touch.
	it('leaves the held press alone when a palm lands', async ({ clock }) => {
		const { onHold, hold } = setup()

		hold().start(press(40, 60, { pointerType: 'pen' }), 500)

		expect(hold().start(press(300, 300, { pointerId: 2 }), 500)).toBe(false)

		expect(hold().active(1)).toBe(true)

		expect(hold().active(2)).toBe(false)

		await clock.advance(500)

		expect(onHold).toHaveBeenCalledExactlyOnceWith({ id: 1, x: 40, y: 60, target })
	})

	it('starts nothing from a Ctrl press', () => {
		const { hold } = setup()

		expect(hold().start(press(40, 60, { ctrlKey: true }), 500)).toBe(false)

		expect(hold().active()).toBe(false)
	})

	it('selects no text on the page while the touch holds', () => {
		const { hold } = setup()

		hold().start(press(40, 60), 500)

		expect(document.documentElement).toHaveClass('select-none')
	})

	it('does not fire after the unmount', async ({ clock }) => {
		const { onHold, hold, unmount } = setup()

		hold().start(press(40, 60), 500)

		unmount()

		await clock.advance(500)

		expect(onHold).not.toHaveBeenCalled()
	})
})
