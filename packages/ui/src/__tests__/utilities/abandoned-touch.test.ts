import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { __resetAbandonedTouches } from '../../utilities/abandoned-touch'

/** Sends a touch pointer event from `target`, as the browser does for a finger. */
function sendPointer(target: EventTarget, type: string, pointerId: number, pointerType = 'touch') {
	target.dispatchEvent(new PointerEvent(type, { pointerId, pointerType, bubbles: true }))
}

/** Sends a `touchend` or a `touchcancel` with `remaining` touches still on the screen. */
function sendTouchEnd(type: 'touchend' | 'touchcancel', remaining = 0) {
	const event = new TouchEvent(type, { bubbles: true })

	// jsdom has no `Touch` constructor, so the list is a stand-in of its length.
	Object.defineProperty(event, 'touches', { value: { length: remaining } })

	document.body.dispatchEvent(event)
}

/**
 * WebKit on iOS 27 sends no `pointerup` and no `pointercancel` for a touch
 * that becomes a native gesture. Such a touch pointer gets a `pointercancel`
 * at the last `touchend`. `last-input.ts` attaches the listeners when it
 * loads, and the setup of the suite loads it.
 */
describe('abandoned touches', () => {
	const target = document.createElement('div')

	const onCancel = vi.fn<(event: PointerEvent) => void>()

	beforeEach(() => {
		document.body.append(target)

		window.addEventListener('pointercancel', onCancel)
	})

	afterEach(() => {
		window.removeEventListener('pointercancel', onCancel)

		target.remove()

		__resetAbandonedTouches()

		onCancel.mockClear()
	})

	it.each(['touchend', 'touchcancel'] as const)(
		'cancels a touch pointer with no end at the last %s, from the target of its press',
		(type) => {
			sendPointer(target, 'pointerdown', 1)

			sendTouchEnd(type)

			expect(onCancel).toHaveBeenCalledOnce()

			const [event] = onCancel.mock.calls[0] ?? []

			expect(event).toMatchObject({ pointerId: 1, pointerType: 'touch', target })
		},
	)

	it('cancels nothing for a touch whose pointer ended', () => {
		sendPointer(target, 'pointerdown', 1)

		sendPointer(target, 'pointerup', 1)

		sendTouchEnd('touchend')

		expect(onCancel).not.toHaveBeenCalled()
	})

	it('cancels nothing more for a touch that the browser canceled', () => {
		sendPointer(target, 'pointerdown', 1)

		sendPointer(target, 'pointercancel', 1)

		sendTouchEnd('touchcancel')

		// The one cancel is the cancel of the browser.
		expect(onCancel).toHaveBeenCalledOnce()
	})

	it('waits while a touch is still on the screen', () => {
		sendPointer(target, 'pointerdown', 1)

		sendTouchEnd('touchend', 1)

		expect(onCancel).not.toHaveBeenCalled()

		sendTouchEnd('touchend')

		expect(onCancel).toHaveBeenCalledOnce()
	})

	it('cancels each abandoned pointer once', () => {
		sendPointer(target, 'pointerdown', 1)

		sendTouchEnd('touchend')

		sendTouchEnd('touchend')

		expect(onCancel).toHaveBeenCalledOnce()
	})

	it('ignores a pointer that is not a touch', () => {
		sendPointer(target, 'pointerdown', 1, 'mouse')

		sendTouchEnd('touchend')

		expect(onCancel).not.toHaveBeenCalled()
	})

	it('sends the cancel of a target that left the page from the window', () => {
		const gone = document.createElement('div')

		const onGoneCancel = vi.fn()

		gone.addEventListener('pointercancel', onGoneCancel)

		document.body.append(gone)

		sendPointer(gone, 'pointerdown', 1)

		gone.remove()

		sendTouchEnd('touchend')

		expect(onGoneCancel).not.toHaveBeenCalled()

		expect(onCancel.mock.calls[0]?.[0]).toMatchObject({ pointerId: 1, pointerType: 'touch' })
	})
})
