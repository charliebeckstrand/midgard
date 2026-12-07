import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Drawer, DrawerPanel } from '../../components/drawer'
import { renderUI, screen, waitFor } from '../helpers'

/**
 * A drawer that is open in the server render opens while no element has the
 * focus, so the body is the old focus. At the close, the focus stays on the
 * body, and the next Tab goes to the first tab stop of the page.
 *
 * The browser starts a Tab from the place of the element that it removed. The
 * panel was at the end of the page, so the Tab left the page.
 *
 * Rides the real browser because jsdom has no sequential focus navigation.
 */
describe('a drawer that opened with no focus (real browser)', () => {
	it('sends the next Tab after the close to the first tab stop of the page', async () => {
		renderUI(
			<>
				<button type="button">First</button>
				<button type="button">Second</button>
				<Drawer defaultOpen>
					<DrawerPanel>
						<button type="button">Inside</button>
					</DrawerPanel>
				</Drawer>
			</>,
		)

		const dialog = await screen.findByRole('dialog')

		await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement))

		await userEvent.keyboard('{Escape}')

		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

		await waitFor(() => expect(document.body).not.toHaveAttribute('tabindex'))

		expect(document.activeElement).toBe(document.body)

		await userEvent.keyboard('{Tab}')

		expect(screen.getByRole('button', { name: 'First' })).toHaveFocus()
	})
})
