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

		const list = markup.getByRole('region', { name: 'Records' })

		const row = within(list).getByRole('button', { name: /^In Rainbows/ })

		expect(row.querySelector('img')).not.toBeNull()
	})

	it.each([
		['wall', 'a img'],
		['list', 'section button img'],
	])(
		'loads the covers of the %s that the reader last had in view before the others',
		async (view, covers) => {
			answer('the owner', {
				records: Array.from({ length: 12 }, (_, index) =>
					makeRecord({ id: `r${index}`, cover: makeCover(`c${index}`) }),
				),
			})

			requestCookies.set(SETTINGS_COOKIE, { value: JSON.stringify({ view }) })

			requestCookies.set(COVERS_COOKIE, { value: '8-9' })

			await renderOnServer()

			const pictures = [...document.querySelectorAll<HTMLImageElement>(covers)]

			expect(pictures).toHaveLength(12)

			const early = pictures.flatMap((picture, index) =>
				picture.getAttribute('loading') === 'eager' ? [index] : [],
			)

			expect(early).toEqual([8, 9])

			// The browser asks for them before it reads the records.
			const preloads = [
				...document.querySelectorAll<HTMLLinkElement>('link[rel="preload"][as="image"]'),
			]

			expect(preloads.map((link) => link.href)).toEqual(
				pictures.slice(8, 10).map((picture) => picture.src),
			)
		},
	)

	it('renders the viewer of the record that the address opens on the server', async () => {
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

		// The browser parses the viewer before the records, so its first paint has the viewer.
		expect(
			dialog.compareDocumentPosition(markup.getByRole('button', { name: 'Filter' })) &
				Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy()

		const viewer = within(dialog)

		expect(viewer.getByRole('heading', { name: 'In Rainbows' })).toBeInTheDocument()

		expect(dialog).toHaveAttribute('data-slot', 'lightbox')

		expect(viewer.getByRole('button', { name: 'Record details' })).toBeInTheDocument()

		expect(viewer.getByRole('button', { name: 'Tracks' })).toBeInTheDocument()

		expect(viewer.queryByText('Country')).toBeNull()
	})

	it('renders the edit form of the address over the viewer on the server', async () => {
		answer('the owner')

		address.search = 'record=r1&edit=true'

		const markup = await renderOnServer()

		const form = markup.getByRole('button', { name: 'Save changes' })

		const viewer = markup
			.getAllByRole('dialog')
			.find((dialog) => dialog.dataset.slot === 'lightbox')

		if (!viewer) throw new Error('The viewer is missing.')

		// The parts of the viewer move, so a dialog in them is not at its place in the window.
		expect(viewer).not.toContainElement(form)

		expect(viewer.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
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
