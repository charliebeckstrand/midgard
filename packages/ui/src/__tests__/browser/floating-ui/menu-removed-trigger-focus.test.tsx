import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Button } from '../../../components/button'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '../../../components/menu'
import { renderUI, screen, waitFor } from '../../helpers'

/**
 * A list whose rows each have an actions menu. The Delete action removes the
 * row, and with it the trigger of the menu.
 */
function Rows() {
	const [rows, setRows] = useState(['Alpha', 'Beta', 'Gamma'])

	return (
		<ul aria-label="Rows">
			{rows.map((row) => (
				<li key={row}>
					<span>{row}</span>
					<Menu placement="bottom-start">
						<MenuTrigger>
							<Button>{`Actions for ${row}`}</Button>
						</MenuTrigger>
						<MenuContent>
							<MenuItem onAction={() => setRows((prev) => prev.filter((name) => name !== row))}>
								Delete
							</MenuItem>
						</MenuContent>
					</Menu>
				</li>
			))}
		</ul>
	)
}

/**
 * The focus after a menu action that removes the trigger of the menu (real
 * floating engine). The trigger is gone at the close, so the focus goes into
 * the nearest ancestor of the old focus that is still in the page, as it does
 * for a modal overlay (`useFocusReturn`). It does not fall to `<body>`
 * (WCAG 2.4.3).
 */
describe('menu focus after an action that removes its trigger (real browser)', () => {
	it('keeps the focus in the list, not on the body', async () => {
		renderUI(<Rows />)

		const trigger = screen.getByRole('button', { name: 'Actions for Beta' })

		trigger.focus()

		await userEvent.keyboard('{Enter}')

		await screen.findByRole('menu')

		await userEvent.keyboard('{Enter}')

		await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())

		await waitFor(() => expect(trigger.isConnected).toBe(false))

		await waitFor(() => {
			expect(document.activeElement).not.toBe(document.body)

			expect(screen.getByRole('list', { name: 'Rows' }).contains(document.activeElement)).toBe(true)
		})
	})
})
