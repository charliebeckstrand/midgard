import { describe, expect, it } from 'vitest'
import { focusArrival } from '../../../primitives/focus/focus-arrival'
import { attach } from '../../helpers'

function mountPanel() {
	const panel = attach(document.createElement('div'))

	panel.tabIndex = -1

	return panel
}

describe('focusArrival', () => {
	it('focuses the panel when no target is given', () => {
		const panel = mountPanel()

		focusArrival(panel)

		expect(document.activeElement).toBe(panel)
	})

	it('focuses the target that the function gives', () => {
		const panel = mountPanel()

		const field = panel.appendChild(document.createElement('input'))

		focusArrival(panel, () => field)

		expect(document.activeElement).toBe(field)
	})

	it('focuses the panel when the target function gives null', () => {
		const panel = mountPanel()

		focusArrival(panel, () => null)

		expect(document.activeElement).toBe(panel)
	})

	it('does nothing for a null panel', () => {
		const before = document.activeElement

		focusArrival(null)

		expect(document.activeElement).toBe(before)
	})

	// React focuses a control with `autoFocus` in the commit, before the effect.
	// The panel keeps that focus, as an overlay does (`useInitialFocus`).
	it('keeps a focus that is already in the panel', () => {
		const panel = mountPanel()

		const field = panel.appendChild(document.createElement('input'))

		const other = panel.appendChild(document.createElement('button'))

		field.focus()

		focusArrival(panel, () => other)

		expect(document.activeElement).toBe(field)
	})
})
