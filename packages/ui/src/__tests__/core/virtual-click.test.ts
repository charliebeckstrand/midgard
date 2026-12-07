import { afterEach, describe, expect, it, vi } from 'vitest'
import { isVirtualClick } from '../../core/virtual-click'

/** A click with the fields that tell its input. */
function click(init: { detail: number; pointerType?: string; buttons?: number }): MouseEvent {
	const event = new MouseEvent('click', { detail: init.detail, buttons: init.buttons ?? 0 })

	if (init.pointerType !== undefined) {
		Object.defineProperty(event, 'pointerType', { value: init.pointerType })
	}

	return event
}

describe('isVirtualClick', () => {
	afterEach(() => {
		vi.unstubAllGlobals()
		vi.restoreAllMocks()
	})

	it('is true for the click of a key, which has no count', () => {
		expect(isVirtualClick(click({ detail: 0 }))).toBe(true)
	})

	it('is false for the click of a pointer', () => {
		expect(isVirtualClick(click({ detail: 1, pointerType: 'mouse' }))).toBe(false)
	})

	// TalkBack sends a double tap as a click with a count, a pointer type, and
	// the primary button down.
	it('is true for a TalkBack double tap on Android', () => {
		vi.stubGlobal('navigator', { ...navigator, userAgentData: { platform: 'Android' } })

		expect(isVirtualClick(click({ detail: 1, pointerType: 'touch', buttons: 1 }))).toBe(true)
	})
})
