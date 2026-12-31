// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import { Activity, createElement as h, startTransition } from 'react'
import { expect, it, vi } from 'vitest'
import { ElectionRacesProvider } from '../components/election-drawer/context'
import { NationalAtlasProvider, NationalMap, NationalMapFields } from '../components/national-map'
import { findContest, findElection } from '../elections/registry'
import { deferred } from './fixtures/deferred'

// Vitest resolves next/dynamic to the Pages Router. Use the alias of the App Router.
vi.mock('next/dynamic', async () => ({
	default: (await import('next/dist/shared/lib/app-dynamic')).default,
}))

vi.mock('next/navigation', () => ({
	usePathname: () => '/2026/us/midterms/senate',
	useSearchParams: () => new URLSearchParams(),
}))

const requested = deferred<void>()
const release = deferred<void>()

vi.mock('../countries/br/atlas', async (original) => {
	requested.resolve()

	await release.promise

	return original()
})

it('keeps the previous map until the next country can render its map', async () => {
	const client = new QueryClient()

	function page(country: string, slug: string, office: string) {
		const election = findElection('2026', country, slug)
		const contest = election && findContest(election, office)

		if (!election || !contest) throw new Error('The registry lacks a contest.')

		return h(QueryClientProvider, {
			client,
			children: h(ElectionRacesProvider, {
				key: country,
				races: [],
				children: h(NationalAtlasProvider, {
					children: [
						h(NationalMapFields, { key: 'fields', election, contest }),
						h(Activity, {
							key: 'map',
							mode: 'visible',
							children: h(NationalMap, { election, contest, rows: [], closest: [] }),
						}),
					],
				}),
			}),
		})
	}

	const { rerender } = render(page('us', 'midterms', 'senate'))

	const original = await screen.findByRole('img', { name: /Senate/ })

	startTransition(() => rerender(page('br', 'general', 'president')))

	await requested.promise

	expect(screen.getByRole('img', { name: /Senate/ })).toBe(original)

	await act(async () => release.resolve())

	expect(await screen.findByRole('img', { name: /President/ })).toBeInTheDocument()

	expect(original).not.toBeInTheDocument()
})
