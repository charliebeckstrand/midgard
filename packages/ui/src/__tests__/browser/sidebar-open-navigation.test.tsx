import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Sidebar, SidebarHeader, SidebarItem, SidebarList } from '../../components/sidebar'
import { SidebarLayout } from '../../layouts/sidebar'
import { SIDEBAR } from '../../providers/appearance/appearance-storage'
import type { OffcanvasLayout } from '../../utilities/offcanvas-layout'
import { writeChoice } from '../../utilities/stored-choice'
import { fireEvent, frames, getSlot, present, renderUI, screen, waitFor } from '../helpers'

/**
 * The "Open navigation" button of an inline layout whose sidebar is offcanvas.
 * The hot zone takes only a pointer, so the button is the way to the sidebar for
 * a keyboard. jsdom has no layout that hides the button or the columns.
 */
describe('the "Open navigation" button of SidebarLayout (real browser)', () => {
	afterEach(() => writeChoice(SIDEBAR, 'locked'))

	const layout = (placement: OffcanvasLayout = 'inline') => (
		<SidebarLayout
			layout={placement}
			sidebar={
				<Sidebar aria-label="Pages">
					<SidebarHeader>App</SidebarHeader>
					<SidebarList aria-label="Pages">
						<SidebarItem>Item</SidebarItem>
					</SidebarList>
				</Sidebar>
			}
		>
			<a href="/content">Content</a>
		</SidebarLayout>
	)

	const button = () => screen.getByRole('button', { name: 'Open navigation' })

	/** Renders the layout with the sidebar offcanvas. */
	const renderHidden = () => {
		writeChoice(SIDEBAR, 'offcanvas')

		return renderUI(layout())
	}

	/** Opens the sheet with the keyboard, and waits until the focus is in it. */
	const openWithKeyboard = async () => {
		button().focus()

		await userEvent.keyboard('{Enter}')

		const dialog = await screen.findByRole('dialog', { name: 'Navigation' })

		await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true))

		return dialog
	}

	const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

	it('is after the skip link in the tab order, and shows only with the focus', async () => {
		renderHidden()

		await userEvent.keyboard('{Tab}')

		expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveFocus()

		expect(button().getBoundingClientRect().width).toBe(1)

		await userEvent.keyboard('{Tab}')

		expect(button()).toHaveFocus()

		expect(button().getBoundingClientRect().width).toBeGreaterThan(44)

		await userEvent.keyboard('{Tab}')

		expect(screen.getByRole('link', { name: 'Content' })).toHaveFocus()
	})

	it('is not there while the sidebar shows', () => {
		renderUI(layout())

		expect(screen.queryByRole('button', { name: 'Open navigation' })).toBeNull()
	})

	it('opens a modal sheet that Escape closes, and takes the focus back', async () => {
		renderHidden()

		const dialog = await openWithKeyboard()

		expect(dialog).toHaveAttribute('aria-modal', 'true')

		await userEvent.keyboard('{Escape}')

		await closed()

		expect(button()).toHaveFocus()
	})

	it('keeps the sheet open when a pointer leaves it', async () => {
		renderHidden()

		await openWithKeyboard()

		const body = present(getSlot(document.body, 'sheet').querySelector(':scope > div'), 'body')

		fireEvent.pointerEnter(body)

		await frames()

		expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true')

		fireEvent.pointerLeave(body)

		await frames()

		expect(getSlot(document.body, 'sheet')).toHaveAttribute('data-open')
	})

	it.each(['Item', 'Close navigation'])('closes the sheet on a press of "%s"', async (name) => {
		renderHidden()

		await openWithKeyboard()

		screen.getByRole('button', { name }).focus()

		await userEvent.keyboard('{Enter}')

		await closed()
	})

	it('leaves the peek of a pointer without modality after a modal open', async () => {
		const { container } = renderHidden()

		await openWithKeyboard()

		await userEvent.keyboard('{Escape}')

		await closed()

		fireEvent.pointerEnter(
			present(getSlot(container, 'sidebar-layout').querySelector(':scope > [aria-hidden]'), 'zone'),
		)

		const dialog = await screen.findByRole('dialog', { name: 'Navigation' })

		expect(dialog).not.toHaveAttribute('aria-modal')

		expect(button()).toHaveFocus()

		expect(screen.queryByRole('button', { name: 'Close navigation' })).toBeNull()
	})

	it.each(['Escape', 'Item'])('makes an open peek modal after a close with %s', async (way) => {
		const { container } = renderHidden()

		await openWithKeyboard()

		if (way === 'Item') screen.getByRole('button', { name: 'Item' }).focus()

		await userEvent.keyboard(way === 'Item' ? '{Enter}' : '{Escape}')

		await closed()

		fireEvent.pointerEnter(
			present(getSlot(container, 'sidebar-layout').querySelector(':scope > [aria-hidden]'), 'zone'),
		)

		expect(await screen.findByRole('dialog')).not.toHaveAttribute('aria-modal')

		expect(await openWithKeyboard()).toHaveAttribute('aria-modal', 'true')
	})

	it('gives the focus to the main landmark when Ctrl+B shows the sidebar', async () => {
		renderHidden()

		button().focus()

		await frames()

		await userEvent.keyboard('{Control>}b{/Control}')

		await waitFor(() => expect(screen.getByRole('main')).toHaveFocus())
	})

	it('gives the focus of the sheet to the inline sidebar when Ctrl+B shows it', async () => {
		const { container } = renderHidden()

		await openWithKeyboard()

		await userEvent.keyboard('{Control>}b{/Control}')

		await closed()

		expect(getSlot(container, 'sidebar-panel').contains(document.activeElement)).toBe(true)
	})

	it('gives the focus of the sheet to the content when the layout becomes the drawer', async () => {
		const { rerender } = renderHidden()

		await openWithKeyboard()

		rerender(layout('drawer'))

		await closed()

		expect(screen.getByRole('main').contains(document.activeElement)).toBe(true)
	})
})
