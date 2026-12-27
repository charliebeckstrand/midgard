import type { FormatNumber, MapRecord, Place } from '../types'
import { toDay } from './places-filter'
import type { Groupings } from './places-grouping'
import { isTrip } from './places-trips'
import type { PlaceAtlas, PlaceView } from './places-view'
import { PUERTO_RICO, viewAtlas, viewRegion } from './places-view'

/** The regions that hold a visit, per atlas, by the name that the atlas gives them. */
export type VisitedRegions = Readonly<Record<PlaceAtlas, ReadonlySet<string>>>

/** The regions of the states atlas that are not states. */
const NOT_STATES = new Set([
	'American Samoa',
	'Commonwealth of the Northern Mariana Islands',
	'District of Columbia',
	'Guam',
	PUERTO_RICO,
	'United States Virgin Islands',
])

/** The regions of one grouping that hold a visit. */
function holdingVisit(
	byRegion: ReadonlyMap<string, readonly MapRecord[]>,
	today: string | null,
): Set<string> {
	const names = new Set<string>()

	for (const [name, records] of byRegion) {
		if (records.some((record) => !isTrip(record) && wasVisited(record, today))) names.add(name)
	}

	return names
}

/** Whether a visit to a place is on `today` or before it. */
function wasVisited(place: Place, today: string | null): boolean {
	return today === null || place.visits.some((visit) => visit.visitedAt <= today)
}

/**
 * The regions that hold a visit, in both atlases. A visit after `today` is a
 * plan, such as one on a trip that has not started, and does not count. A trip
 * alone does not count either: it can be a plan, and not a visit.
 *
 * @param today - The day of the reader, or `null` while it is not known
 * (`useToday`). Each visit then counts, so the first paint has the tint of
 * each visit that the reader made.
 */
export function visitedRegions(
	{ states, countries }: Pick<Groupings, PlaceAtlas>,
	today: Date | null,
): VisitedRegions {
	const day = today === null ? null : toDay(today)

	const visited = {
		states: holdingVisit(states.byRegion, day),
		countries: holdingVisit(countries.byRegion, day),
	}

	// The world map draws Puerto Rico apart from the United States, which holds its
	// places, so the outline takes its tint from the state.
	if (visited.states.has(PUERTO_RICO)) visited.countries.add(PUERTO_RICO)

	return visited
}

/** A count and its noun, or `null` for a count of 0. */
function counted(count: number, one: string, many: string, format: FormatNumber): string | null {
	return count === 0 ? null : `${format(count)} ${count === 1 ? one : many}`
}

/**
 * How many regions the reader visited, as the map of `view` says it: countries
 * and states over the world, such as `4 countries, 7 states`, and states over
 * the United States. A kind with none is left out. `null` where there is
 * nothing to say, which is also the case in a view cut to one region.
 *
 * The count of the states leaves out the regions of the atlas that are not
 * states, and the count of the countries leaves out Puerto Rico, which is in the
 * United States. Each count is in the locale of `format`.
 */
export function visitedCount(
	view: PlaceView,
	{ countries, states }: VisitedRegions,
	format: FormatNumber,
): string | null {
	if (viewRegion(view) !== null) return null

	const countryCount = [...countries].filter((name) => name !== PUERTO_RICO).length

	const stateCount = [...states].filter((name) => !NOT_STATES.has(name)).length

	const parts = [
		viewAtlas(view) === 'countries' ? counted(countryCount, 'country', 'countries', format) : null,
		counted(stateCount, 'state', 'states', format),
	].filter((part) => part !== null)

	return parts.length === 0 ? null : parts.join(', ')
}
