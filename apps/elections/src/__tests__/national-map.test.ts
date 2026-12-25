// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NationalMap } from '../components/national-map'
import { findContest, findElection } from '../elections/registry'
import { officeItems } from '../utilities/trail'
import { restoreBox, stubBox } from './fixtures/measured-box'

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
	afterEach(restoreBox)

	it('shows no zoom buttons, and the keys still zoom', async () => {
		render(
			h(NationalMap, {
				election,
				contest,
				rows: [{ fips: '13', winner: null, detail: [] }],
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

	it('draws the code of a state, and says its detail in the data table, with a winner or not', async () => {
		stubBox(1000, 625)

		render(
			h(NationalMap, {
				election,
				contest,
				rows: [
					{
						fips: '13',
						winner: 'Democratic',
						detail: [{ value: '59.03%', label: 'Jon Ossoff', color: 'blue' }],
					},
					{ fips: '02', winner: null, detail: [{ value: '0%', label: 'reporting' }] },
				],
				closest: [],
				heading: contest.plural,
				items: officeItems(election),
			}),
		)

		const cell = (state: string) =>
			screen.getByRole('rowheader', { name: state }).closest('tr')?.querySelector('td')?.textContent

		expect(cell('Georgia')).toBe('Democratic, 59.03% Jon Ossoff')

		expect(cell('Alaska')).toBe('0% reporting')

		expect(await screen.findByText('GA', { selector: 'svg text' })).toBeDefined()
	})
})
