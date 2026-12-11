import { useState } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { ColorPicker } from '../../../components/color'
import { NO_HOVER_QUERY, PHONE_QUERY } from '../../../utilities/media-query'
import { bySlot, renderUI, screen, stubMatchMedia, waitFor, within } from '../../helpers'

/**
 * The focus return of the ColorPicker phone dialog, with the real floating
 * engine. When another control opens the picker, the focus manager of the
 * dialog records that control. When the dialog closes, the focus must go to the
 * trigger, not to that control. The jsdom suite mocks the focus manager, so
 * only this suite shows the return.
 */
describe('ColorPicker phone dialog focus return (real browser)', () => {
	// A phone: no hover and a narrow viewport.
	beforeEach(() => {
		stubMatchMedia((query) => query === NO_HOVER_QUERY || query === PHONE_QUERY)
	})

	function Harness() {
		const [open, setOpen] = useState(false)

		return (
			<>
				<button type="button" onClick={() => setOpen(true)}>
					Pick accent
				</button>
				<ColorPicker aria-label="Accent" open={open} onOpenChange={setOpen} />
			</>
		)
	}

	async function closeWith(how: 'close' | 'backdrop' | 'escape') {
		const panel = await screen.findByRole('dialog', { name: 'Select color' })

		await waitFor(() => expect(panel.contains(document.activeElement)).toBe(true))

		if (how === 'close') {
			await userEvent.click(within(panel).getByRole('button', { name: 'Close' }))
		} else if (how === 'escape') {
			await userEvent.keyboard('{Escape}')
		} else {
			const backdrop = bySlot(document.body, 'overlay-backdrop')

			if (!backdrop) throw new Error('No backdrop')

			await userEvent.click(backdrop, { position: { x: 4, y: 4 } })
		}

		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
	}

	it.each(['close', 'backdrop', 'escape'] as const)(
		'returns focus to the trigger after another control opened the panel (%s)',
		async (how) => {
			renderUI(<Harness />)

			const opener = screen.getByRole('button', { name: 'Pick accent' })

			await userEvent.click(opener)

			await closeWith(how)

			await waitFor(() => expect(screen.getByRole('combobox', { name: 'Accent' })).toHaveFocus())

			expect(opener).not.toHaveFocus()
		},
	)
})
