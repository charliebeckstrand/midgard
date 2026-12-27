import { describe, expect, it } from 'vitest'
import type { Place } from '../../types'
import { atlasRegions } from '../../utilities/places-atlas'
import { regionFrame } from '../../utilities/places-geography'
import { groupRecords } from '../../utilities/places-grouping'
import type { PlaceView } from '../../utilities/places-view'
import {
	UNITED_STATES,
	UNITED_STATES_VIEW,
	WORLD,
	buildRegions,
	drillInto,
	getCountry,
	getState,
	groupName,
	groupTrail,
	initialView,
	knownCountry,
	openingRegion,
	pickerRegions,
	regionsHolding,
	sharedView,
	stateLabel,
	viewAtlas,
	viewCrumbs,
	viewFor,
	viewFrame,
	viewKey,
	viewPlace,
	viewRegion,
	viewZoomMax,
} from '../../utilities/places-view'
import { place, placeAt } from '../fixtures'

const OREGON: PlaceView = { country: UNITED_STATES, state: 'Oregon' }

const FRANCE: PlaceView = { country: 'France', state: null }

describe('viewAtlas', () => {
	// The United States is the only country this app carries a second atlas for,
	// so it is the only one that draws regions of its own.
	it('draws states inside the United States and countries everywhere else', () => {
		expect(viewAtlas(WORLD)).toBe('countries')

		expect(viewAtlas(FRANCE)).toBe('countries')

		expect(viewAtlas(UNITED_STATES_VIEW)).toBe('states')

		expect(viewAtlas(OREGON)).toBe('states')
	})
})

describe('viewRegion', () => {
	it('answers with nothing for a whole atlas', () => {
		expect(viewRegion(WORLD)).toBeNull()

		expect(viewRegion(UNITED_STATES_VIEW)).toBeNull()
	})

	it('answers with the one region a view is cut to', () => {
		expect(viewRegion(FRANCE)).toBe('France')

		expect(viewRegion(OREGON)).toBe('Oregon')
	})
})

describe('viewZoomMax', () => {
	const zoomMax = (view: PlaceView) =>
		viewZoomMax(view, regionFrame(atlasRegions(viewAtlas(view)), viewRegion(view)))

	/** The ground that the deepest zoom shows, from the known reach of the region. */
	const ground = (view: PlaceView, km: number) => km / zoomMax(view)

	it('leaves the ground of a city to the view of its country', () => {
		expect(zoomMax(WORLD)).toBe(8)
	})

	// The reach of each region, east to west or north to south, from an almanac.
	it('stops each country and state at about the same ground, whatever the size of the region', () => {
		for (const [view, km] of [
			[UNITED_STATES_VIEW, 4_600],
			[OREGON, 640],
			[{ country: 'Portugal', state: null }, 560],
			[{ country: 'Chile', state: null }, 4_300],
		] as const) {
			expect(ground(view, km), JSON.stringify(view)).toBeGreaterThan(2)

			expect(ground(view, km), JSON.stringify(view)).toBeLessThan(3)
		}
	})

	// The box of Alaska wraps, with its west side east of its east side. Read as a
	// plain range, its width is negative and the height answers for it.
	it('measures a region across the antimeridian the short way round', () => {
		expect(zoomMax({ country: UNITED_STATES, state: 'Alaska' })).toBeGreaterThan(1_000)

		expect(zoomMax({ country: UNITED_STATES, state: 'Alaska' })).toBeLessThan(2_000)
	})
})

describe('viewFrame', () => {
	it('answers with nothing for the world', () => {
		expect(viewFrame(WORLD)).toBeNull()
	})

	// Inside the United States the frame draws every state and is cut to none of
	// them, so the region is `null` while the frame plainly names a country.
	it('names the United States, which is a frame and not a cut', () => {
		expect(viewRegion(UNITED_STATES_VIEW)).toBeNull()

		expect(viewFrame(UNITED_STATES_VIEW)).toBe(UNITED_STATES)
	})

	it('names the one region a drill cut to', () => {
		expect(viewFrame(FRANCE)).toBe('France')

		expect(viewFrame(OREGON)).toBe('Oregon')
	})
})

describe('viewPlace', () => {
	it('is nothing at the world', () => {
		expect(viewPlace(WORLD)).toBeNull()
	})

	it('names a country among the countries', () => {
		expect(viewPlace(FRANCE)).toEqual({ atlas: 'countries', region: 'France' })
	})

	// The reader stands in the country, although no region of its atlas is cut.
	it('names the United States among the countries, while its atlas draws states', () => {
		expect(viewAtlas(UNITED_STATES_VIEW)).toBe('states')

		expect(viewPlace(UNITED_STATES_VIEW)).toEqual({ atlas: 'countries', region: UNITED_STATES })
	})

	it('names a state among the states', () => {
		expect(viewPlace(OREGON)).toEqual({ atlas: 'states', region: 'Oregon' })
	})
})

describe('getState and getCountry', () => {
	const held = place('a', { state: 'Oregon', country: 'United States' })

	it('read the field each atlas falls back to', () => {
		expect(getState(held)).toBe('Oregon')

		expect(getCountry(held)).toBe('United States')
	})

	it('answer with nothing where the geocoder named neither', () => {
		expect(getState(place('b'))).toBeUndefined()

		expect(getCountry(place('b'))).toBeUndefined()
	})
})

describe('drillInto', () => {
	it('opens a country from the world', () => {
		expect(drillInto(WORLD, 'France')).toEqual(FRANCE)
	})

	// The crossing: picked on the world map the United States opens as a country,
	// and the atlas under it becomes the states.
	it('crosses into the states atlas at the United States', () => {
		const opened = drillInto(WORLD, UNITED_STATES)

		expect(opened).toEqual(UNITED_STATES_VIEW)

		expect(viewAtlas(opened)).toBe('states')
	})

	it('opens a state from inside the United States, keeping the country', () => {
		expect(drillInto(UNITED_STATES_VIEW, 'Oregon')).toEqual(OREGON)
	})

	it('opens Puerto Rico from the world as a state', () => {
		expect(drillInto(WORLD, 'Puerto Rico')).toEqual({
			country: UNITED_STATES,
			state: 'Puerto Rico',
		})
	})

	it('replaces the state a view already held', () => {
		expect(drillInto(OREGON, 'Nevada')).toEqual({ country: UNITED_STATES, state: 'Nevada' })
	})
})

describe('viewCrumbs', () => {
	it('names the world as the page itself', () => {
		expect(viewCrumbs(WORLD).map((crumb) => crumb.label)).toEqual(['Places'])
	})

	it('adds a step per level', () => {
		expect(viewCrumbs(FRANCE).map((crumb) => crumb.label)).toEqual(['Places', 'France'])

		expect(viewCrumbs(OREGON).map((crumb) => crumb.label)).toEqual([
			'Places',
			'United States',
			'Oregon',
		])
	})

	// Every crumb but the last is a way back, so each must carry the view it
	// returns to: the country crumb inside a state goes to that country whole.
	it('carries the view each step goes back to', () => {
		const crumbs = viewCrumbs(OREGON)

		expect(crumbs[0]?.view).toEqual(WORLD)

		expect(crumbs[1]?.view).toEqual(UNITED_STATES_VIEW)

		expect(crumbs[2]?.view).toEqual(OREGON)
	})
})

describe('buildRegions', () => {
	it('inverts a grouping to the region holding each place', () => {
		const grouped = new Map([
			['Oregon', [place('a')]],
			['Nevada', [place('b'), place('c')]],
		])

		expect([...buildRegions(grouped)]).toEqual([
			['a', 'Oregon'],
			['b', 'Nevada'],
			['c', 'Nevada'],
		])
	})

	it('answers with nothing for a grouping that placed nothing', () => {
		expect(buildRegions(new Map()).size).toBe(0)
	})
})

describe('stateLabel', () => {
	// The drawn geometry beats the name, which is the order the whole app trusts:
	// a 10m atlas that holds the point knows better than a geocoder that wrote
	// "OR", or wrote nothing at all.
	it('prefers the state the geometry settled', () => {
		const held = place('lighthouse', { state: 'OR' })

		expect(stateLabel(new Map([['lighthouse', ['Oregon']]]), held)).toBe('Oregon')
	})

	// What carries the column past the atlas's edge: the states are drawn for one
	// country, and outside it the geocoder's subdivision is the only answer there
	// is. Unchecked on purpose: it is a name to print, never a region to open.
	it('falls back to the name the geocoder gave', () => {
		expect(stateLabel(new Map(), place('louvre', { state: 'Ile-de-France' }))).toBe('Ile-de-France')
	})

	it('answers with the empty string where neither placed it', () => {
		expect(stateLabel(new Map(), place('marina'))).toBe('')
	})
})

describe('knownCountry', () => {
	// The world is drawn at 110m, where the outline generalizes away exactly the
	// places a travel log is full of. A place the finer atlas could put in a state
	// is in the United States, whatever the geocoder called its country.
	it('answers with the United States for a place the states atlas placed', () => {
		const coastal = place('lighthouse', { country: 'United States' })

		expect(knownCountry(new Map([['lighthouse', 'Oregon']]))(coastal)).toBe(UNITED_STATES)
	})

	// It declines rather than guessing, which is what sends the place on to the
	// geometry and then to its own country name.
	it('declines for a place the states atlas could not place', () => {
		expect(knownCountry(new Map())(place('louvre', { country: 'France' }))).toBeUndefined()
	})
})

describe('groupTrail', () => {
	const states = new Map([
		['a', ['Oregon']],
		['b', ['Oregon']],
		['c', ['Nevada']],
		['both', ['Oregon', 'Nevada']],
		['abroad', ['Oregon']],
	])

	const points = new Map([
		['both', [{ region: 'Oregon' }, { region: 'Nevada' }]],
		['abroad', [{ region: undefined }, { region: 'Oregon' }]],
	])

	it('answers with nothing where no region holds the group', () => {
		expect(groupTrail(null, [place('a')], states, points)).toEqual([])
	})

	// The case this exists for: a summary dot on the world map that merged one
	// town's worth of places.
	it('adds the state where the whole group shares one', () => {
		expect(groupTrail(UNITED_STATES, [place('a'), place('b')], states, points)).toEqual([
			UNITED_STATES,
			'Oregon',
		])
	})

	// A step it cannot name is a step that would list the wrong places.
	it('stops at the drawn region where the group spans two states', () => {
		expect(groupTrail(UNITED_STATES, [place('a'), place('c')], states, points)).toEqual([
			UNITED_STATES,
		])
	})

	it('stops at the drawn region for a trip through two states', () => {
		expect(groupTrail(UNITED_STATES, [{ id: 'both' }], states, points)).toEqual([UNITED_STATES])
	})

	it('stops at the drawn region for a trip that is also outside the states', () => {
		expect(groupTrail('France', [{ id: 'abroad' }], states, points)).toEqual(['France'])
	})

	it('stops at a country this app draws no states for', () => {
		expect(groupTrail('France', [place('louvre')], states, points)).toEqual(['France'])
	})

	// Inside the United States the drawn region already is the state, so repeating
	// it would say the same thing twice.
	it('does not repeat the drawn region', () => {
		expect(groupTrail('Oregon', [place('a'), place('b')], states, points)).toEqual(['Oregon'])
	})
})

describe('sharedView', () => {
	const NEVADA: PlaceView = { country: UNITED_STATES, state: 'Nevada' }

	it('gives the smallest view that shows each view', () => {
		expect(sharedView([OREGON, OREGON])).toEqual(OREGON)

		expect(sharedView([OREGON, NEVADA])).toEqual({ country: UNITED_STATES, state: null })

		expect(sharedView([OREGON, FRANCE])).toEqual(WORLD)

		expect(sharedView([])).toBeNull()
	})
})

describe('viewFor', () => {
	it.each<[string, Place, PlaceView]>([
		['its state', placeAt('bend', [-121.31, 44.06]), OREGON],
		['its country abroad', placeAt('louvre', [2.34, 48.86]), FRANCE],
		[
			'the world where the map of its country does not show its island',
			placeAt('funchal', [-16.91, 32.65], { country: 'Portugal' }),
			WORLD,
		],
		[
			'the world in the United States with no state',
			placeAt('pier', [-124.6, 42.84], { country: 'United States' }),
			WORLD,
		],
		['the world with no country', placeAt('buoy', [-40, 30]), WORLD],
	])('opens a record in %s', (_, record, view) => {
		expect(viewFor(groupRecords([record]), record)).toEqual(view)
	})
})

describe('initialView', () => {
	// The question is asked of the geometry and never of a country name: a place
	// the states atlas can place is a place in the United States, whatever the
	// geocoder called its country.
	it('opens on the United States where the states atlas holds every place', () => {
		const places = [place('a'), place('b')]

		const states = new Map([
			['a', 'Oregon'],
			['b', 'Oregon'],
		])

		expect(initialView(states, places)).toEqual(UNITED_STATES_VIEW)
	})

	it('opens on the world where one place falls outside the states', () => {
		const places = [place('a'), place('paris')]

		expect(initialView(new Map([['a', 'Oregon']]), places)).toEqual(WORLD)
	})

	// Nothing to place is nothing to widen the frame for.
	it('opens on the United States for an empty collection', () => {
		expect(initialView(new Map(), [])).toEqual(UNITED_STATES_VIEW)
	})
})

describe('regionsHolding', () => {
	const rows = [place('a'), place('b'), place('c')]

	it('names each region once, sorted', () => {
		const held = new Map([
			['a', ['Texas']],
			['b', ['Idaho', 'Texas']],
			['c', ['Texas']],
		])

		// A filter built from this offers Idaho and Texas: not Texas twice, and not
		// the fifty-odd the atlas draws.
		expect(regionsHolding(rows, held)).toEqual(['Idaho', 'Texas'])
	})

	it('passes over a place no region holds', () => {
		// An unplaced place is not a region, so it contributes no option. The
		// filter would otherwise carry a blank one that narrowed to nothing.
		expect(regionsHolding(rows, new Map([['a', ['Idaho']]]))).toEqual(['Idaho'])
	})

	it('offers nothing for no places', () => {
		expect(regionsHolding([], new Map([['a', ['Idaho']]]))).toEqual([])
	})

	it('sorts by the full name of a country', () => {
		const held = new Map([
			['a', ['Spain']],
			['b', ['S. Sudan']],
			['c', ['Slovenia']],
		])

		expect(regionsHolding(rows, held)).toEqual(['Slovenia', 'S. Sudan', 'Spain'])
	})
})

describe('pickerRegions', () => {
	it('offers the regions that hold a place', () => {
		expect(pickerRegions(['France', 'Japan'], null)).toEqual(['France', 'Japan'])
	})

	it('does not name the cut twice', () => {
		expect(pickerRegions(['France', 'Japan'], 'Japan')).toEqual(['France', 'Japan'])
	})

	it('keeps an empty cut on the list, in order', () => {
		// The reader stands in Chile with no place there, so the picker names it.
		expect(pickerRegions(['France', 'Japan'], 'Chile')).toEqual(['Chile', 'France', 'Japan'])

		expect(pickerRegions(['Slovenia', 'Spain'], 'S. Sudan')).toEqual([
			'Slovenia',
			'S. Sudan',
			'Spain',
		])
	})
})

describe('openingRegion', () => {
	it('opens on the region the view is cut to', () => {
		// The reader came from that projection, so it is a narrowing they made.
		expect(openingRegion('Idaho', ['Idaho', 'Texas'])).toBe('Idaho')
	})

	it('declines a region holding none of these places', () => {
		// Opening on it would stand the reader in front of an empty table.
		expect(openingRegion('Idaho', ['Texas'])).toBeNull()
	})

	it('declines the whole atlas, which is not a region', () => {
		expect(openingRegion(null, ['Idaho'])).toBeNull()

		expect(openingRegion(undefined, ['Idaho'])).toBeNull()
	})
})

describe('viewKey', () => {
	it('gives two views with the same fields the same key', () => {
		expect(viewKey({ country: 'France', state: null })).toBe(viewKey(FRANCE))
	})

	it('gives each level of a trail its own key', () => {
		const keys = [WORLD, UNITED_STATES_VIEW, OREGON, FRANCE].map(viewKey)

		expect(new Set(keys).size).toBe(keys.length)
	})
})

describe('groupName', () => {
	const english = new Intl.NumberFormat('en-US').format

	it('names the group by the city that every place shares', () => {
		const portland = { city: 'Portland' }

		expect(groupName([place('a', portland), place('b', portland)], 2, english)).toBe('Portland')
	})

	it('counts the group where the places span cities', () => {
		expect(
			groupName([place('a', { city: 'Portland' }), place('b', { city: 'Beaverton' })], 2, english),
		).toBe('2 nearby')
	})

	// A place with no city is not proof that the group shares one.
	it('counts the group where a place has no city', () => {
		expect(groupName([place('a', { city: 'Portland' }), place('b')], 2, english)).toBe('2 nearby')
	})

	it('formats the count in the locale', () => {
		const group = Array.from({ length: 1200 }, (_, index) => place(`p${index}`))

		expect(groupName(group, group.length, english)).toBe('1,200 nearby')

		expect(groupName(group, group.length, new Intl.NumberFormat('de-DE').format)).toBe(
			'1.200 nearby',
		)
	})
})
