import { expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Button } from '../../../components/button'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '../../../components/menu'
import { StackedLayout } from '../../../layouts/stacked'
import { renderUI, screen, waitFor } from '../../helpers'

/**
 * A menu in a sticky header gives the focus back to its button, and the page
 * keeps its scroll. The header covers the top `scroll-padding` of the page, so
 * the browser would scroll the page to show the button.
 *
 * Rides the real browser because jsdom does not scroll for a focus.
 */
it('keeps the scroll of the page when a menu in a sticky header closes', async () => {
	renderUI(
		<StackedLayout
			stickyHeader
			header={
				<div className="h-16">
					<Menu placement="bottom-end">
						<MenuTrigger>
							<Button>Sort</Button>
						</MenuTrigger>

						<MenuContent>
							<MenuItem>Title</MenuItem>
						</MenuContent>
					</Menu>
				</div>
			}
		>
			<div className="h-[4000px]" />
		</StackedLayout>,
	)

	window.scrollTo({ top: 2000, behavior: 'instant' })

	const button = screen.getByRole('button', { name: 'Sort' })

	// A click of the test scrolls the page to the button first, so the keyboard opens the menu.
	button.focus({ preventScroll: true })

	await userEvent.keyboard('{Enter}')

	// The menu takes the focus after it shows, and only then gives it back.
	await waitFor(() =>
		expect(screen.getByRole('menu')).toContainElement(document.activeElement as HTMLElement),
	)

	await userEvent.keyboard('{Escape}')

	await waitFor(() => expect(button).toHaveFocus())

	expect(window.scrollY).toBe(2000)
})
