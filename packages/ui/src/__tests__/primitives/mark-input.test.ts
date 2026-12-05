import { afterEach, describe, expect, it } from 'vitest'
import { takeInput } from '../../primitives/mark/mark-input'
import { __resetLastInput } from '../../utilities/last-input'

afterEach(() => {
	__resetLastInput()

	document.body.replaceChildren()
})

/** A group with one item, in the document. */
function group(): { root: HTMLElement; item: HTMLElement } {
	const root = document.createElement('div')

	const item = document.createElement('button')

	root.append(item)

	document.body.append(root)

	return { root, item }
}

/** Presses `key` on `target`, as the first press or as a repeat of a held key. */
function key(target: Element, repeat: boolean) {
	target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowRight', repeat }))
}

describe('takeInput', () => {
	it('travels on the first press of a key in the group', () => {
		const { root, item } = group()

		key(item, false)

		expect(takeInput({}, root)).toBe(true)
	})

	it('does not travel on a repeat of a held key, so the mark paints at once', () => {
		const { root, item } = group()

		key(item, false)

		const scope = {}

		expect(takeInput(scope, root)).toBe(true)

		key(item, true)

		expect(takeInput(scope, root)).toBe(false)

		key(item, true)

		expect(takeInput(scope, root)).toBe(false)
	})

	it('does not travel on the click that a repeat of a held key gives', () => {
		// A choice group selects the item that an arrow key focuses with a
		// `click()`, so the click is the last input of the travel.
		const { root, item } = group()

		key(item, true)

		item.click()

		expect(takeInput({}, root)).toBe(false)
	})

	it('travels again on the next press after the key comes up', () => {
		const { root, item } = group()

		const scope = {}

		key(item, true)

		expect(takeInput(scope, root)).toBe(false)

		item.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'ArrowRight' }))

		key(item, false)

		expect(takeInput(scope, root)).toBe(true)
	})
})
