import { beforeAll, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { Wysiwyg, WysiwygToolbar } from '../../../modules/wysiwyg'
import { fireEvent, renderUI, screen, waitFor, within } from '../../helpers'
import { editable } from '../helpers/wysiwyg'

/**
 * The Wysiwyg toolbar on a phone. Each button is 44 px square, the size of a
 * touch target. More opens a menu of the actions that the row cannot hold, in
 * place of the next page, because few 44 px buttons fit on the row. A press of
 * More or of a row keeps the focus in the field, so the virtual keyboard
 * stays open. The fine half, where More pages, is in
 * `browser/wysiwyg-toolbar-more.test.tsx`.
 */
describe('Wysiwyg toolbar on a phone (real browser)', () => {
	// A phone is narrower than `sm` (`PHONE_QUERY`).
	beforeAll(() => page.viewport(390, 700))

	function renderField(defaultValue = 'Text') {
		return renderUI(
			<div style={{ width: 340 }}>
				<Wysiwyg aria-label="Notes" defaultValue={defaultValue}>
					<WysiwygToolbar />
				</Wysiwyg>
			</div>,
		)
	}

	function getRow(): HTMLElement {
		return screen.getByRole('toolbar', { name: 'Formatting' })
	}

	function getMore(): HTMLElement {
		return within(getRow()).getByRole('button', { name: 'More' })
	}

	it('gives each button of the toolbar a 44 px square', async () => {
		renderField()

		await editable()

		const row = getRow()

		await waitFor(() => expect(getMore().closest('[inert]')).toBeNull())

		for (const button of [within(row).getByRole('button', { name: 'Bold' }), getMore()]) {
			const box = button.getBoundingClientRect()

			expect([box.width, box.height]).toEqual([44, 44])
		}

		expect(row.getBoundingClientRect().height).toBe(44)
	})

	it('opens a menu of the rest on More, and runs a row, with the focus in the field', async () => {
		renderField()

		const field = await editable()

		await waitFor(() => expect(getMore().closest('[inert]')).toBeNull())

		await userEvent.click(getMore())

		const menu = await screen.findByRole('menu')

		expect(field).toHaveFocus()

		// No page: More opens the menu.
		expect(getRow().querySelector('[data-slot="toolbar-back"]')).toBeNull()

		// The bold group fits on the row, so the menu starts at the headings.
		expect(menu.querySelector('[role^="menuitem"]')).toHaveAccessibleName('Heading 1')

		expect(within(menu).getByRole('menuitem', { name: 'Link' })).toBeInTheDocument()

		const quote = within(menu).getByRole('menuitemcheckbox', { name: 'Quote' })

		expect(quote).toBeUnchecked()

		// The browser suite mocks the floating engine, which places no panel, so
		// the press goes to the row itself. The panel cancels the focus move of
		// its mouse down.
		expect(fireEvent.mouseDown(quote)).toBe(false)

		quote.click()

		await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())

		expect(field).toHaveFocus()

		expect(field.querySelector('blockquote')).not.toBeNull()

		await userEvent.click(getMore())

		expect(
			within(await screen.findByRole('menu')).getByRole('menuitemcheckbox', { name: 'Quote' }),
		).toBeChecked()
	})
})
