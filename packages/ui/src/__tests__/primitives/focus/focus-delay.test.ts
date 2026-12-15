import { afterEach, describe, expect, it } from 'vitest'
import { delayFocus } from '../../../primitives/focus/focus-delay'
import { __resetLastInput } from '../../../utilities/last-input'

/** A button in the document. */
function button(): HTMLButtonElement {
	const element = document.createElement('button')

	document.body.append(element)

	return element
}

afterEach(() => {
	document.body.replaceChildren()

	__resetLastInput()
})

describe('delayFocus', () => {
	it('moves no focus until the call', () => {
		const from = button()

		const target = button()

		from.focus()

		const land = delayFocus(() => target, { from: () => from })

		expect(document.activeElement).toBe(from)

		land()

		expect(document.activeElement).toBe(target)
	})

	it('moves the focus one time', () => {
		const from = button()

		const target = button()

		from.focus()

		const land = delayFocus(() => target, { from: () => from })

		land()

		from.focus()

		land()

		expect(document.activeElement).toBe(from)
	})

	it('moves no focus after cancel', () => {
		const from = button()

		const target = button()

		from.focus()

		const land = delayFocus(() => target, { from: () => from })

		land.cancel()

		land()

		expect(document.activeElement).toBe(from)
	})

	it('keeps a focus that the reader moved to a different element', () => {
		const from = button()

		const moved = button()

		const target = button()

		from.focus()

		const land = delayFocus(() => target, { from: () => from })

		moved.focus()

		land()

		expect(document.activeElement).toBe(moved)
	})

	it('moves a focus that dropped to the body', () => {
		const from = button()

		const target = button()

		from.focus()

		const land = delayFocus(() => target, { from: () => from })

		from.remove()

		expect(document.activeElement).toBe(document.body)

		land()

		expect(document.activeElement).toBe(target)
	})

	it('reads the target and the holder at the call', () => {
		const from = button()

		const target = button()

		let ready: HTMLElement | null = null

		const land = delayFocus(() => ready, { from: () => from })

		from.focus()

		ready = target

		land()

		expect(document.activeElement).toBe(target)
	})

	it('moves no focus to a target that is absent or not in the document', () => {
		const from = button()

		const detached = document.createElement('button')

		from.focus()

		delayFocus(() => null, { from: () => from })()

		delayFocus(() => detached, { from: () => from })()

		expect(document.activeElement).toBe(from)
	})

	it('focuses with no scroll by default, and with a scroll on request', () => {
		const from = button()

		const target = button()

		const calls: (FocusOptions | undefined)[] = []

		for (const element of [from, target]) {
			const focus = element.focus.bind(element)

			element.focus = (options) => {
				calls.push(options)

				focus(options)
			}
		}

		from.focus()

		calls.length = 0

		delayFocus(() => target, { from: () => from })()

		delayFocus(() => from, { from: () => target, preventScroll: false })()

		expect(calls).toEqual([{ preventScroll: true }, { preventScroll: false }])

		expect(document.activeElement).toBe(from)
	})

	it('shows no focus ring after a press', () => {
		const from = button()

		const target = button()

		const calls: (FocusOptions | undefined)[] = []

		const focus = target.focus.bind(target)

		target.focus = (options) => {
			calls.push(options)

			focus(options)
		}

		document.body.dispatchEvent(
			new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }),
		)

		from.focus()

		delayFocus(() => target, { from: () => from })()

		expect(calls).toEqual([{ preventScroll: true, focusVisible: false }])
	})
})
