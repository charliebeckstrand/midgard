// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it } from 'vitest'
import { ElectionList } from '../components/election-list'
import { ELECTIONS, electionPath } from '../elections/registry'
import { electionDays } from '../utilities/levels'

describe('ElectionList', () => {
	it('gives each election a card that links to it, with a focus ring that no box clips', () => {
		render(h(ElectionList, { elections: ELECTIONS, flags: {}, days: {} }))

		const cards = screen.getAllByRole('link')

		expect(cards.map((card) => card.getAttribute('href'))).toEqual(ELECTIONS.map(electionPath))

		for (const card of cards) expect(card).toHaveClass('focus-visible:-outline-offset-2')
	})

	it('titles each card with the country, and leaves the year to the heading over the list', () => {
		render(h(ElectionList, { elections: ELECTIONS, flags: {}, days: electionDays(ELECTIONS) }))

		expect(screen.getAllByRole('link').map((card) => card.textContent)).toEqual([
			'New ZealandGeneral Election, November 7',
			'United StatesMidterms, November 3',
			'BrazilGeneral Election, October 4',
		])
	})
})
