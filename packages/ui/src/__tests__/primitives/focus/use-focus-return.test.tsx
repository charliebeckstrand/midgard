import type { RefObject } from 'react'
import { useRef } from 'react'
import { describe, expect, it } from 'vitest'
import { useFocusReturn } from '../../../primitives/focus/use-focus-return'
import { act, renderUI, screen } from '../../helpers'

/** A stand-in for a modal overlay: it gives the focus back at its unmount. */
function Layer({ returnFocusTo }: { returnFocusTo: RefObject<HTMLElement | null> }) {
	useFocusReturn(returnFocusTo, () => document.activeElement)

	return <button type="button">Inside</button>
}

/** The layer, which a button replaces in the commit that closes it. */
function Page({ open }: { open: boolean }) {
	const next = useRef<HTMLButtonElement>(null)

	return open ? (
		<Layer returnFocusTo={next} />
	) : (
		<button ref={next} type="button">
			Next
		</button>
	)
}

describe('useFocusReturn', () => {
	// The hook reads `returnFocusTo` after the commit. A ref that the commit of
	// the unmount sets thus gives the target.
	it('gives the focus to a `returnFocusTo` that the unmount commit mounts', async () => {
		const { rerender } = renderUI(<Page open />)

		act(() => screen.getByRole('button', { name: 'Inside' }).focus())

		rerender(<Page open={false} />)

		await act(async () => {})

		expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus()
	})
})
