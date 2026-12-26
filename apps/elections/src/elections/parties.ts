import type { MapCategory } from 'ui/modules/map'
import type { PartySeats, PartySlot } from '../types'

/**
 * The parties of each country: the color of each, its place on the map legend
 * and the seat chart, and its code in a margin. A screen reads a party from
 * here, never by its name.
 */

/** A party with a color of its own. */
type Party = {
	/** The party, as civicAPI names it, such as `Democratic`. */
	party: string
	/** Its color. Green stays free, because green is a call. */
	slot: PartySlot
}

/** The parties of a country. */
type CountryParties = {
	/** The parties with a color of their own, in the order of the map legend. */
	parties: readonly Party[]
	/** Each other party: one name on the map legend, and one color. */
	other: Party
	/** The names that civicAPI gives a candidate with no party. They take zinc. */
	none: ReadonlySet<string>
	/**
	 * Two parties that face each other, such as the two of the US. The first
	 * starts the seat chart and the map legend, and the second ends them. A
	 * country with no such pair lists its parties by their seats.
	 */
	sides?: readonly [start: Party, end: Party]
	/** The code of a party in a margin, such as `D` for `Democratic`. */
	code: (party: string) => string
}

/** The party of a choice with none, such as `None of These Candidates` on the ballot of Nevada. */
export const NO_PARTY = 'No party'

const DEMOCRATIC: Party = { party: 'Democratic', slot: 'blue' }

const REPUBLICAN: Party = { party: 'Republican', slot: 'red' }

const COUNTRIES: Readonly<Record<string, CountryParties>> = {
	br: {
		parties: [
			{ party: 'PL', slot: 'blue' },
			{ party: 'PT', slot: 'red' },
			{ party: 'Republicanos', slot: 'violet' },
			{ party: 'PP', slot: 'sky' },
			{ party: 'PSD', slot: 'orange' },
			{ party: 'MDB', slot: 'amber' },
		],
		other: { party: 'Other', slot: 'zinc' },
		none: new Set([NO_PARTY]),
		// Most parties are known by their code, and civicAPI gives it as the name.
		code: (party) => party,
	},
	us: {
		parties: [DEMOCRATIC, REPUBLICAN],
		// Amber is only for a third party, so a nonpartisan race takes zinc.
		other: { party: 'Independent and other', slot: 'amber' },
		none: new Set(['Nonpartisan', 'Write-In', NO_PARTY]),
		sides: [DEMOCRATIC, REPUBLICAN],
		code: (party) => party.charAt(0).toUpperCase(),
	},
}

/** The parties of a country. A country of an election must have them, so a code with none throws. */
function countryParties(country: string): CountryParties {
	const found = COUNTRIES[country]

	if (found === undefined) throw new Error(`The country ${country} has no parties.`)

	return found
}

/** The color of a party in a country: its own, zinc for no party, or the color of the other parties. */
export function partySlot(country: string, party: string): PartySlot {
	const { parties, other, none } = countryParties(country)

	if (none.has(party)) return 'zinc'

	return parties.find((held) => held.party === party)?.slot ?? other.slot
}

/** The code of a party in a margin, such as `D` or `PL`. */
export function partyCode(country: string, party: string): string {
	return countryParties(country).code(party)
}

/** The name of the soft tone of a party on a map, such as `Democratic lead`. */
function leadCategory(party: string): string {
	return `${party} lead`
}

/**
 * The category of a color on the Winner map of a country: the party of the
 * color, such as `Democratic`, or its lead, such as `Democratic lead`. `null` for a
 * color that no party has, such as zinc in the US.
 *
 * @param won - The party won, or its count ended. Else, the party leads.
 */
export function winnerCategory(country: string, slot: PartySlot, won: boolean): string | null {
	const { parties, other } = countryParties(country)

	const party = [...parties, other].find((held) => held.slot === slot)?.party

	if (party === undefined) return null

	return won ? party : leadCategory(party)
}

/** The category of a tie of two parties in a region with many seats. */
export const SPLIT = 'Split'

/** The two categories of a party on a map: a win, and the soft tone of a lead. */
function partyCategories({ party, slot }: Party): MapCategory[] {
	return [
		{ value: party, color: slot },
		{ value: leadCategory(party), color: slot, tone: 'soft' },
	]
}

/**
 * The categories of the Winner map of a country, in the order of its legend. A
 * race that is not called takes the soft tone of the party that leads it, so it
 * reads apart from a win.
 */
export function winnerCategories(country: string): MapCategory[] {
	const { parties, other, sides } = countryParties(country)

	if (sides === undefined) return [...parties, other].flatMap(partyCategories)

	const [start, end] = sides

	return [
		...partyCategories(start),
		{ value: SPLIT, color: start.slot, stripes: end.slot },
		...partyCategories(other).reverse(),
		...partyCategories(end).reverse(),
	]
}

/**
 * The place of a party on the seat chart, from its start: the first side, then
 * the other parties, then the seats that are not called (`null`), then the
 * second side. The majority line thus falls between the two sides. In a country
 * with no sides, the parties with a color come first and the open seats last.
 */
export function seatOrder(country: string, slot: PartySlot | null): number {
	const { other, sides } = countryParties(country)

	const [start, end] = sides ?? []

	if (slot === null) return 2

	if (slot === start?.slot) return 0

	if (slot === end?.slot) return 3

	return sides === undefined && slot !== other.slot ? 0 : 1
}

/**
 * The two parties whose seats a screen shows as large counts: the two sides, or
 * the two parties with the most seats in a country with no sides.
 *
 * @param parties - The seats of each party, most seats first.
 */
export function headParties(
	country: string,
	parties: readonly PartySeats[],
): readonly [start: PartySeats | undefined, end: PartySeats | undefined] {
	const { sides } = countryParties(country)

	if (sides === undefined) return [parties[0], parties[1]]

	const [start, end] = sides

	return [
		parties.find((held) => held.slot === start.slot),
		parties.find((held) => held.slot === end.slot),
	]
}
