// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { NationalMap } from '../components/national-map'
import { findContest, findElection } from '../elections/registry'
import { officeItems } from '../utilities/trail'

vi.mock('next/navigation', () => ({
	usePathname: () => window.location.pathname,
	useSearchParams: () => new URLSearchParams(window.location.search),
}))

const election = findElection('2026', 'us', 'midterms')

const contest = election && findContest(election, 'senate')

if (election === undefined || contest === undefined) {
	throw new Error('The registry has no 2026 Senate.')
}

describe('NationalMap', () => {
	it('shows no zoom buttons, and the keys still zoom', async () => {
		render(
			h(NationalMap, {
				election,
				contest,
				rows: [{ fips: '13', winner: null }],
				closest: [],
				heading: contest.plural,
				items: officeItems(election),
			}),
		)

		expect(screen.queryByRole('group', { name: 'Zoom' })).toBeNull()

		fireEvent.keyDown(screen.getByRole('img', { name: '2026 Senate results by state' }), {
			key: '+',
		})

		expect(await screen.findByText('Zoom 160%')).toBeDefined()
	})
})
