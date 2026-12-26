// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { OfficeView, OverviewView } from '../components/election-views/views'
import { findContest, findElection } from '../elections/registry'
import { BR_READER } from '../server/readers/br'
import { readEntries } from '../utilities/results'
import firstRound from './fixtures/br-president.json'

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

	it('shows the result of a race for the whole country, and no part of it as an open race', async () => {
		const election = findElection('2026', 'br', 'general')

		const contest = election && findContest(election, 'president')

		if (election === undefined || contest === undefined) {
			throw new Error('The registry has no president.')
		}

		// The first round, which is not called.
		const national = BR_READER.readNationalRace(130870, firstRound, [])

		const entries = readEntries('br', contest, national)

		const result = { contest, national, entries }

		const show = (view: ReactNode) =>
			render(h(QueryClientProvider, { client: new QueryClient(), children: view }))

		const overview = show(await OverviewView({ election, results: [result] }))

		expect(screen.getByRole('link', { name: /President.*Flavio Nantes Bolsonaro/ })).toBeTruthy()

		expect(screen.queryByRole('heading', { name: 'Closest races' })).toBeNull()

		expect(screen.queryByText('Acre')).toBeNull()

		overview.unmount()

		show(OfficeView({ election, result }))

		// The votes of the whole country, over the map.
		expect(screen.getAllByText('55,960,522').length).toBeGreaterThan(0)

		expect(screen.queryByRole('heading', { name: 'Closest races' })).toBeNull()
	})
})
