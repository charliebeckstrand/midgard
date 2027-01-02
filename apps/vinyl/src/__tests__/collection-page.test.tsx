// @vitest-environment jsdom
import { QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Reader } from './collection-page-fixture'
import {
	ID,
	answer,
	generateMetadata,
	missing,
	open,
	page,
	readOwnCollection,
} from './collection-page-fixture'
import { FOLDERS, makeRecord } from './fixtures'

describe('for its owner', () => {
	it('shows the whole app, at the address of the collection', async () => {
		answer('the owner')

		render(await page())

		expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Collection')

		for (const name of ['Search', 'Account']) {
			expect(screen.getByRole('button', { name })).toBeInTheDocument()
		}

		// The menu of the user has the settings, and the search has the scanner.
		for (const name of ['Settings', 'Scan', 'More']) {
			expect(screen.queryByRole('button', { name })).toBeNull()
		}

		expect(screen.getByRole('link', { name: /In Rainbows/ })).toHaveAttribute(
			'href',
			`/collection/${ID}?record=r1`,
		)
	})

	it('reads the years of its albums in the browser', async () => {
		answer('the owner', { records: [makeRecord({ albumId: '7' })] })

		const request = vi.fn(async (_url: string) => Response.json({ 7: 1969 }))

		vi.stubGlobal('fetch', request)

		render(await page(new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } })))

		await waitFor(() => expect(request.mock.calls[0]?.[0]).toBe('/api/catalog/years?album=7'))
	})

	it('reads the lists again in the browser when those of the server are not new', async () => {
		// The albums have their years, so the page asks for none.
		answer('the owner', { records: [makeRecord({ albumYear: 2007 })] })

		const own = await readOwnCollection(ID)

		if (own === undefined) throw new Error('The owner has a collection.')

		const added = makeRecord({ id: 'r2', title: 'Kid A', albumYear: 2000 })

		const request = vi.fn(async (url: string) =>
			Response.json(url.endsWith('/records') ? [added] : FOLDERS),
		)

		vi.stubGlobal('fetch', request)

		vi.mocked(readOwnCollection).mockResolvedValue({
			...own,
			records: { ...own.records, readAt: Date.now() - 60_000 },
		})

		const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } })

		render(await page(client))

		expect(await screen.findByRole('link', { name: /Kid A/ })).toBeInTheDocument()

		// The folders are new, so they need no read.
		expect(request).toHaveBeenCalledOnce()
	})
})

describe('for each other reader', () => {
	it.each<Reader>(['another user', 'a guest'])('only shows the records to %s', async (reader) => {
		answer(reader)

		render(await page())

		expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Collection')

		expect(screen.getByRole('link', { name: /In Rainbows/ })).toHaveAttribute(
			'href',
			`/collection/${ID}?record=r1`,
		)

		expect(screen.queryByRole('button', { name: 'More' })).toBeNull()

		expect(screen.queryAllByRole('link', { name: 'Sign in' })).toHaveLength(
			reader === 'a guest' ? 1 : 0,
		)
	})

	it('tells another user that no collection is there', async () => {
		answer('another user', { exists: false })

		await expect(open()).rejects.toBe(missing)
	})

	it('sends a guest to the sign-in where no collection is, and back to the same address', async () => {
		answer('a guest', { exists: false })

		await expect(open({ genre: ['jazz', 'rock'], record: 'r1' })).rejects.toThrow(
			`redirect to /login?next=${encodeURIComponent(`/collection/${ID}?genre=jazz&genre=rock&record=r1`)}`,
		)

		await expect(open()).rejects.toThrow(
			`redirect to /login?next=${encodeURIComponent(`/collection/${ID}`)}`,
		)
	})
})

it.each<[Reader, unknown]>([
	['the owner', { absolute: 'Vinyl' }],
	['another user', 'Collection'],
	['a guest', 'Collection'],
])('has the tab title for %s, and stays out of the search engines', async (reader, title) => {
	answer(reader)

	expect(await generateMetadata({ params: Promise.resolve({ id: ID }) })).toMatchObject({
		title,
		robots: { index: false },
	})
})
