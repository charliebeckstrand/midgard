import { renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useFocusReachable } from '../../../primitives/focus/use-focus-reachable'
import { attach } from '../../helpers'

function mountPanel(html: string) {
	const panel = document.createElement('div')

	panel.innerHTML = html

	return attach(panel)
}

describe('useFocusReachable', () => {
	it.each([
		['reports a tabbable descendant', '<button type="button">Undo</button>', true],
		['reports prose-only content as untabbable', '<span>Saved 3 minutes ago</span>', false],
		// Neither is in the tab order, so neither makes the subtree reachable.
		[
			'skips a disabled control and a negative tabindex',
			'<button type="button" disabled>Undo</button><span tabindex="-1">Detail</span>',
			false,
		],
		// Tab skips each of them, as `isTabbable` reads it.
		['skips a hidden input', '<input type="hidden" name="id" value="7">', false],
		[
			'skips a control that a disabled fieldset disables',
			'<fieldset disabled><input aria-label="Name"></fieldset>',
			false,
		],
		[
			'skips a button with a negative tabindex',
			'<button type="button" tabindex="-1">Undo</button>',
			false,
		],
	])('%s', (_name, html, expected) => {
		// The node is state in a caller, so it keeps its identity across renders.
		const panel = mountPanel(html)

		const { result } = renderHook(() => useFocusReachable(panel))

		expect(result.current).toBe(expected)
	})

	it('scans descendants only, not the node itself', () => {
		const panel = mountPanel('<span>Saved</span>')

		panel.setAttribute('tabindex', '0')

		const { result } = renderHook(() => useFocusReachable(panel))

		expect(result.current).toBe(false)
	})

	it('re-measures when a control is added to the subtree', async () => {
		const panel = mountPanel('<span>Loading…</span>')

		const { result } = renderHook(() => useFocusReachable(panel))

		expect(result.current).toBe(false)

		const button = document.createElement('button')

		panel.append(button)

		await waitFor(() => expect(result.current).toBe(true))
	})

	it('re-measures when the only control becomes disabled', async () => {
		const panel = mountPanel('<button type="button">Undo</button>')

		const { result } = renderHook(() => useFocusReachable(panel))

		expect(result.current).toBe(true)

		panel.querySelector('button')?.setAttribute('disabled', '')

		await waitFor(() => expect(result.current).toBe(false))
	})

	it('re-measures when a fieldset above the node becomes disabled', async () => {
		const fieldset = document.createElement('fieldset')

		const panel = document.createElement('div')

		panel.innerHTML = '<input aria-label="Name">'

		fieldset.append(panel)

		attach(fieldset)

		const { result } = renderHook(() => useFocusReachable(panel))

		expect(result.current).toBe(true)

		fieldset.setAttribute('disabled', '')

		await waitFor(() => expect(result.current).toBe(false))

		fieldset.removeAttribute('disabled')

		await waitFor(() => expect(result.current).toBe(true))
	})

	it('re-measures when a hidden input changes its type', async () => {
		const panel = mountPanel('<input type="hidden" aria-label="Name">')

		const { result } = renderHook(() => useFocusReachable(panel))

		expect(result.current).toBe(false)

		panel.querySelector('input')?.setAttribute('type', 'text')

		await waitFor(() => expect(result.current).toBe(true))
	})

	it('re-measures against the node it is handed', () => {
		const withButton = mountPanel('<button type="button">Undo</button>')

		const withoutButton = mountPanel('<span>Saved</span>')

		const { result, rerender } = renderHook(({ node }) => useFocusReachable(node), {
			initialProps: { node: withButton as HTMLElement | null },
		})

		expect(result.current).toBe(true)

		// The measured node is a parameter, not a ref read once: swapping it
		// re-runs the probe, which is what lets a portaled surface report the
		// panel it mounts a commit later.
		rerender({ node: withoutButton })

		expect(result.current).toBe(false)
	})

	it('reports false for a detached surface', () => {
		const { result } = renderHook(() => useFocusReachable(null))

		expect(result.current).toBe(false)
	})
})
