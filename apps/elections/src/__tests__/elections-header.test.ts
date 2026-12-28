// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ElectionsHeader } from '../components/elections-header'
import { RaceSearch, RaceSearchProvider } from '../components/race-search'
import type { Election } from '../elections/registry'
import { findElection } from '../elections/registry'
import { electionCrumbs } from '../utilities/trail'

/** The path of the page that the header is on. */
let pathname = '/'

vi.mock('next/navigation', () => ({
	usePathname: () => pathname,
	useRouter: () => ({ push: () => {}, prefetch: () => {} }),
}))

const midterms = findElection('2026', 'us', 'midterms')

if (midterms === undefined) throw new Error('The registry has no 2026 midterms.')

const election: Election = midterms

describe('ElectionsHeader', () => {
	it('puts the icon of the search in line with the settings', () => {
		render(h(RaceSearchProvider, { children: h(RaceSearch, { elections: [] }) }))

		expect(screen.getByRole('button', { name: 'Search elections' })).toHaveAttribute(
			'data-variant',
			'flush',
		)
	})

	it('puts the icon of the settings at the edge of the content', () => {
		pathname = '/'

		render(h(ElectionsHeader, { crumbs: electionCrumbs(election) }))

		expect(screen.getByRole('button', { name: 'Settings' })).toHaveAttribute(
			'data-variant',
			'flush',
		)
	})

	it('links each crumb to its own level', () => {
		pathname = '/2026/us/midterms/senate'

		render(h(ElectionsHeader, { crumbs: electionCrumbs(election) }))

		const hrefs = ['Elections', '2026', 'United States', 'Midterms'].map((name) =>
			screen.getByRole('link', { name }).getAttribute('href'),
		)

		expect(hrefs).toEqual(['/', '/2026', '/2026/us', '/2026/us/midterms'])

		expect(screen.queryByRole('button', { name: /Midterms/ })).toBeNull()
	})

	it('marks the election crumb as the current page only on the overview', () => {
		pathname = '/2026/us/midterms/senate'

		render(h(ElectionsHeader, { crumbs: electionCrumbs(election) }))

		expect(screen.getByRole('link', { name: 'Midterms' }).getAttribute('aria-current')).toBeNull()

		cleanup()

		pathname = '/2026/us/midterms'

		render(h(ElectionsHeader, { crumbs: electionCrumbs(election) }))

		expect(screen.queryByRole('link', { name: 'Midterms' })).toBeNull()

		expect(
			screen.getByText('Midterms').closest('[aria-current]')?.getAttribute('aria-current'),
		).toBe('page')
	})
})
