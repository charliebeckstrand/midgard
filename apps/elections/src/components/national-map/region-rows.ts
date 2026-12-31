import type { MapRegionDetail } from 'ui/modules/map'
import type { Delegation } from '../../utilities/race-math'
import type { RaceEntry } from '../../utilities/results'
import { delegationWinner, raceDetail, raceKind, raceWinner } from '../../utilities/results'

/** One region of the national map. */
export type RegionRow = {
	id: string
	/** The Winner category, or `null` for a region with a race and no category yet. */
	winner: string | null
	/** What the tooltip says after the winner: the leaders of the race, or the seats of each party. */
	detail: MapRegionDetail[]
}

/** A mixed map identifies the election in the detail of its region. */
function mapDetail(entry: RaceEntry): MapRegionDetail[] {
	const kind = raceKind(entry)
	const detail = raceDetail(entry)

	return kind === null ? detail : [{ value: kind }, ...detail]
}

/**
 * The rows of the national map: the Winner category of each region that has a
 * race of the office. The page computes them on the server, so it sends one
 * row for each region and not each race of the office. A region whose race has
 * no category yet, such as a race with no votes, keeps its row, so the map
 * still opens it.
 *
 * @param entries - The races of the office: one per region, or one per district
 * for the House.
 * @param byRegion - The delegation of each region for an office by district, or
 * `null`.
 */
export function regionRows(
	entries: readonly RaceEntry[],
	byRegion: ReadonlyMap<string, Delegation> | null,
): RegionRow[] {
	const regions = new Map(entries.map(({ region }) => [region.key, region]))

	return byRegion === null
		? entries.map((entry) => ({
				id: entry.region.id,
				winner: raceWinner(entry),
				detail: mapDetail(entry),
			}))
		: [...byRegion].flatMap(([key, delegation]) => {
				const region = regions.get(key)

				return region === undefined
					? []
					: [
							{
								id: region.id,
								winner: delegationWinner(region.country, delegation),
								detail: delegation.parties.map((party) => ({
									value: String(party.seats),
									label: party.party,
									color: party.slot,
								})),
							},
						]
			})
}
