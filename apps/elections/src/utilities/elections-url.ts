import { COUNTRIES } from '../countries'
import type { CountryCode } from '../countries/types'
import type { Region, RegionLevel } from '../elections/regions'
import { findRegion, regionSlug } from '../elections/regions'
import type { Contest, Election } from '../elections/registry'
import { electionPath, findContest, soleContest } from '../elections/registry'

/** The view of a race: its overview, or its subregions on a map. */
export type RaceView = 'overview' | 'map'

/**
 * The step of the Drawer of an election, which the address holds, such as
 * `?region=ga&office=house&district=06&view=counties&county=13121`. The param of a
 * subregion and the value of the map view are the names of its level, such as
 * `county` and `counties`.
 *
 * - A region alone: the overview, with the race of each office in the region.
 * - A region and a subregion: the overview of the subregion, with each race on
 *   its ballots.
 * - A region and a region-wide office: the race in full, with its subregions.
 * - A region and the House: the delegation and its districts. The step keeps
 *   the view and the subregion, which show again on a switch to a region-wide
 *   office.
 * - A district too: the race of the district in full, with its subregions.
 * - A subregion too: the race in that subregion.
 */
export type DrawerStep = {
	region: Region
	/** The slug of an office, or `null` for the overview of the region or the subregion. */
	office: string | null
	/** The district of a district race: two digits such as `06`, or `al` for an at-large seat. */
	district: string | null
	/**
	 * The view of the race of the step. The address holds a param for the map and
	 * none for the overview, so a reload opens the same view. A subregion keeps
	 * the view of its race, so the crumb of the race leads back to that view.
	 */
	view: RaceView
	/** The id of a subregion, such as the FIPS code of a county. */
	subregion: string | null
}

/**
 * The step of a region, or of the office, the district, or the subregion in it that
 * `under` names. What `under` omits is `null`, and the view is the overview.
 */
export function drawerStep(
	region: Region,
	under: Partial<Omit<DrawerStep, 'region'>> = {},
): DrawerStep {
	return { region, office: null, district: null, view: 'overview', subregion: null, ...under }
}

/** A district segment: two digits, or `al` for the at-large seat of a region. */
const DISTRICT = /^(\d{2}|al)$/

/** The query string of an address, as the server and the browser both give it. */
type AddressParams = { get: (name: string) => string | null }

/** The id of a subregion in the address, or `null` for none or for an id that is not of the form of the level. */
function readSubregion(country: CountryCode, params: AddressParams): string | null {
	const { subregion: level } = COUNTRIES[country]

	if (level === null) return null

	const id = params.get(level.slug)

	return id !== null && level.id.test(id) ? id : null
}

/**
 * Reads the step of the Drawer from the search params, against the registry
 * entry. A param that names nothing of the election is dropped with each param
 * under it, so a bad address opens the Drawer on the nearest step that it does
 * name, or keeps it closed. The browser does not hold the subregions, so an id
 * of a subregion that the region does not have stays in the step, and the reads
 * of its results drop it.
 *
 * In an election with one race in each region (`soleContest`), a region opens
 * its race, with an office in the address or not.
 */
export function readDrawerStep(election: Election, params: AddressParams): DrawerStep | null {
	const region = findRegion(election.country, params.get('region') ?? '')

	if (region === undefined) return null

	const { subregion: level } = COUNTRIES[election.country]

	const subregion = readSubregion(election.country, params)

	const office = params.get('office')

	const contest = soleContest(election) ?? findContest(election, office ?? '')

	if (contest === undefined) return drawerStep(region, office === null ? { subregion } : {})

	const district = params.get('district')

	const step = drawerStep(region, { office: contest.slug })

	if (contest.depth === 'district' && district !== null) {
		if (!DISTRICT.test(district)) return step

		step.district = district
	}

	if (level !== null && params.get('view') === mapView(level)) step.view = 'map'

	step.subregion = subregion

	return step
}

/** The value of the view param for the map of a race: the subregions that it shows, such as `counties`. */
function mapView(level: RegionLevel): string {
	return level.plural.toLowerCase()
}

/**
 * The search params of a step of the Drawer, or none for a closed Drawer. The
 * literal sets the order of the params, so one step always gives one address.
 */
function drawerSearch(step: DrawerStep | null): URLSearchParams {
	const search = new URLSearchParams()

	if (step === null) return search

	const { subregion: level } = COUNTRIES[step.region.country]

	const values = {
		region: step.region.key,
		office: step.office,
		district: step.district,
		...(level === null
			? {}
			: {
					view: step.view === 'map' ? mapView(level) : null,
					[level.slug]: step.subregion,
				}),
	}

	for (const [name, value] of Object.entries(values)) {
		if (value !== null) search.set(name, value)
	}

	return search
}

/** The path of an office of an election, or of its overview, such as `/2026/us/midterms/senate`. */
export function officePath(election: Election, contest: Contest | null): string {
	const base = electionPath(election)

	return contest === null ? base : `${base}/${contest.slug}`
}

/**
 * The path of a state in an election, or of an office in the state, such as
 * `/2026/us/midterms/georgia` or `/2026/us/midterms/georgia/senate`.
 */
export function regionPath(election: Election, region: Region, contest: Contest | null): string {
	const base = `${electionPath(election)}/${regionSlug(region)}`

	return contest === null ? base : `${base}/${contest.slug}`
}

/** The address of a page with its Drawer open on a step, such as `/2026/us/midterms?region=ga&office=senate`. */
export function drawerHref(path: string, step: DrawerStep | null): string {
	const query = drawerSearch(step).toString()

	return query === '' ? path : `${path}?${query}`
}

/** The view of a level page: a list of its elections, or a calendar of their days. */
export type LevelViewKind = 'list' | 'calendar'

/**
 * Reads the view of a level page from the search params. The address holds a
 * param for the calendar and none for the list, so each other value gives the
 * list.
 */
export function readLevelView(params: { get: (name: string) => string | null }): LevelViewKind {
	return params.get('view') === 'calendar' ? 'calendar' : 'list'
}

/** The address of a level page on a view, such as `/2026?view=calendar`. */
export function levelHref(path: string, view: LevelViewKind): string {
	return view === 'calendar' ? `${path}?view=calendar` : path
}

/** The district of a civicAPI key such as `ga-06`, or `null` for a key with no district. */
export function districtOfKey(key: string): string | null {
	const [, district] = key.split('-')

	return district !== undefined && DISTRICT.test(district) ? district : null
}

/** The English ordinal suffix of a number: `st`, `nd`, `rd`, or `th`. */
function ordinal(value: number): string {
	const tens = value % 100

	if (tens >= 11 && tens <= 13) return 'th'

	return ['th', 'st', 'nd', 'rd'][value % 10] ?? 'th'
}

/** The name of a district, such as `6th District`, or `At-large District` for `al`. */
export function districtName(district: string): string {
	if (district === 'al') return 'At-large District'

	const value = Number(district)

	return `${value}${ordinal(value)} District`
}
