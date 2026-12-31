// @vitest-environment jsdom
import { within } from '@testing-library/react'
import { renderToReadableStream } from 'react-dom/server.edge'
import { describe, expect, it } from 'vitest'
import { SETTINGS_COOKIE } from '../utilities/collection-settings'
import { COVERS_COOKIE } from '../utilities/covers-cookie'
import type { Reader } from './collection-page-fixture'
import { address, answer, page, requestCookies } from './collection-page-fixture'
import { makeCover, makeRecord } from './fixtures'

// Keep server-rendered markup in an isolated file, so React never renders
// the same context with both its server and client renderers in one worker.
/** Renders the page on the server, and gives its document. */
async function renderOnServer() {
	const stream = await renderToReadableStream(await page())

	document.body.innerHTML = await new Response(stream).text()

	return within(document.body)
}

describe('for its owner', () => {
	it('renders the records with the header, and has no loader', async () => {
		answer('the owner')

		const markup = await renderOnServer()

		expect(markup.getByRole('heading', { level: 1 })).toHaveTextContent('Collection')

		// Content that streams in after the shell is in a hidden box, which a query by role leaves out.
		expect(markup.getByRole('link', { name: /In Rainbows/ })).toBeInTheDocument()

		expect(markup.queryByText('Loading your records')).not.toBeInTheDocument()
	})

	it('renders the view of the cookie on the server', async () => {
		answer('the owner')

		requestCookies.set(SETTINGS_COOKIE, { value: '{"view":"list"}' })

		const markup = await renderOnServer()

		const grid = markup.getByRole('grid', { name: 'Records' })

		const phone = markup.getByRole('region', { name: 'Records' })

		expect(phone.closest('.sm\\:hidden')).not.toBeNull()

		expect(
			within(phone)
				.getByRole('button', { name: /In Rainbows/ })
				.querySelector('img'),
		).not.toBeNull()

		expect(grid.closest('[data-view="list"]')).toHaveClass('max-sm:hidden')

		// Only the wide list scrolls inside a page of fixed height.
		expect(
			grid.closest('[data-view="list"]')?.closest('.sm\\:has-data-\\[view\\=list\\]\\:h-dvh'),
		).not.toBeNull()
	})

	it('preloads only the saved phone thumbnails below the Grid breakpoint', async () => {
		answer('the owner', {
			records: Array.from({ length: 6 }, (_, index) =>
				makeRecord({ id: `r${index}`, cover: makeCover(`c${index}`) }),
			),
		})
		requestCookies.set(SETTINGS_COOKIE, { value: '{"view":"list"}' })
		requestCookies.set(COVERS_COOKIE, { value: '3-4' })

		const markup = await renderOnServer()
		const phone = markup.getByRole('region', { name: 'Records' })
		const pictures = [...phone.querySelectorAll('img')]
		const links = [...document.querySelectorAll<HTMLLinkElement>('link[as="image"]')]

		// A second, lazy copy in the hidden Grid can displace the first from the WebKit cache.
		const grid = markup.getByRole('grid', { name: 'Records' })
		const thumbnails = new Set(pictures.map((image) => image.src))

		expect(thumbnails.size).toBe(6)

		expect([...grid.querySelectorAll('img')].some((image) => thumbnails.has(image.src))).toBe(false)

		expect(links.map((link) => link.href)).toEqual(pictures.slice(3, 5).map((image) => image.src))

		for (const link of links) {
			expect(link.media).toBe('(width < 40rem)')

			expect(link).toHaveAttribute('fetchpriority', 'high')
		}

		expect(phone.querySelectorAll('picture source[media="(width >= 40rem)"]')).toHaveLength(6)
	})

	it('loads the covers that the reader last had in view before the others', async () => {
		answer('the owner', {
			records: Array.from({ length: 12 }, (_, index) =>
				makeRecord({ id: `r${index}`, cover: makeCover(`c${index}`) }),
			),
		})

		requestCookies.set(COVERS_COOKIE, { value: '8-9' })

		await renderOnServer()

		const pictures = [...document.querySelectorAll('a img')]

		const early = pictures.flatMap((picture, index) =>
			picture.getAttribute('loading') === 'eager' ? [index] : [],
		)

		expect(early).toEqual([8, 9])
	})

	it('renders the drawer of the record that the address opens on the server', async () => {
		const record = makeRecord({
			country: 'US',
			label: 'TBD Records',
			catalogNumber: 'TBD0001',
			format: '12-inch',
			releasedOn: '2008-01-01',
			rating: 4,
		})

		answer('the owner', { records: [record] })

		address.search = 'record=r1'

		const markup = await renderOnServer()

		const dialog = markup.getByRole('dialog')

		// The browser parses the drawer before the records, so its first paint has the drawer.
		expect(
			dialog.compareDocumentPosition(markup.getByRole('tablist', { name: 'View' })) &
				Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy()

		const drawer = within(dialog)

		expect(drawer.getByRole('heading', { name: 'In Rainbows' })).toBeInTheDocument()

		// The server does not know the screen, so it renders the facts for each, and the CSS shows one.
		const [wide, phone, ...others] = drawer.getAllByText('Country')

		expect(wide?.closest('.max-md\\:hidden')).not.toBeNull()

		expect(phone?.closest('.md\\:hidden')).not.toBeNull()

		expect(others).toEqual([])
	})
})

it.each<Reader>(['the owner', 'a guest'])(
	'has the button of the credit of Discogs for %s',
	async (reader) => {
		answer(reader)

		const markup = await renderOnServer()

		expect(markup.getByRole('button', { name: 'Data provided by Discogs.' })).toBeInTheDocument()
	},
)

describe.each<Reader>(['the owner', 'a guest'])('the title for %s', (reader) => {
	it.each([
		['folder=office', 'Office'],
		['artist=radiohead', 'Radiohead'],
	])('names what %s shows, on the server', async (search, name) => {
		answer(reader)

		address.search = search

		const markup = await renderOnServer()

		expect(markup.getByRole('heading', { level: 1 })).toHaveTextContent(name)
	})
})
