import type { FormatNumber, MapRecord, Place } from '../types'
import { toDay } from './places-filter'
import type { Groupings } from './places-grouping'
import { isTrip } from './places-trips'
import type { PlaceAtlas, PlaceView } from './places-view'
import { viewAtlas, viewRegion } from './places-view'

/** The regions that hold a visit, per atlas, by the name that the atlas gives them. */
export type VisitedRegions = Readonly<Record<PlaceAtlas, ReadonlySet<string>>>

/** The regions of the states atlas that are not states. */
const NOT_STATES = new Set([
	'American Samoa',
	'Commonwealth of the Northern Mariana Islands',
	'District of Columbia',
	'Guam',
	'Puerto Rico',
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
 * alone does not count either: its location is where it goes, and not a visit.
 *
 * @param today - The day of the reader, or `null` while it is not known
 * (`useToday`). Each visit then counts, so the first paint has the tint of
 * each visit that the reader made.
 */
export function visitedRegions(
	{ byState, byCountry }: Pick<Groupings<MapRecord>, 'byState' | 'byCountry'>,
	today: Date | null,
): VisitedRegions {
	const day = today === null ? null : toDay(today)

	return { states: holdingVisit(byState, day), countries: holdingVisit(byCountry, day) }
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
 * states. Each count is in the locale of `format`.
 */
export function visitedCount(
	view: PlaceView,
	{ countries, states }: VisitedRegions,
	format: FormatNumber,
): string | null {
	if (viewRegion(view) !== null) return null

	const stateCount = [...states].filter((name) => !NOT_STATES.has(name)).length

	const parts = [
		viewAtlas(view) === 'countries'
			? counted(countries.size, 'country', 'countries', format)
			: null,
		counted(stateCount, 'state', 'states', format),
	].filter((part) => part !== null)

	return parts.length === 0 ? null : parts.join(', ')
}
