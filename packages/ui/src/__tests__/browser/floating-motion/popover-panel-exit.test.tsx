import { AnimatePresence } from 'motion/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { ReducedMotionContext } from '../../../primitives/motion/context'
import { PopoverPanel } from '../../../primitives/popover/popover-panel'
import { createFixedStore } from '../../../utilities/emitter'
import { fireEvent, frames, present, renderUI, screen, waitFor } from '../../helpers'
import { EXIT_MOTION_CASES, expectExiting, focusedElement, gone, holdExit } from '../helpers/exit'

/**
 * The arrival focus of `PopoverPanel` is keyed on its presence. A panel in its
 * exit does not take the focus, and a reopen inside the exit moves the focus
 * into the panel again.
 *
 * This file imports `PopoverPanel` directly, so it is a direct test of the
 * panel. The real Motion presence is necessary: the instant Motion mock removes
 * the panel in the commit that closes it, so no exit occurs.
 *
 * The toggles go through `fireEvent`, which commits in the same task, so the
 * checks run inside the exit. A case that waits before a check holds the exit
 * ({@link holdExit}).
 */
const panelSelector = '[data-slot="popover-panel"]'

function Harness({ reduced }: { reduced: boolean }) {
	const [open, setOpen] = useState(false)

	return (
		<ReducedMotionContext value={createFixedStore(reduced)}>
			<button type="button" onClick={() => setOpen((value) => !value)}>
				Toggle
			</button>
			<AnimatePresence>
				{open && (
					<PopoverPanel key="panel" aria-label="Fruit" open>
						<div role="option" aria-selected="false" tabIndex={-1}>
							Apple
						</div>
						<div role="option" aria-selected="true" data-selected="" tabIndex={-1}>
							Banana
						</div>
					</PopoverPanel>
				)}
			</AnimatePresence>
		</ReducedMotionContext>
	)
}

/** Opens the panel with a press of the toggle, and waits for the arrival focus. */
async function open(toggle: HTMLElement): Promise<HTMLElement> {
	fireEvent.click(toggle)

	const panel = await waitFor(() =>
		present(document.querySelector<HTMLElement>(panelSelector), 'the panel'),
	)

	await waitFor(() => expect(focusedElement()).toBe(screen.getByRole('option', { name: 'Banana' })))

	return panel
}

/** Closes the panel from the toggle, which keeps the focus. */
function close(toggle: HTMLElement): void {
	toggle.focus()

	fireEvent.click(toggle)
}

describe('PopoverPanel exit (real Motion)', () => {
	it.each(EXIT_MOTION_CASES)('takes no focus in its exit under $name', async ({ reduced }) => {
		renderUI(<Harness reduced={reduced} />)

		const toggle = screen.getByRole('button', { name: 'Toggle' })

		const panel = await open(toggle)

		const release = holdExit(panel)

		close(toggle)

		expectExiting(panel)

		// The passive effects of the close commit run in these frames.
		await frames(2)

		expectExiting(panel)

		expect(focusedElement()).toBe(toggle)

		release()

		await gone(panel)

		expect(focusedElement()).toBe(toggle)
	})

	// A reopen inside the exit reuses the panel that is still mounted, so no mount
	// moves the focus. The change of presence must move it.
	it.each(EXIT_MOTION_CASES)('takes the focus on a reopen under $name', async ({ reduced }) => {
		renderUI(<Harness reduced={reduced} />)

		const toggle = screen.getByRole('button', { name: 'Toggle' })

		const panel = await open(toggle)

		close(toggle)

		expectExiting(panel)

		fireEvent.click(toggle)

		expect(document.querySelector(panelSelector)).toBe(panel)

		await waitFor(() =>
			expect(focusedElement()).toBe(screen.getByRole('option', { name: 'Banana' })),
		)

		expect(panel).toContainElement(focusedElement())
	})
})
