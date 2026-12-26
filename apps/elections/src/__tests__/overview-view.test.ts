// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { OverviewView } from '../components/election-views/views'
import { findElection } from '../elections/registry'

vi.mock('next/navigation', () => ({
	usePathname: () => window.location.pathname,
	useSearchParams: () => new URLSearchParams(window.location.search),
}))

describe('OverviewView', () => {
	it.each([
		['us', 'midterms', true],
		['br', 'general', false],
	])('lists the latest calls only with call times, in %s', async (country, slug, listed) => {
		const election = findElection('2026', country, slug)

		if (election === undefined) throw new Error(`The registry has no election of ${country}.`)

		const view = await OverviewView({ election, results: [] })

		render(h(QueryClientProvider, { client: new QueryClient(), children: view }))

		expect(screen.queryByRole('heading', { name: 'Latest calls' }) !== null).toBe(listed)
	})
})
