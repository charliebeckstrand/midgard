import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import type { PdfViewerPage, PdfViewerProps, PdfViewerTextItem } from '../../components/pdf-viewer'
import { PdfViewer } from '../../components/pdf-viewer'
import type { PdfPageText } from '../../components/pdf-viewer/pdf-viewer-document-cache'
import {
	ensureDocumentLoad,
	resetDocumentCache,
} from '../../components/pdf-viewer/pdf-viewer-document-cache'
import { BREAKPOINT_WIDTHS } from '../../utilities/responsive'
import { bySlot, deferred, renderUI, screen, setupUser, stubMatchMedia, waitFor } from '../helpers'

beforeEach(() => {
	stubMatchMedia((query) => query === `(min-width: ${BREAKPOINT_WIDTHS.lg})`)
})

/** Pages with a size, so jsdom measures them and the layer renders. */
const pages: PdfViewerPage[] = ['a', 'b', 'c'].map((id, index) => ({
	id,
	src: `page-${index + 1}.png`,
	label: `Page ${index + 1}`,
	width: 850,
	height: 1100,
	pointWidth: 612,
	pointHeight: 792,
}))

const data: PdfViewerTextItem[] = [
	{ page: 1, text: 'Invoice', rect: { x: 0.1, y: 0.1, width: 0.2, height: 0.02 } },
	{ page: 2, text: 'Total', rect: { x: 0.1, y: 0.4, width: 0.1, height: 0.02 } },
	{ page: 2, text: 'due', rect: { x: 0.25, y: 0.4, width: 0.05, height: 0.02 } },
	{ page: 3, text: 'Total', rect: { x: 0.1, y: 0.6, width: 0.1, height: 0.02 } },
]

function renderSearch(props: Partial<PdfViewerProps> = {}) {
	return renderUI(<PdfViewer pages={pages} data={data} {...props} />)
}

async function openSearch() {
	const user = setupUser()

	await user.click(screen.getByRole('button', { name: 'Search' }))

	const field = await screen.findByRole('searchbox', { name: 'Search the document' })

	await waitFor(() => expect(field).toHaveFocus())

	return { user, field }
}

/** The buttons that go to the next and to the previous match. */
const steps = () => screen.queryAllByRole('button', { name: /^(Next|Previous) match$/ })

describe('PdfViewer search', () => {
	it('offers the search where data is given', () => {
		renderSearch()

		expect(screen.getByRole('button', { name: 'Search' })).toBeInTheDocument()
	})

	it.for([
		{ name: 'without data', props: { data: undefined } },
		{ name: 'for a src that pages replace', props: { data: undefined, src: '/a.pdf' } },
		{ name: 'with search false', props: { search: false } },
	] satisfies { name: string; props: Partial<PdfViewerProps> }[])(
		'offers no search $name',
		({ props }) => {
			renderSearch(props)

			expect(screen.queryByRole('button', { name: 'Search' })).not.toBeInTheDocument()
		},
	)

	it('turns to the page of the first match, and marks it', async () => {
		const onPageChange = vi.fn()

		const { container } = renderSearch({ onPageChange })

		const { user, field } = await openSearch()

		await user.type(field, 'total')

		expect(onPageChange).toHaveBeenLastCalledWith(2)

		expect(screen.getByText('1 of 2')).toBeInTheDocument()

		const layer = bySlot(container, 'pdf-viewer-search-hits')

		expect(layer).toHaveAttribute('aria-hidden', 'true')

		const [hit] = layer?.querySelectorAll('span') ?? []

		expect(hit).toHaveAttribute('data-current')

		expect(hit?.style.left).toBe('10%')

		expect(hit?.style.top).toBe('40%')
	})

	it('steps with Enter and Shift+Enter, and wraps', async () => {
		const onPageChange = vi.fn()

		renderSearch({ onPageChange })

		const { user, field } = await openSearch()

		await user.type(field, 'total{Enter}')

		expect(screen.getByText('2 of 2')).toBeInTheDocument()

		expect(onPageChange).toHaveBeenLastCalledWith(3)

		await user.keyboard('{Enter}')

		expect(screen.getByText('1 of 2')).toBeInTheDocument()

		expect(onPageChange).toHaveBeenLastCalledWith(2)

		await user.keyboard('{Shift>}{Enter}{/Shift}')

		expect(screen.getByText('2 of 2')).toBeInTheDocument()
	})

	it('shows the steps only for more than one match', async () => {
		renderSearch()

		const { user, field } = await openSearch()

		expect(steps()).toHaveLength(0)

		await user.type(field, 'total')

		expect(steps()).toHaveLength(2)

		await user.type(field, ' due')

		expect(screen.getByText('1 of 1')).toBeInTheDocument()

		expect(steps()).toHaveLength(0)

		await user.clear(field)

		expect(steps()).toHaveLength(0)
	})

	it('steps with the buttons of the panel', async () => {
		renderSearch()

		const { user, field } = await openSearch()

		await user.type(field, 'total')

		await user.click(screen.getByRole('button', { name: 'Next match' }))

		expect(screen.getByText('2 of 2')).toBeInTheDocument()

		await user.click(screen.getByRole('button', { name: 'Previous match' }))

		expect(screen.getByText('1 of 2')).toBeInTheDocument()
	})

	it('says when nothing matches, and shows no steps', async () => {
		const { baseElement } = renderSearch()

		const { user, field } = await openSearch()

		// With no query there is nothing to say.
		expect(bySlot(baseElement, 'pdf-viewer-search-status')).toBeEmptyDOMElement()

		await user.type(field, 'refund')

		expect(screen.getByText('No matches')).toBeInTheDocument()

		expect(steps()).toHaveLength(0)
	})

	it('says that it searches, and then that a document has no text', async () => {
		const read = deferred<PdfPageText>()

		onTestFinished(() => resetDocumentCache())

		ensureDocumentLoad('/scan.pdf', async (report) => {
			report.open([{ id: 1, src: 'page.png', width: 850, height: 1100 }])

			report.read(() => read.promise)
		})

		const { baseElement } = renderSearch({ pages: undefined, src: '/scan.pdf', data: undefined })

		await waitFor(() => expect(screen.getByRole('button', { name: 'Search' })).toBeEnabled())

		const { user, field } = await openSearch()

		await user.type(field, 'total')

		// The reader sees a spinner, and a screen reader hears the text from the live region.
		const status = bySlot(baseElement, 'pdf-viewer-search-status')

		const spinner = bySlot(baseElement, 'loading-spinner')

		expect(status).toContainElement(spinner)

		expect(spinner).toHaveAttribute('aria-hidden', 'true')

		expect(status).toHaveRole('status')

		expect(screen.getByText('Searching…')).toHaveClass('sr-only')

		expect(steps()).toHaveLength(0)

		read.resolve({ text: '', draw: async () => document.createElement('div') })

		expect(await screen.findByText('No text to search')).toBeInTheDocument()

		expect(bySlot(baseElement, 'loading-spinner')).not.toBeInTheDocument()
	})

	it('holds the steps until each page is read', async () => {
		const last = deferred<void>()

		onTestFinished(() => resetDocumentCache())

		const ids = Array.from({ length: 17 }, (_, index) => index + 1)

		ensureDocumentLoad('/long.pdf', async (report) => {
			report.open(ids.map((id) => ({ id, src: 'page.png', width: 850, height: 1100 })))

			// The search reads 16 pages at a time, so page 17 is alone in the last read.
			report.read(async (index) => {
				if (index === 16) await last.promise

				return { text: 'total', draw: async () => document.createElement('div') }
			})
		})

		renderSearch({ pages: undefined, src: '/long.pdf', data: undefined })

		await waitFor(() => expect(screen.getByRole('button', { name: 'Search' })).toBeEnabled())

		const { user, field } = await openSearch()

		await user.type(field, 'total')

		// The pages of the first read have their matches, and the last page has none yet.
		await waitFor(() => expect(screen.getAllByText('1 match')).toHaveLength(16))

		expect(steps()).toHaveLength(0)

		last.resolve()

		expect(await screen.findByText('1 of 17')).toBeInTheDocument()

		expect(steps()).toHaveLength(2)
	})

	it('keeps the page with navigate false', async () => {
		const onPageChange = vi.fn()

		const { container } = renderSearch({ onPageChange, search: { navigate: false } })

		const { user, field } = await openSearch()

		await user.type(field, 'total')

		expect(screen.getByText('1 of 2')).toBeInTheDocument()

		expect(onPageChange).not.toHaveBeenCalled()

		// The page on screen has no match, so it has no layer.
		expect(bySlot(container, 'pdf-viewer-search-hits')).not.toBeInTheDocument()
	})

	it('paints no match with highlight false', async () => {
		const { container } = renderSearch({ search: { highlight: false } })

		const { user, field } = await openSearch()

		await user.type(field, 'total')

		expect(screen.getByText('1 of 2')).toBeInTheDocument()

		expect(bySlot(container, 'pdf-viewer-search-hits')).not.toBeInTheDocument()
	})

	it('marks each thumbnail of a page with a match with a badge of the number', async () => {
		renderSearch()

		const badges = () =>
			screen
				.getAllByRole('button', { name: /^Go to Page/ })
				.flatMap((tile) => [...tile.querySelectorAll('[data-slot="badge"]')])

		// No query, no badges.
		expect(badges()).toHaveLength(0)

		const { user, field } = await openSearch()

		await user.type(field, 't')

		// "Invoice" has no "t", "Total due" has two, and the last "Total" has two.
		expect(badges().map((badge) => badge.textContent)).toEqual(['2 matches', '2 matches'])

		const tiles = screen.getAllByRole('button', { name: /^Go to Page/ })

		expect(tiles[0]).not.toHaveAccessibleDescription()

		expect(tiles[1]).toHaveAccessibleDescription('2 matches')

		expect(tiles[2]).toHaveAccessibleDescription('2 matches')

		// One match takes the singular.
		await user.clear(field)

		await user.type(field, 'due')

		expect(badges().map((badge) => badge.textContent)).toEqual(['1 match'])

		expect(tiles[1]).toHaveAccessibleDescription('1 match')

		await user.clear(field)

		expect(badges()).toHaveLength(0)
	})

	it('gives the badge of a thumbnail the color of the matches', async () => {
		renderSearch({ search: { highlight: { color: 'blue' } } })

		const { user, field } = await openSearch()

		await user.type(field, 'due')

		const [badge] = screen
			.getAllByRole('button', { name: /^Go to Page/ })
			.flatMap((tile) => [...tile.querySelectorAll('[data-slot="badge"]')])

		expect(badge?.className).toMatch(/\bbg-blue-/)

		expect(badge?.className).not.toMatch(/amber/)
	})

	it('adds no search mark and no description to the tiles of a viewer with no search', () => {
		renderSearch({ search: false })

		for (const tile of screen.getAllByRole('button', { name: /^Go to Page/ })) {
			expect(tile).not.toHaveAttribute('aria-describedby')
		}
	})

	it('clears the query on the first Escape, and closes the panel on the next', async () => {
		const { container } = renderSearch()

		const { user, field } = await openSearch()

		await user.type(field, 'total')

		await user.keyboard('{Escape}')

		expect(field).toHaveValue('')

		expect(bySlot(container, 'pdf-viewer-search-hits')).not.toBeInTheDocument()

		await user.keyboard('{Escape}')

		await waitFor(() => expect(screen.queryByRole('searchbox')).not.toBeInTheDocument())
	})

	it('keeps the matches on the page when the panel closes, and holds the trigger down', async () => {
		const { container } = renderSearch()

		const { user, field } = await openSearch()

		await user.type(field, 'total')

		const trigger = screen.getByRole('button', { name: 'Search' })

		await user.click(trigger)

		await waitFor(() => expect(screen.queryByRole('searchbox')).not.toBeInTheDocument())

		expect(bySlot(container, 'pdf-viewer-search-hits')).toBeInTheDocument()

		expect(trigger).toHaveAttribute('data-variant', 'soft')
	})
})
