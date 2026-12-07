import { describe, expect, it, vi } from 'vitest'
import { commands } from 'vitest/browser'
import { Dialog, DialogPanel } from '../../../components/dialog'
import { Input } from '../../../components/input'
import { act, renderUI, screen } from '../../helpers'

/**
 * A press on the backdrop of a modal overlay, with the real mouse.
 *
 * The backdrop cannot take the focus. The default action of its `mousedown`
 * thus gave the focus to the root of the overlay, which has `tabIndex` -1.
 * The focused field lost its ring while the button was down, before the click
 * closed the overlay. A press that moved off the backdrop before its release
 * left the focus on the root.
 */

const BACKDROP = '[data-slot="overlay-backdrop"]'

function renderDialog(onOpenChange: (open: boolean) => void) {
	renderUI(
		<Dialog open onOpenChange={onOpenChange}>
			<DialogPanel aria-label="Edit">
				<Input aria-label="Name" />
			</DialogPanel>
		</Dialog>,
	)

	const field = screen.getByRole('textbox', { name: 'Name' })

	act(() => {
		field.focus()
	})

	return field
}

describe('overlay backdrop press', () => {
	it('keeps the focus on the field while the button is down, and closes on the click', async () => {
		const onOpenChange = vi.fn()

		const field = renderDialog(onOpenChange)

		await commands.pressPointer(BACKDROP, { x: 0.02, y: 0.02 })

		expect(document.activeElement).toBe(field)

		expect(onOpenChange).not.toHaveBeenCalled()

		await commands.releasePointer()

		expect(onOpenChange).toHaveBeenCalledWith(false)
	})

	it('keeps the focus on the field after a press that moves off the backdrop', async () => {
		const onOpenChange = vi.fn()

		const field = renderDialog(onOpenChange)

		await commands.pressPointer(BACKDROP, { x: 0.02, y: 0.02 })

		await commands.releasePointer('[aria-label="Name"]')

		expect(document.activeElement).toBe(field)

		expect(onOpenChange).not.toHaveBeenCalled()
	})
})
