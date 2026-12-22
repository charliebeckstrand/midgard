import { afterEach, describe, expect, it } from 'vitest'
import { DashboardLayout } from '../../layouts/dashboard'
import { SidebarLayout } from '../../layouts/sidebar'
import { SIDEBAR } from '../../providers/appearance/appearance-storage'
import type { OffcanvasLayout } from '../../utilities/offcanvas-layout'
import { writeChoice } from '../../utilities/stored-choice'
import { frames, renderUI, screen, setupUser, waitFor } from '../helpers'

/**
 * The focus when the panel of a layout moves between its drawer and its inline
 * place. The element that had the focus hides, and jsdom has no layout to hide
 * it. A change of `layout` moves the panel as a breakpoint does.
 */
describe('layout offcanvas focus (real browser)', () => {
	afterEach(() => writeChoice(SIDEBAR, 'locked'))

	const sidebar = (layout: OffcanvasLayout) => (
		<SidebarLayout layout={layout} sidebar={<a href="/item">Item</a>}>
			<a href="/content">Content</a>
		</SidebarLayout>
	)

	const dashboard = (layout: OffcanvasLayout) => (
		<DashboardLayout layout={layout} filters={<input aria-label="Region" />}>
			<a href="/content">Content</a>
		</DashboardLayout>
	)

	/** Opens the drawer with its button, and then moves the panel inline. */
	const openThenInline = async (layout: typeof sidebar, button: string) => {
		const { rerender } = renderUI(layout('drawer'))

		await setupUser().click(screen.getByRole('button', { name: button }))

		const dialog = await screen.findByRole('dialog')

		await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true))

		rerender(layout('inline'))

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
	}

	it('gives the focus of the navigation drawer to the inline sidebar', async () => {
		await openThenInline(sidebar, 'Open navigation')

		expect(screen.getByRole('link', { name: 'Item' })).toHaveFocus()
	})

	it('gives the focus of the navigation drawer to the content while the sidebar is offcanvas', async () => {
		writeChoice(SIDEBAR, 'offcanvas')

		await openThenInline(sidebar, 'Open navigation')

		expect(screen.getByRole('link', { name: 'Content' })).toHaveFocus()
	})

	it('gives the focus of the filter drawer to the inline filters', async () => {
		await openThenInline(dashboard, 'Filters')

		expect(screen.getByRole('textbox', { name: 'Region' })).toHaveFocus()
	})

	it('gives the focus of the inline filters to the button of the filter drawer, and back', async () => {
		const { rerender } = renderUI(dashboard('inline'))

		screen.getByRole('textbox', { name: 'Region' }).focus()

		// The browser has painted the control with its focus.
		await frames()

		rerender(dashboard('drawer'))

		await waitFor(() => expect(screen.getByRole('button', { name: 'Filters' })).toHaveFocus())

		await frames()

		rerender(dashboard('inline'))

		await waitFor(() => expect(screen.getByRole('textbox', { name: 'Region' })).toHaveFocus())
	})

	// At a breakpoint, CSS hides the button before React reads the new layout. The
	// style stands in for that CSS, and the filters are still in a hidden Activity.
	it('gives the focus to the filters when the browser blurs the button before the commit', async () => {
		const { rerender } = renderUI(dashboard('drawer'))

		const button = screen.getByRole('button', { name: 'Filters' })

		button.focus()

		await frames()

		const region = button.parentElement as HTMLElement

		region.style.display = 'none'

		await waitFor(() => expect(button).not.toHaveFocus())

		rerender(dashboard('inline'))

		await waitFor(() => expect(screen.getByRole('textbox', { name: 'Region' })).toHaveFocus())
	})

	it.each([
		['menu button', 'drawer', 'inline', 'Open navigation'],
		['header actions', 'inline', 'drawer', 'Save'],
	] as const)('gives the focus of the %s to the main landmark', async (_, from, to, name) => {
		const layout = (at: OffcanvasLayout) => (
			<SidebarLayout
				layout={at}
				sidebar="Items"
				header="Title"
				actions={<button type="button">Save</button>}
			>
				Content
			</SidebarLayout>
		)

		const { rerender } = renderUI(layout(from))

		screen.getByRole('button', { name }).focus()

		await frames()

		rerender(layout(to))

		await waitFor(() => expect(screen.getByRole('main')).toHaveFocus())
	})
})
