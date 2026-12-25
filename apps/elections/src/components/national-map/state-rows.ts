import type { MapRegionDetail } from 'ui/modules/map'
import { stateOfKey } from '../../elections/us-states'
import type { Delegation } from '../../utilities/race-math'
import type { RaceEntry } from '../../utilities/results'
import { delegationWinner, raceDetail, raceWinner } from '../../utilities/results'

/** One state of the national map. */
export type StateRow = {
	fips: string
	/** The Winner category, or `null` for a state with a race and no category yet. */
	winner: string | null
	/** What the tooltip says after the winner: the leaders of the race, or the seats of each party. */
	detail: MapRegionDetail[]
}

/**
 * The rows of the national map: the Winner category of each state that has a
 * race of the office. The page computes them on the server, so it sends one
 * row for each state and not each race of the office. A state whose race has
 * no category yet, such as a race with no votes, keeps its row, so the map
 * still opens it.
 *
 * @param entries - The races of the office: one per state, or one per district for the House.
 * @param byState - The delegation of each state for an office by district, or `null`.
 */
export function stateRows(
	entries: readonly RaceEntry[],
	byState: ReadonlyMap<string, Delegation> | null,
): StateRow[] {
	const rows =
		byState === null
			? entries.map((entry) => ({
					fips: entry.state.fips,
					winner: raceWinner(entry),
					detail: raceDetail(entry),
				}))
			: [...byState].map(([key, delegation]) => ({
					fips: stateOfKey(key)?.fips,
					winner: delegationWinner(delegation),
					detail: delegation.parties.map((party) => ({
						value: String(party.seats),
						label: party.party,
						color: party.slot,
					})),
				}))

	return rows.flatMap(({ fips, ...row }) => (fips === undefined ? [] : [{ fips, ...row }]))
}
