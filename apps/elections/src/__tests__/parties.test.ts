import { describe, expect, it } from 'vitest'
import type { CountryCode } from '../countries/types'
import {
	headParties,
	partyCode,
	partySlot,
	winnerCategories,
	winnerCategory,
} from '../elections/parties'
import type { Contest } from '../elections/registry'
import type { PartySeats } from '../types'
import { seatGroups } from '../utilities/results'

const contest: Contest = {
	slug: 'senate',
	label: 'Senate',
	plural: 'Senate',
	aggregate: 1,
	electionType: 'US Senate',
	depth: 'region',
	seats: 20,
}

/** The seats of a party in a country, with its color. */
function seats(country: CountryCode, party: string, count: number): PartySeats {
	return { party, name: party, slot: partySlot(country, party), seats: count }
}

describe('the parties of a country', () => {
	it('lists the two sides of the US at the ends of the legend, with a split between them', () => {
		expect(winnerCategories('us').map((category) => category.value)).toEqual([
			'Democratic',
			'Democratic lead',
			'Split',
			'Independent and other lead',
			'Independent and other',
			'No party lead',
			'No party',
			'Republican lead',
			'Republican',
		])
	})

	it('gives each colored party of Brazil its own category, then the other parties', () => {
		const wins = winnerCategories('br').filter((category) => category.tone !== 'soft')

		expect(wins.map((category) => category.value)).toEqual([
			'PL',
			'PT',
			'Republicanos',
			'PP',
			'PSD',
			'MDB',
			'União',
			'PSDB',
			'PSB',
			'Pode',
			'Novo',
			'PDT',
			'Rede',
			'Avante',
			'Solidariedade',
			'Cidadania',
			'PSOL',
			'PV',
			'Other',
		])

		// Two parties of one color would read as one party.
		expect(new Set(wins.map((category) => category.color)).size).toBe(wins.length)

		// The palette green is a call.
		expect(wins.map((category) => category.color)).not.toContain('green')
	})

	it.each([
		['us', 'Nonpartisan', 'No party'],
		['br', 'No party', 'Other'],
		['nz', 'No party', 'Other'],
	] as const)(
		'gives a candidate with no party in %s a color on the map',
		(country, party, category) => {
			expect(winnerCategory(country, partySlot(country, party), true)).toBe(category)
		},
	)

	it('names a party in a margin by its letter in the US and by its code in Brazil', () => {
		expect(partyCode('us', 'Democratic')).toBe('D')

		expect(partyCode('br', 'MDB')).toBe('MDB')
	})

	it('puts the seats of Brazil in order: colored parties, other parties, then open seats', () => {
		const parties = [seats('br', 'PL', 7), seats('br', 'DC', 5), seats('br', 'PT', 3)]

		expect(seatGroups('br', contest, parties).map(({ label }) => label)).toEqual([
			'PL',
			'PT',
			'DC',
			'Not called',
		])
	})

	it('shows the two sides of the US as large counts, and the two largest parties of Brazil', () => {
		const us = [
			seats('us', 'Republican', 9),
			seats('us', 'Independent', 6),
			seats('us', 'Democratic', 5),
		]

		expect(headParties('us', us).map((held) => held?.party)).toEqual(['Democratic', 'Republican'])

		const br = [seats('br', 'PT', 9), seats('br', 'União', 6), seats('br', 'PL', 5)]

		expect(headParties('br', br).map((held) => held?.party)).toEqual(['PT', 'União'])
	})
})
