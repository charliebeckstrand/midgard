import type { FormatNumber, MapRecord } from '../types'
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

/** The regions of one grouping that hold a place. */
function holdingPlace(byRegion: ReadonlyMap<string, readonly MapRecord[]>): Set<string> {
	const names = new Set<string>()

	for (const [name, records] of byRegion) {
		if (records.some((record) => !isTrip(record))) names.add(name)
	}

	return names
}

/**
 * The regions that hold a visit, in both atlases. Each place has a visit, so
 * they are the regions that hold a place. A trip alone does not count: its
 * location is where it goes, and not a visit.
 */
export function visitedRegions({
	byState,
	byCountry,
}: Pick<Groupings<MapRecord>, 'byState' | 'byCountry'>): VisitedRegions {
	return { states: holdingPlace(byState), countries: holdingPlace(byCountry) }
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
