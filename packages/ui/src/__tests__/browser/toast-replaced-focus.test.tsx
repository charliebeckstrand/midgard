import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Button } from '../../components/button'
import { Dialog, DialogPanel } from '../../components/dialog'
import { Toast, ToastProvider, useToast } from '../../components/toast'
import { renderUI, screen, waitFor } from '../helpers'
import { budget } from './helpers/wall-clock'

/** A page whose toast has a View action, which replaces the toast and can open a dialog. */
function Page({ dialog }: { dialog: boolean }) {
	const { toast } = useToast()

	const [open, setOpen] = useState(false)

	const view = () => {
		toast({ id: 'file', title: 'Restored', duration: 300 })

		setOpen(dialog)
	}

	return (
		<>
			<Button
				onClick={() =>
					toast({ id: 'file', title: 'Deleted', actions: <Button onClick={view}>View</Button> })
				}
			>
				Delete
			</Button>
			<Dialog open={open} onOpenChange={setOpen}>
				<DialogPanel aria-label="File">Text</DialogPanel>
			</Dialog>
			<Toast />
		</>
	)
}

/**
 * An action that replaces its own toast removes the button that a press
 * focused. The browser sends the focus to the body, and React sends no blur.
 * The real browser is necessary, because only its press focuses the button.
 */
describe('a toast that its own action replaces (real browser)', () => {
	it.each([
		{ name: 'the page control', dialog: false },
		{ name: 'the dialog that the action opens', dialog: true },
	])('gives the focus to $name after a press, and times out', async ({ dialog }) => {
		renderUI(
			<ToastProvider>
				<Page dialog={dialog} />
			</ToastProvider>,
		)

		const origin = screen.getByRole('button', { name: 'Delete' })

		await userEvent.click(origin)

		await userEvent.click(await screen.findByRole('button', { name: 'View' }))

		if (dialog) {
			await waitFor(() =>
				expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement),
			)
		} else {
			expect(origin).toHaveFocus()
		}

		// The pointer of the press can hover the toast, which holds its countdown.
		await userEvent.unhover(document.body)

		await waitFor(() => expect(screen.queryByText('Restored')).toBeNull(), {
			timeout: budget(3000),
		})
	})
})
