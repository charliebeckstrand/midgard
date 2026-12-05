import { afterEach, describe, expect, it, vi } from 'vitest'
import { focusFromInput } from '../../../primitives/focus/focus-from-input'
import { __resetLastInput } from '../../../utilities/last-input'

afterEach(__resetLastInput)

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

	it.each([
		['a text field', () => document.createElement('input')],
		['a search field', () => Object.assign(document.createElement('input'), { type: 'search' })],
		['a text area', () => document.createElement('textarea')],
	])('asks for the focus ring on %s after a press of a pointer', (_name, create) => {
		const element = document.body.appendChild(create())

		const focus = vi.spyOn(element, 'focus')

		document.body.dispatchEvent(
			new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }),
		)

		focusFromInput(element, { preventScroll: true })

		expect(focus).toHaveBeenCalledWith({ preventScroll: true, focusVisible: true })

		expect(document.activeElement).toBe(element)
	})

	it.each([
		['a select', () => document.createElement('select')],
		[
			'a read-only text field',
			() => Object.assign(document.createElement('input'), { readOnly: true }),
		],
	])('asks for no focus ring on %s after a press of a pointer', (_name, create) => {
		const element = document.body.appendChild(create())

		const focus = vi.spyOn(element, 'focus')

		document.body.dispatchEvent(
			new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }),
		)

		focusFromInput(element)

		expect(focus).toHaveBeenCalledWith({ focusVisible: false })
	})

	it('asks for the focus ring on a text field after a key press', () => {
		const element = document.body.appendChild(document.createElement('input'))

		const focus = vi.spyOn(element, 'focus')

		document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }))

		focusFromInput(element)

		expect(focus).toHaveBeenCalledWith({ focusVisible: true })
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
