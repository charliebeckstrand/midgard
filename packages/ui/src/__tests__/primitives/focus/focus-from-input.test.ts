import { afterEach, describe, expect, it, vi } from 'vitest'
import {
	__resetLastInput,
	focusFromInput,
	lastInput,
} from '../../../primitives/focus/focus-from-input'

afterEach(__resetLastInput)

describe('lastInput', () => {
	it('is null before the first input', () => {
		expect(lastInput()).toBeNull()
	})

	it('records the pointer type of a press, and a key press as keyboard', () => {
		document.body.dispatchEvent(
			new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }),
		)

		expect(lastInput()).toBe('touch')

		document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'a' }))

		expect(lastInput()).toBe('keyboard')
	})

	it('records an input that a handler stops, because it listens in the capture phase', () => {
		const stop = (event: Event) => event.stopPropagation()

		document.body.addEventListener('pointerdown', stop)

		document.body.dispatchEvent(
			new PointerEvent('pointerdown', { bubbles: true, pointerType: 'pen' }),
		)

		document.body.removeEventListener('pointerdown', stop)

		expect(lastInput()).toBe('pen')
	})
})

describe('focusFromInput', () => {
	/** A button in the document, with a spy on its `focus`. */
	function button() {
		const element = document.body.appendChild(document.createElement('button'))

		return { element, focus: vi.spyOn(element, 'focus') }
	}

	afterEach(() => {
		document.body.replaceChildren()
	})

	it('asks for no focus ring after a press of a pointer', () => {
		const { element, focus } = button()

		document.body.dispatchEvent(
			new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }),
		)

		focusFromInput(element, { preventScroll: true })

		expect(focus).toHaveBeenCalledWith({ preventScroll: true, focusVisible: false })

		expect(document.activeElement).toBe(element)
	})

	it('leaves the ring to the browser after a key press', () => {
		const { element, focus } = button()

		document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }))

		focusFromInput(element, { preventScroll: true })

		expect(focus).toHaveBeenCalledWith({ preventScroll: true })
	})

	it('leaves the ring to the browser before the first input', () => {
		const { element, focus } = button()

		focusFromInput(element)

		expect(focus).toHaveBeenCalledWith(undefined)
	})

	it('does nothing for a missing element', () => {
		expect(() => focusFromInput(null)).not.toThrow()

		expect(() => focusFromInput(undefined)).not.toThrow()
	})
})
