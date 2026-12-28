// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { getSession } from 'auth'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, expect, it, vi } from 'vitest'
import Page, { metadata } from '../../app/collection/[id]/page'
import { readSharedCollection } from '../server/collection'
import { FOLDERS, makeRecord } from './fixtures'

vi.mock('auth', () => ({ getSession: vi.fn() }))

vi.mock('@/server/collection', () => ({ readSharedCollection: vi.fn() }))

const missing = vi.hoisted(() => new Error('not found'))

vi.mock('next/navigation', () => ({
	useSearchParams: () => new URLSearchParams(),
	notFound: () => {
		throw missing
	},
}))

vi.mock('next/headers', () => ({ cookies: async () => new Map() }))

const open = () => Page({ params: Promise.resolve({ id: 'c1' }) })

beforeEach(() => {
	vi.mocked(getSession).mockReset().mockResolvedValue(undefined)
})

it('shows the collection to a guest', async () => {
	vi.mocked(readSharedCollection).mockResolvedValue({ records: [makeRecord()], folders: FOLDERS })

	render(
		<QueryClientProvider client={new QueryClient()}>
			<UIProvider>{await open()}</UIProvider>
		</QueryClientProvider>,
	)

	expect(readSharedCollection).toHaveBeenCalledWith('c1')

	expect(screen.getByRole('link', { name: /In Rainbows/ })).toHaveAttribute(
		'href',
		'/collection/c1?record=r1',
	)

	expect(screen.getByRole('link', { name: 'Sign in' })).toBeInTheDocument()
})

it('has no page for a link that shows no collection', async () => {
	vi.mocked(readSharedCollection).mockResolvedValue(undefined)

	await expect(open()).rejects.toBe(missing)
})

it('has a name of its own, and stays out of the search engines', () => {
	expect(metadata.title).toBe('Record collection')

	expect(metadata.robots).toEqual({ index: false })
})
