import type { MapCategory } from 'ui/modules/map'
import { COUNTRIES } from '../countries'
import type { CountryCode, Party } from '../countries/types'
import type { PartySeats, PartySlot } from '../types'

/**
 * The rules of the parties: the color of each, its place on the map legend and
 * the seat chart, and its code in a margin. The parties are in the folder of
 * their country. A screen reads a party from here, never by its name.
 */

/** The color of a party in a country: its own, zinc for no party, or the color of the other parties. */
export function partySlot(country: CountryCode, party: string): PartySlot {
	const { parties, other, none } = COUNTRIES[country].parties

	if (none.has(party)) return 'zinc'

	return parties.find((held) => held.party === party)?.slot ?? other.slot
}

/** The code of a party in a margin, such as `D` or `PL`. */
export function partyCode(country: CountryCode, party: string): string {
	return COUNTRIES[country].parties.code(party)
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
export function winnerCategory(country: CountryCode, slot: PartySlot, won: boolean): string | null {
	const { parties, other } = COUNTRIES[country].parties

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
export function winnerCategories(country: CountryCode): MapCategory[] {
	const { parties, other, sides } = COUNTRIES[country].parties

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
export function seatOrder(country: CountryCode, slot: PartySlot | null): number {
	const { other, sides } = COUNTRIES[country].parties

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
	country: CountryCode,
	parties: readonly PartySeats[],
): readonly [start: PartySeats | undefined, end: PartySeats | undefined] {
	const { sides } = COUNTRIES[country].parties

	if (sides === undefined) return [parties[0], parties[1]]

	const [start, end] = sides

	return [
		parties.find((held) => held.slot === start.slot),
		parties.find((held) => held.slot === end.slot),
	]
}
