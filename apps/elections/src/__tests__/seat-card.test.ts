// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it } from 'vitest'
import { SeatCard } from '../components/seat-card'
import { findContest, findElection } from '../elections/registry'
import type { PartySeats } from '../types'

const election = findElection('2026', 'us', 'midterms')

const contest = election && findContest(election, 'senate')

if (contest === undefined) throw new Error('The registry has no 2026 Senate.')

function show(democrats: number, republicans: number) {
	const parties: PartySeats[] = [
		{ party: 'Democratic', name: 'Democrats', slot: 'blue', seats: democrats },
		{ party: 'Republican', name: 'Republicans', slot: 'red', seats: republicans },
	]

	return render(h(SeatCard, { country: 'us', contest: contest as never, parties, href: '/' }))
}

/** The legend of the chart. The data table also names the parties, for a screen reader. */
const legend = () => document.querySelector('[data-slot="chart-legend"]')

describe('SeatCard', () => {
	it('names each party once when its two counts cover the chart', () => {
		show(56, 44)

		expect(legend()).toBeNull()

		for (const name of ['Democrats', 'Republicans']) {
			expect(
				screen
					.getByText(name, { selector: 'span' })
					.parentElement?.querySelector('[data-slot="swatch"]'),
			).not.toBeNull()
		}

		expect(screen.getByText('Democrats', { selector: 'span' })).toBeVisible()

		expect(screen.getByText('Republicans', { selector: 'span' })).toBeVisible()
	})

	it('keeps the legend while seats are not called', () => {
		show(50, 40)

		expect(legend()).toHaveTextContent('Not called')
	})

	it('gives each count its change from the earlier seats, once each seat is called', () => {
		const { unmount } = show(56, 44)

		expect(screen.getByText('+9')).toHaveTextContent('+9 from the day before the election')

		expect(screen.getByText('\u22129')).toHaveTextContent(
			'\u22129 from the day before the election',
		)

		unmount()

		// A party still gains seats, so a change now would read as a loss.
		show(50, 40)

		expect(screen.queryByText(/from the day before/)).toBeNull()
	})
})
