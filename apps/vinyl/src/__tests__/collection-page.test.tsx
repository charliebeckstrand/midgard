// @vitest-environment jsdom
import { QueryClient } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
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

		for (const name of ['More', 'Settings', 'Account']) {
			expect(screen.getByRole('button', { name })).toBeInTheDocument()
		}

		expect(screen.getByRole('link', { name: /In Rainbows/ })).toHaveAttribute(
			'href',
			`/collection/${ID}?record=r1`,
		)
	})

	it('shares the address of the page', async () => {
		const writeText = vi.fn(async (_text: string) => {})

		Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })

		answer('the owner')

		render(await page())

		fireEvent.click(screen.getByRole('button', { name: 'More' }))

		// In jsdom, the open menu hides itself, so its row has no name.
		fireEvent.click(await screen.findByText('Share'))

		await waitFor(() =>
			expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/collection/${ID}`),
		)
	})

	it('reads the lists again in the browser when those of the server are not new', async () => {
		answer('the owner')

		const own = await readOwnCollection(ID)

		if (own === undefined) throw new Error('The owner has a collection.')

		const added = makeRecord({ id: 'r2', title: 'Kid A' })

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
			`redirect to /login for /collection/${ID}?genre=jazz&genre=rock&record=r1`,
		)

		await expect(open()).rejects.toThrow(`redirect to /login for /collection/${ID}`)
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
