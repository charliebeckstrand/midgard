import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useAutoFocus } from '../../../primitives/focus/use-auto-focus'
import { attach } from '../../helpers'

function mountTarget() {
	return attach(document.createElement('button'))
}

describe('useAutoFocus', () => {
	it('focuses the target when `when` is true', () => {
		const target = mountTarget()

		renderHook(() => useAutoFocus(target, true))

		expect(document.activeElement).toBe(target)
	})

	it('does not focus when `when` is false', () => {
		const target = mountTarget()

		renderHook(() => useAutoFocus(target, false))

		expect(document.activeElement).not.toBe(target)
	})

	it('focuses once `when` flips true', () => {
		const target = mountTarget()

		const { rerender } = renderHook(({ when }) => useAutoFocus(target, when), {
			initialProps: { when: false },
		})

		expect(document.activeElement).not.toBe(target)

		rerender({ when: true })

		expect(document.activeElement).toBe(target)
	})

	// A portaled panel attaches a commit after `when` flips true. The hook must
	// follow the node that arrives, not read a ref once while it is still empty.
	it('focuses a target that attaches after `when` flips true', () => {
		const target = mountTarget()

		const { rerender } = renderHook(({ node }) => useAutoFocus(node, true), {
			initialProps: { node: null as HTMLElement | null },
		})

		expect(document.activeElement).not.toBe(target)

		rerender({ node: target })

		expect(document.activeElement).toBe(target)
	})

	// React focuses a control with `autoFocus` in the commit, before the effect.
	// The panel keeps that focus, as an overlay does (`useInitialFocus`).
	it('keeps a focus that is already in the target', () => {
		const panel = attach(document.createElement('div'))

		panel.tabIndex = -1

		const field = panel.appendChild(document.createElement('input'))

		field.focus()

		renderHook(() => useAutoFocus(panel, true))

		expect(document.activeElement).toBe(field)
	})
})
