import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { setupUser } from '../../__tests__/helpers/setup-user.ts'
import { OffcanvasContext } from '../../primitives/offcanvas'
import { SearchButton } from '../search/ui/search-button.tsx'
import { DocsSearch, SearchPaletteHost } from '../search/ui/search-provider.tsx'
import '../search/ui/search-palette.tsx'

// The button of the search in the mobile sidebar closes the sidebar in the
// press of a pick, as an item of the sidebar does. The search and the sidebar
// thus close in the same frame, and the sidebar does not wait for the router to
// load the new page. A close of the search with no pick keeps the sidebar, and
// so does a click that opens the result in a new tab.

// The first import of the palette transforms its module graph, which can take
// longer than the budget of `findBy`. The tests are about the press, not the load.
// Thus the file imports the palette before the cases. The import is static,
// not in a `beforeAll`, because an import has no time limit. On a cold module
// cache, the compiled run transforms the graph, and on a busy runner that took
// more than the hook limit.

function renderSearch() {
	const close = vi.fn()

	render(
		<MemoryRouter>
			<DocsSearch>
				<OffcanvasContext value={{ close }}>
					<SearchButton />
				</OffcanvasContext>
				<SearchPaletteHost />
			</DocsSearch>
		</MemoryRouter>,
	)

	return { close }
}

describe('a pick in the docs search from the sidebar button', () => {
	it('closes the sidebar in the press of the pick', async () => {
		const user = setupUser()

		const { close } = renderSearch()

		await user.click(screen.getByRole('button', { name: 'Search' }))

		await user.type(await screen.findByRole('combobox'), 'Button')

		const [option] = await screen.findAllByRole('option')

		expect(close).not.toHaveBeenCalled()

		await user.click(option as HTMLElement)

		expect(close).toHaveBeenCalledTimes(1)
	})

	// A Ctrl click opens the entry in a new tab, and the page stays.
	it('keeps the sidebar open on a Ctrl click of a result', async () => {
		const user = setupUser()

		const { close } = renderSearch()

		await user.click(screen.getByRole('button', { name: 'Search' }))

		await user.type(await screen.findByRole('combobox'), 'Button')

		const [option] = await screen.findAllByRole('option')

		await user.keyboard('{Control>}')

		await user.click(option as HTMLElement)

		await user.keyboard('{/Control}')

		expect(close).not.toHaveBeenCalled()
	})

	it('keeps the sidebar open on a close with no pick', async () => {
		const user = setupUser()

		const { close } = renderSearch()

		await user.click(screen.getByRole('button', { name: 'Search' }))

		await screen.findByRole('combobox')

		await user.keyboard('{Escape}')

		expect(screen.queryByRole('combobox')).toBeNull()

		expect(close).not.toHaveBeenCalled()
	})
})
