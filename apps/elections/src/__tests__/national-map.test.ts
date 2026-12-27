// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { NationalMap } from '../components/national-map'
import { COUNTRIES } from '../countries'
import { findContest, findElection } from '../elections/registry'
import { stubBox } from './fixtures/measured-box'

vi.mock('next/navigation', () => ({
	usePathname: () => window.location.pathname,
	useSearchParams: () => new URLSearchParams(window.location.search),
}))

const election = findElection('2026', 'us', 'midterms')

const contest = election && findContest(election, 'senate')

if (election === undefined || contest === undefined) {
	throw new Error('The registry has no 2026 Senate.')
}

const brazil = findElection('2026', 'br', 'general')

const president = brazil && findContest(brazil, 'president')

if (brazil === undefined || president === undefined) {
	throw new Error('The registry has no 2026 President of Brazil.')
}

/** The codes that the map of Brazil draws in a box. */
const brazilCodes = async (width: number, height: number) => {
	stubBox(width, height)

	const { container } = render(
		h(NationalMap, { election: brazil, contest: president, rows: [], closest: [] }),
	)

	// The box reports in a microtask, and then the map places its texts.
	await waitFor(() =>
		expect(container.querySelector('[data-slot="map-region-labels"]')).not.toBeNull(),
	)

	return [...container.querySelectorAll('[data-slot="map-region-labels"] text')].map(
		(text) => text.textContent,
	)
}

describe('NationalMap', () => {
	it('draws the code of each state of Brazil at its tallest, and none on a phone', async () => {
		const codes = await brazilCodes(646, 640)

		expect(codes.toSorted()).toEqual(
			COUNTRIES.br.regions.map(({ key }) => key.toUpperCase()).toSorted(),
		)

		cleanup()

		expect(await brazilCodes(342, 339)).toEqual([])
	})

	it('holds the width of the map, so that a tall country is at most 640 px tall', () => {
		const { container } = render(
			h(NationalMap, { election: brazil, contest: president, rows: [], closest: [] }),
		)

		const frame = container.querySelector<HTMLElement>('[style*="max-width"]')

		// The map is 1.0095 times as wide as tall, and the legend takes 13rem.
		expect(frame?.style.maxWidth).toMatch(/^calc\((13rem \+ )?646\.\d+px( \+ 13rem)?\)$/)
	})

	it('shows no zoom buttons, and the keys still zoom', async () => {
		render(
			h(NationalMap, {
				election,
				contest,
				rows: [{ id: '13', winner: null, detail: [] }],
				closest: [],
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
						id: '13',
						winner: 'Democratic',
						detail: [{ value: '59.03%', label: 'Jon Ossoff', color: 'blue' }],
					},
					{ id: '02', winner: null, detail: [{ value: '0%', label: 'reporting' }] },
				],
				closest: [],
			}),
		)

		const cell = (region: string) =>
			screen.getByRole('rowheader', { name: region }).closest('tr')?.querySelector('td')
				?.textContent

		expect(cell('Georgia')).toBe('Democratic, 59.03% Jon Ossoff')

		expect(cell('Alaska')).toBe('0% reporting')

		expect(await screen.findByText('GA', { selector: 'svg text' })).toBeDefined()
	})
})
