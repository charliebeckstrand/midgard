import { describe, expect, it } from 'vitest'
import { COUNTRIES } from '../countries'
import { findRegion, findRegionBySlug, regionSlug } from '../elections/regions'
import { ELECTIONS, findContest, findElection } from '../elections/registry'
import {
	districtName,
	districtOfKey,
	drawerHref,
	officePath,
	readDrawerStep,
	regionPath,
} from '../utilities/elections-url'

const found = findElection('2026', 'us', 'midterms')

if (found === undefined) throw new Error('The registry has no 2026 midterms.')

const midterms = found

const senate = findContest(midterms, 'senate')

const georgia = findRegion('us', 'ga')

if (georgia === undefined) throw new Error('The states have no Georgia.')

/** The step of the Drawer of a query string. */
function read(query: string) {
	return readDrawerStep(midterms, new URLSearchParams(query))
}

describe('the registry', () => {
	it('gives no office a slug that is also the key of a region', () => {
		for (const election of ELECTIONS) {
			for (const contest of election.contests) {
				expect(
					COUNTRIES[election.country].regions.some((region) => region.key === contest.slug),
				).toBe(false)
			}
		}
	})

	it('finds an election by its year, country, and slug', () => {
		expect(findElection('2026', 'us', 'primaries')).toBeUndefined()
	})
})

describe('the step of the Drawer', () => {
	it('reads each step from the address', () => {
		expect(read('')).toBeNull()

		expect(read('region=ga')).toEqual({
			region: georgia,
			office: null,
			district: null,
			view: 'overview',
			subregion: null,
		})

		expect(read('region=ga&office=senate&county=13121')).toEqual({
			region: georgia,
			office: 'senate',
			district: null,
			view: 'overview',
			subregion: '13121',
		})

		expect(read('region=ga&office=house&district=06&county=13121')).toEqual({
			region: georgia,
			office: 'house',
			district: '06',
			view: 'overview',
			subregion: '13121',
		})

		expect(read('region=ak&office=house&district=al')?.district).toBe('al')
	})

	it('reads the overview of a county, and writes the same address', () => {
		const step = read('region=ga&county=13121')

		expect(step).toEqual({
			region: georgia,
			office: null,
			district: null,
			view: 'overview',
			subregion: '13121',
		})

		expect(drawerHref('/2026/us/midterms', step)).toBe('/2026/us/midterms?region=ga&county=13121')
	})

	it('reads the view of a race, and keeps it on a county of the race', () => {
		expect(read('region=ak&office=governor&view=counties')?.view).toBe('map')

		expect(read('region=ga&office=house&district=06&view=counties&county=13121')).toEqual({
			region: georgia,
			office: 'house',
			district: '06',
			view: 'map',
			subregion: '13121',
		})

		expect(read('region=ga&office=senate&view=map')?.view).toBe('overview')
	})

	it('gives the overview of a state no view of a race', () => {
		expect(read('region=ga&view=counties')?.view).toBe('overview')
	})

	it('drops a param that names nothing, with each param under it', () => {
		expect(read('region=xx&office=senate')).toBeNull()

		expect(read('region=ga&office=mayor&county=13121')?.office).toBeNull()

		expect(read('region=ga&office=senate&district=06')?.district).toBeNull()

		expect(read('region=ga&office=house&district=6')?.district).toBeNull()

		expect(read('region=ga&office=house&district=6&county=13121')?.subregion).toBeNull()

		expect(read('region=ga&office=senate&county=131')?.subregion).toBeNull()
	})

	it('writes the address of a step, and the reverse of readDrawerStep', () => {
		const path = officePath(midterms, senate ?? null)

		expect(officePath(midterms, null)).toBe('/2026/us/midterms')

		expect(path).toBe('/2026/us/midterms/senate')

		expect(drawerHref(path, null)).toBe(path)

		// The overview of a state is the state alone.
		expect(
			drawerHref(path, {
				region: georgia,
				office: null,
				district: null,
				view: 'overview',
				subregion: null,
			}),
		).toBe(`${path}?region=ga`)

		const href = drawerHref(path, {
			region: georgia,
			office: 'house',
			district: '06',
			view: 'overview',
			subregion: null,
		})

		expect(href).toBe('/2026/us/midterms/senate?region=ga&office=house&district=06')

		// The overview of a race is the default, so the address leaves it out.
		expect(
			drawerHref(path, {
				region: georgia,
				office: 'senate',
				district: null,
				view: 'map',
				subregion: '13121',
			}),
		).toBe('/2026/us/midterms/senate?region=ga&office=senate&view=counties&county=13121')

		expect(read(href.split('?')[1] ?? '')).toEqual({
			region: georgia,
			office: 'house',
			district: '06',
			view: 'overview',
			subregion: null,
		})
	})
})

describe('the House of a state with no district', () => {
	it('keeps the view and the county, for a switch to a region-wide office', () => {
		expect(read('region=ga&office=house&view=counties&county=13121')).toEqual({
			region: georgia,
			office: 'house',
			district: null,
			view: 'map',
			subregion: '13121',
		})
	})
})

describe('districts', () => {
	it('reads the district of a civicAPI key', () => {
		expect(districtOfKey('ga-06')).toBe('06')

		expect(districtOfKey('ak-al')).toBe('al')

		expect(districtOfKey('ga')).toBeNull()
	})

	it.each(['ga-06-extra', 'ga-06-', 'ak-al-extra', '-06', 'ga-', 'ga-6', 'ga--06'])(
		'rejects the malformed district key %s',
		(key) => {
			expect(districtOfKey(key)).toBeNull()
		},
	)

	it('names a district with its ordinal', () => {
		expect(districtName('01')).toBe('1st District')

		expect(districtName('02')).toBe('2nd District')

		expect(districtName('03')).toBe('3rd District')

		expect(districtName('11')).toBe('11th District')

		expect(districtName('22')).toBe('22nd District')

		expect(districtName('al')).toBe('At-large District')
	})
})

describe('the path of a state', () => {
	it('names a state by its name in lower case, with a hyphen for each space', () => {
		const newYork = findRegion('us', 'ny')

		if (newYork === undefined) throw new Error('The states have no New York.')

		expect(regionSlug(newYork)).toBe('new-york')

		expect(findRegionBySlug('us', 'new-york')).toBe(newYork)

		expect(findRegionBySlug('us', 'ny')).toBeUndefined()
	})

	it('gives each state a slug that is not the slug of an office', () => {
		const offices = new Set(ELECTIONS.flatMap((election) => election.contests.map((c) => c.slug)))

		expect(COUNTRIES.us.regions.filter((region) => offices.has(regionSlug(region)))).toEqual([])
	})

	it('writes the path of a state and of an office in the state', () => {
		expect(regionPath(midterms, georgia, null)).toBe('/2026/us/midterms/georgia')

		expect(senate && regionPath(midterms, georgia, senate)).toBe('/2026/us/midterms/georgia/senate')
	})
})
