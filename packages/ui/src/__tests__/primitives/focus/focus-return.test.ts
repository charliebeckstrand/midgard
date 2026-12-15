import { afterEach, describe, expect, it, vi } from 'vitest'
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

	// A surface that has no trigger left reads only the path that it noted.
	it('gives the focus to the nearest tab stop on the path when there is no target', () => {
		const row = document.body.appendChild(document.createElement('div'))

		const sibling = row.appendChild(document.createElement('button'))

		const target = row.appendChild(document.createElement('button'))

		const path = returnPath(target)

		target.remove()

		returnFocus(null, path)

		expect(sibling).toHaveFocus()
	})

	// The ancestor is the place of the action, so it gets the focus before
	// the controls in it.
	it('gives the focus to an ancestor on the path that is a tab stop', () => {
		const list = document.body.appendChild(document.createElement('div'))

		list.tabIndex = 0

		const target = list.appendChild(document.createElement('button'))

		list.appendChild(document.createElement('button'))

		const path = returnPath(target)

		target.remove()

		returnFocus(target, path)

		expect(list).toHaveFocus()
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

	// The old focus can be on a control that the page keeps. The focus still
	// goes to the body, and not to a tab stop in it. The body gets no
	// `tabindex` that it did not have, and the move does not scroll the page.
	it('moves the focus to the body without a tabindex or a scroll', () => {
		const button = document.body.appendChild(document.createElement('button'))

		button.focus()

		const focus = vi.spyOn(document.body, 'focus')

		returnFocus(document.body, returnPath(document.body))

		expect(document.activeElement).toBe(document.body)

		expect(document.body).not.toHaveAttribute('tabindex')

		expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true })
	})
})

describe('returnPath', () => {
	it('gives the ancestors of the element, nearest first, below the body', () => {
		const list = document.body.appendChild(document.createElement('div'))

		const row = list.appendChild(document.createElement('div'))

		const button = row.appendChild(document.createElement('button'))

		expect(returnPath(button)).toEqual([row, list])
	})
})
