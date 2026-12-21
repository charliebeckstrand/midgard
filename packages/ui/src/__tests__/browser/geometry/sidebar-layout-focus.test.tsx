import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { SidebarLayout } from '../../../layouts/sidebar'
import { frames, getSlot, renderUI, screen, waitFor } from '../../helpers'

/**
 * The focus of a column that hides at a breakpoint. CSS hides the column in the
 * layout of the resize, and the browser can then blur the control before React
 * reads the new layout. The case hides the column with a style alone, so only
 * that blur can tell the layout. jsdom has no such blur.
 */
describe('SidebarLayout focus at a breakpoint (real browser)', () => {
	beforeAll(() => page.viewport(1400, 800))

	it.each(['sidebar-panel', 'sidebar-aside'])(
		'moves the focus from the %s to the main landmark when the column hides',
		async (slot) => {
			const { container } = renderUI(
				<SidebarLayout sidebar={<a href="/item">Item</a>} aside={<a href="/note">Note</a>}>
					Content
				</SidebarLayout>,
			)

			const column = getSlot(container, slot)

			// The browser has painted the control with its focus.
			column.querySelector('a')?.focus()

			await frames()

			expect(column.contains(document.activeElement)).toBe(true)

			column.style.display = 'none'

			await waitFor(() => expect(screen.getByRole('main')).toHaveFocus())
		},
	)
})
