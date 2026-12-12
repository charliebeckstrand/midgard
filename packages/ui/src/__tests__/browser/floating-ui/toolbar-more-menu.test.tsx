import { Square } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { IconButton } from '../../../components/icon-button'
import { MenuItem } from '../../../components/menu'
import { Toolbar, ToolbarGroup, ToolbarSeparator } from '../../../components/toolbar'
import { Glyph } from '../../../primitives/glyph/glyph'
import { renderUI, screen, waitFor, within } from '../../helpers'

/**
 * A `Toolbar` with `overflow="more"` and `moreMenu`: More opens a Menu of the
 * children that the row cannot hold, in place of the next page (real floating
 * engine). A press of the pointer on More or on a row leaves the focus where
 * it is, as in the toolbar of a Wysiwyg, and a key opens the Menu on its first
 * row. The browser suite mocks `@floating-ui/react`, which records no open
 * event and places no panel, so these cases are here. The tests of the pages
 * of More are in `browser/toolbar-overflow-more.test.tsx`.
 *
 * Each group holds two 40 px buttons. At 180 px, the row holds the first
 * group, and the rest waits behind More.
 */
function Probe({ menu = true }: { menu?: boolean }) {
	return (
		<>
			<input aria-label="Field" />
			<div style={{ width: 180 }}>
				<Toolbar
					aria-label="Editor"
					overflow="more"
					moreMenu={
						menu
							? (first) => (
									<>
										<MenuItem checked={false}>{`From ${first}`}</MenuItem>
										<MenuItem>Next</MenuItem>
									</>
								)
							: undefined
					}
				>
					{(['a', 'b', 'c'] as const).flatMap((group, index) => [
						...(index > 0 ? [<ToolbarSeparator key={`separator-${group}`} />] : []),
						<ToolbarGroup key={group} aria-label={group}>
							{[1, 2].map((item) => (
								<IconButton
									key={item}
									tooltip
									aria-label={`${group}${item}`}
									icon={<Glyph icon={Square} />}
								/>
							))}
						</ToolbarGroup>,
					])}
				</Toolbar>
			</div>
		</>
	)
}

async function renderProbe() {
	const { rerender } = renderUI(<Probe />)

	const field = screen.getByRole('textbox', { name: 'Field' })

	const more = within(screen.getByRole('toolbar')).getByRole('button', { name: 'More' })

	await waitFor(() => expect(more.closest('[inert]')).toBeNull())

	return { field, more, rerender }
}

describe('Toolbar More menu (real floating engine)', () => {
	it('opens below More on a press, and runs a row, with the focus where it was', async () => {
		const { field, more } = await renderProbe()

		field.focus()

		await userEvent.click(more)

		const menu = await screen.findByRole('menu')

		// The first child that the row cannot hold.
		const row = within(menu).getByRole('menuitemcheckbox', { name: /^From [1-9]/ })

		expect(field).toHaveFocus()

		// More does not page.
		expect(document.querySelector('[data-slot="toolbar-back"]')).toBeNull()

		await waitFor(() =>
			expect(menu.getBoundingClientRect().top).toBeGreaterThanOrEqual(
				more.getBoundingClientRect().bottom,
			),
		)

		await userEvent.click(row)

		await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())

		expect(field).toHaveFocus()
	})

	it('opens on its first row from a key, and the arrow keys move between rows', async () => {
		const { more } = await renderProbe()

		more.focus()

		await userEvent.keyboard('{Enter}')

		const menu = await screen.findByRole('menu')

		await waitFor(() => expect(within(menu).getByRole('menuitemcheckbox')).toHaveFocus())

		await userEvent.keyboard('{ArrowDown}')

		expect(within(menu).getByRole('menuitem', { name: 'Next' })).toHaveFocus()
	})

	it('does not open the Menu again when `moreMenu` goes and comes back', async () => {
		const { more, rerender } = await renderProbe()

		await userEvent.click(more)

		await screen.findByRole('menu')

		// As on a phone that turns: More pages, and the Menu goes.
		rerender(<Probe menu={false} />)

		await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())

		rerender(<Probe />)

		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'More' }).closest('[inert]')).toBeNull(),
		)

		expect(screen.queryByRole('menu')).toBeNull()
	})
})
