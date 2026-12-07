import { afterEach, describe, expect, it } from 'vitest'
import { returnFocus, returnPath } from '../../../primitives/focus/focus-return'
import { __resetLastInput } from '../../../utilities/last-input'

afterEach(() => {
	document.body.replaceChildren()

	__resetLastInput()
})

describe('returnFocus', () => {
	it('gives the focus to the target when it can take it', () => {
		const target = document.body.appendChild(document.createElement('button'))

		returnFocus(target, returnPath(target))

		expect(target).toHaveFocus()
	})

	// A trigger can be a wrapper around its control. The focus goes to the
	// control, not to a tab stop before the wrapper in its parent.
	it('gives the focus to the first tab stop of a target that cannot take it', () => {
		const row = document.body.appendChild(document.createElement('div'))

		row.appendChild(document.createElement('button'))

		const wrapper = row.appendChild(document.createElement('span'))

		const control = wrapper.appendChild(document.createElement('button'))

		returnFocus(wrapper, returnPath(wrapper))

		expect(control).toHaveFocus()
	})

	it('gives the focus to the nearest tab stop on the path when the target is gone', () => {
		const row = document.body.appendChild(document.createElement('div'))

		const sibling = row.appendChild(document.createElement('button'))

		const target = row.appendChild(document.createElement('button'))

		const path = returnPath(target)

		target.remove()

		returnFocus(target, path)

		expect(sibling).toHaveFocus()
	})

	// The body takes the focus only for a moment, to move the start of the next
	// Tab. A `tabindex` that the page gave the body stays.
	it('leaves the focus on the body, and keeps the tabindex of the body', () => {
		document.body.appendChild(document.createElement('button'))

		document.body.setAttribute('tabindex', '0')

		returnFocus(document.body, returnPath(document.body))

		expect(document.activeElement).toBe(document.body)

		expect(document.body).toHaveAttribute('tabindex', '0')

		document.body.removeAttribute('tabindex')
	})
})
