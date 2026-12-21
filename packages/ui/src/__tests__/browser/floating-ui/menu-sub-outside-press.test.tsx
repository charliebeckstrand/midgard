import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Button } from '../../../components/button'
import { Menu, MenuContent, MenuItem, MenuSub, MenuTrigger } from '../../../components/menu'
import { fireEvent, frames, renderUI, screen, waitFor } from '../../helpers'
import { getCenter } from '../../helpers/geometry/box'

/**
 * An outside press with a submenu open (real floating engine).
 *
 * The layer stack gives an outside press to the top surface only, which is the
 * submenu. A submenu is a part of its menu, so a press outside the whole menu
 * closes the menu, as a native menu does. A press in the menu outside the
 * submenu closes the submenu only.
 *
 * The jsdom suite renders each panel inline and sends no real press, so only
 * this project can assert it.
 */
describe('an outside press with a submenu open (real browser)', () => {
	const row = () => screen.getByRole('menuitem', { name: /More/ })

	const nested = () => screen.queryByRole('menuitem', { name: 'Nested' })

	/** Presses `element` near its top-left corner. */
	function press(element: Element) {
		const rect = element.getBoundingClientRect()

		fireEvent.pointerDown(element, { clientX: rect.left + 4, clientY: rect.top + 4, bubbles: true })
	}

	/** Opens the context menu, by a right-click or by Shift+F10 on the focused surface, and then its submenu. */
	async function openSubmenu(byKey = false) {
		renderUI(
			<>
				<p data-testid="page">Page</p>
				<Menu>
					<div data-testid="surface" tabIndex={-1} style={{ width: 300, height: 200 }}>
						Surface
					</div>
					<MenuContent aria-label="Actions">
						<MenuItem>Edit</MenuItem>
						<MenuSub label="More">
							<MenuItem>Nested</MenuItem>
						</MenuSub>
					</MenuContent>
				</Menu>
			</>,
		)

		const surface = screen.getByTestId('surface')

		const at = getCenter(surface)

		if (byKey) {
			surface.focus()

			fireEvent.keyDown(surface, { key: 'F10', shiftKey: true })
		}

		fireEvent.contextMenu(surface, { clientX: at.x, clientY: at.y })

		await waitFor(() => expect(row()).toBeVisible())

		await frames()

		await userEvent.hover(row())

		await waitFor(() => expect(nested()).toBeVisible())
	}

	it('closes the whole menu on a press outside it', async () => {
		await openSubmenu()

		press(screen.getByTestId('page'))

		await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
	})

	it.each([
		['a right-click', false],
		['a key', true],
	])(
		'closes the whole context menu on a press on the element that it opened from, after %s',
		async (_, byKey) => {
			await openSubmenu(byKey)

			press(screen.getByTestId('surface'))

			await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
		},
	)

	it('closes only the submenu on a press in the menu outside the submenu', async () => {
		await openSubmenu()

		press(screen.getByRole('menu', { name: 'Actions' }))

		await waitFor(() => expect(nested()).toBeNull())

		expect(row()).toBeVisible()
	})

	it('closes each submenu that does not hold the press', async () => {
		const onMoreOpenChange = vi.fn()

		renderUI(
			<Menu defaultOpen>
				<MenuContent aria-label="Actions">
					<MenuItem>Edit</MenuItem>
					<MenuSub label="More" onOpenChange={onMoreOpenChange}>
						<MenuItem>Middle</MenuItem>
						<MenuSub label="Deeper">
							<MenuSub label="Lowest">
								<MenuItem>Nested</MenuItem>
							</MenuSub>
						</MenuSub>
					</MenuSub>
				</MenuContent>
			</Menu>,
		)

		const deeper = () => screen.getByRole('menuitem', { name: /Deeper/ })

		const lowest = () => screen.getByRole('menuitem', { name: /Lowest/ })

		const openAll = async () => {
			await userEvent.hover(row())

			await waitFor(() => expect(deeper()).toBeVisible())

			await userEvent.hover(deeper())

			await waitFor(() => expect(lowest()).toBeVisible())

			await userEvent.hover(lowest())

			await waitFor(() => expect(nested()).toBeVisible())
		}

		await openAll()

		// A press in the panel of `More` closes `Deeper` and `Lowest` only.
		press(screen.getByRole('menu', { name: 'More' }))

		await waitFor(() => expect(nested()).toBeNull())

		expect(row()).toBeExpanded()

		await openAll()

		// The row of `More` is a part of `More`, so a press on it does the same.
		press(row())

		await waitFor(() => expect(nested()).toBeNull())

		expect(onMoreOpenChange.mock.calls).toEqual([[true]])

		await openAll()

		press(screen.getByRole('menu', { name: 'Actions' }))

		await waitFor(() => expect(row()).toBeCollapsed())
	})

	it('closes a dropdown with a submenu open on a click on its trigger', async () => {
		renderUI(
			<Menu placement="bottom-start">
				<MenuTrigger>
					<Button>Open</Button>
				</MenuTrigger>
				<MenuContent>
					<MenuItem>Edit</MenuItem>
					<MenuSub label="More">
						<MenuItem>Nested</MenuItem>
					</MenuSub>
				</MenuContent>
			</Menu>,
		)

		const trigger = screen.getByRole('button', { name: 'Open' })

		await userEvent.click(trigger)

		await waitFor(() => expect(row()).toBeVisible())

		await userEvent.hover(row())

		await waitFor(() => expect(nested()).toBeVisible())

		await userEvent.click(trigger)

		await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())

		await frames()

		expect(screen.queryByRole('menu')).toBeNull()
	})
})

// The panel of a submenu is not in the DOM of its menu, so it must hold the
// press itself. The jsdom suite renders the panel inline.
it('cancels a press on a row in a submenu of a `keepFocus` menu (real browser)', async () => {
	renderUI(
		<Menu placement="bottom-start" keepFocus>
			<MenuTrigger>
				<Button>Open</Button>
			</MenuTrigger>
			<MenuContent aria-label="Actions">
				<MenuSub label="More">
					<MenuItem>Nested</MenuItem>
				</MenuSub>
			</MenuContent>
		</Menu>,
	)

	fireEvent.click(screen.getByRole('button', { name: 'Open' }), { detail: 1 })

	fireEvent.click(await screen.findByRole('menuitem', { name: /More/ }), { detail: 1 })

	// A cancelled `mousedown` moves no focus.
	expect(fireEvent.mouseDown(await screen.findByRole('menuitem', { name: 'Nested' }))).toBe(false)
})
