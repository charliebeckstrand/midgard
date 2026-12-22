import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Dialog, DialogPanel } from '../../../components/dialog'
import { Menu, MenuContent, MenuItem, MenuSub, MenuTrigger } from '../../../components/menu'
import { UIProvider } from '../../../providers/ui'
import { renderUI, screen, waitFor } from '../../helpers'

/**
 * A menu row that opens a Dialog. The menu closes in the commit that opens the
 * Dialog, and the row that had the focus unmounts at the end of the exit of the
 * menu. The focus must go back to the trigger of the menu.
 *
 * Real Motion is necessary: the instant mock removes the row at the close.
 */
function RenameMenu({ nested, autoFocus }: { nested: boolean; autoFocus: boolean }) {
	const [open, setOpen] = useState(false)

	const rename = <MenuItem onAction={() => setOpen(true)}>Rename</MenuItem>

	return (
		<UIProvider>
			<button type="button">Before</button>
			<Menu placement="bottom-start">
				<MenuTrigger>
					<button type="button">Actions</button>
				</MenuTrigger>
				<MenuContent>{nested ? <MenuSub label="More">{rename}</MenuSub> : rename}</MenuContent>
			</Menu>
			<Dialog open={open} onOpenChange={setOpen}>
				<DialogPanel aria-label="Rename" footer={false}>
					<input aria-label="Name" autoFocus={autoFocus} />
				</DialogPanel>
			</Dialog>
		</UIProvider>
	)
}

describe('a Dialog that a menu row opened (real engine, real Motion)', () => {
	it.each([
		['a row and a field with autoFocus', false, true],
		['a row and no autoFocus', false, false],
		['a row of a submenu and a field with autoFocus', true, true],
	])('gives the focus back to the trigger of the menu: %s', async (_, nested, autoFocus) => {
		renderUI(<RenameMenu nested={nested} autoFocus={autoFocus} />)

		const trigger = screen.getByRole('button', { name: 'Actions' })

		trigger.focus()

		await userEvent.keyboard('{Enter}')

		await waitFor(() => expect(screen.getAllByRole('menuitem')[0]).toHaveFocus())

		if (nested) {
			await userEvent.keyboard('{ArrowRight}')

			await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Rename' })).toHaveFocus())
		}

		await userEvent.keyboard('{Enter}')

		const dialog = await screen.findByRole('dialog')

		await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement))

		await waitFor(() => expect(document.querySelector('[role="menu"]')).toBeNull())

		await userEvent.keyboard('{Escape}')

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

		expect(trigger).toHaveFocus()
	})
})
