import type { ContextMenuItem } from 'ui/context-menu'
import { describe, expect, it, vi } from 'vitest'
import {
	actionSource,
	placeSource,
	regionSource,
	tripSource,
} from '../../components/place-palette/place-palette-sources'
import type { Trip } from '../../types'
import { atlasNames } from '../../utilities/places-atlas'
import { matchCommands } from '../../utilities/places-palette'
import { UNITED_STATES } from '../../utilities/places-view'
import { place, trip } from '../fixtures'

/** Menu actions that do nothing, for the cases that are not about the menu. */
const NO_ACTIONS = {
	onAddVisit: () => {},
	onEditVisit: () => {},
	onEdit: () => {},
	onDelete: () => {},
}

describe('placeSource', () => {
	const places = [
		place('old', {
			name: 'Multnomah Falls',
			category: 'nature',
			city: 'Bridal Veil',
			state: 'Oregon',
			createdAt: '2026-01-01T00:00:00.000Z',
		}),
		place('new', {
			name: 'Ichiran Shibuya',
			city: 'Tokyo',
			country: 'Japan',
			createdAt: '2026-09-01T00:00:00.000Z',
		}),
	]

	it('holds the places newest first, and shows them for an empty query', () => {
		const source = placeSource(places, () => {}, NO_ACTIONS)

		expect(matchCommands(source, '').map((command) => command.id)).toEqual(['new', 'old'])
	})

	it('describes a place by its city and its state or country', () => {
		const [tokyo, falls] = placeSource(places, () => {}, NO_ACTIONS).commands

		expect(tokyo?.description).toBe('Tokyo, Japan')

		expect(falls?.description).toBe('Bridal Veil, Oregon')
	})

	it('matches the place and category text, and opens the place on a pick', () => {
		const openPlace = vi.fn()

		const source = placeSource(places, openPlace, NO_ACTIONS)

		expect(matchCommands(source, 'nature').map((command) => command.id)).toEqual(['old'])

		expect(matchCommands(source, 'japan').map((command) => command.id)).toEqual(['new'])

		matchCommands(source, 'ichiran')[0]?.run()

		expect(openPlace).toHaveBeenCalledWith(places[1])
	})

	it('matches the review of each visit, after the places that match by name', () => {
		const visit = { visitedAt: '2026-08-15', rating: 4, photos: [] }

		const deli = place('deli', {
			name: 'Katz’s Delicatessen',
			visits: [
				{ ...visit, id: 'v2', review: 'Long line.' },
				{ ...visit, id: 'v1' },
				{ ...visit, id: 'v0', review: 'Get the **pastrami**.' },
			],
			createdAt: '2026-10-01T00:00:00.000Z',
		})

		const named = place('named', { name: 'Pastrami House' })

		const source = placeSource([deli, named], () => {}, NO_ACTIONS)

		expect(matchCommands(source, 'pastrami').map((command) => command.id)).toEqual([
			'named',
			'deli',
		])
	})

	it('gives each place the rows of the place menu', () => {
		const actions = {
			onAddVisit: vi.fn(),
			onEditVisit: vi.fn(),
			onEdit: vi.fn(),
			onDelete: vi.fn(),
		}

		const [tokyo] = placeSource(places, () => {}, actions).commands

		const items = (tokyo?.menu ?? []).filter(
			(entry): entry is ContextMenuItem => 'onAction' in entry,
		)

		expect(items.map((item) => item.label)).toEqual([
			'Add visit',
			'Edit visit',
			'Edit place',
			'Delete place',
		])

		for (const item of items) item.onAction?.()

		expect(actions.onAddVisit).toHaveBeenCalledWith(places[1])

		expect(actions.onEditVisit).toHaveBeenCalledWith(places[1], places[1]?.visits[0])

		expect(actions.onEdit).toHaveBeenCalledWith(places[1])

		expect(actions.onDelete).toHaveBeenCalledWith(places[1])
	})
})

describe('tripSource', () => {
	const trips = [
		trip('spring', { name: 'Lisbon', startsOn: '2026-04-01' }),
		trip('fall', { name: 'Temples', startsOn: '2026-10-01' }),
	]

	const formatWhere = (held: Trip) => (held.id === 'fall' ? 'Japan, Korea' : 'Portugal')

	const actions = { onAddPlace: vi.fn(), onEditTrip: vi.fn(), onDeleteTrip: vi.fn() }

	it('holds the trips newest first, and opens a trip on a pick', () => {
		const openTrip = vi.fn()

		const source = tripSource(trips, formatWhere, openTrip, actions)

		expect(matchCommands(source, '').map((command) => command.id)).toEqual(['fall', 'spring'])

		expect(matchCommands(source, 'korea')[0]?.description).toBe('Japan, Korea')

		matchCommands(source, 'lisbon')[0]?.run()

		expect(openTrip).toHaveBeenCalledWith(trips[0])
	})

	it('gives each trip the rows of the trip menu', () => {
		const [kyoto] = tripSource(trips, formatWhere, () => {}, actions).commands

		const items = (kyoto?.menu ?? []).filter(
			(entry): entry is ContextMenuItem => 'onAction' in entry,
		)

		expect(items.map((item) => item.label)).toEqual(['Add place', 'Edit trip', 'Delete trip'])
	})
})

describe('regionSource', () => {
	const goTo = vi.fn()

	const preload = vi.fn()

	const source = regionSource({
		countries: ['Georgia', 'Japan'],
		states: ['Georgia', 'Oregon'],
		countryRecords: new Map([['Japan', [place('a'), place('b'), trip('t')]]]),
		stateRecords: new Map([['Georgia', [place('c')]]]),
		goTo,
		preload,
		formatNumber: String,
	})

	it('lists a country and a state of the same name apart, with their counts of places', () => {
		const georgias = matchCommands(source, 'georgia').map((command) => command.description)

		expect(georgias).toEqual(['Country', 'US state · 1 place'])

		expect(matchCommands(source, 'japan')[0]?.description).toBe('Country · 2 places')
	})

	it('goes to and preloads the view of the region', () => {
		const [country, state] = matchCommands(source, 'georgia')

		country?.run()

		state?.preload?.()

		expect(goTo).toHaveBeenCalledWith({ country: 'Georgia', state: null })

		expect(preload).toHaveBeenCalledWith({ country: UNITED_STATES, state: 'Georgia' })
	})
})

describe('regionSource names', () => {
	const goTo = vi.fn()

	const source = regionSource({
		countries: atlasNames('countries'),
		states: [],
		countryRecords: new Map(),
		stateRecords: new Map(),
		goTo,
		preload: () => {},
		formatNumber: String,
	})

	const labels = (query: string) => matchCommands(source, query).map((command) => command.label)

	it.each(['Dominican Republic', 'South Sudan', 'Bosnia and Herzegovina'])(
		'finds %s by its full name',
		(name) => {
			expect(labels(name)).toEqual([name])
		},
	)

	it('finds a country by its atlas name too', () => {
		expect(labels('st. kitts')).toEqual(['Saint Kitts and Nevis'])

		expect(labels('united states of america')).toEqual(['United States'])
	})

	it('opens the view of the atlas name', () => {
		matchCommands(source, 'south sudan')[0]?.run()

		expect(goTo).toHaveBeenCalledWith({ country: 'S. Sudan', state: null })
	})
})

describe('actionSource', () => {
	const base = {
		onAdd: () => {},
		onAddTrip: () => {},
	}

	it('shows every action for an empty query', () => {
		const source = actionSource({
			...base,
			onList: () => {},
			onListTrips: () => {},
		})

		expect(matchCommands(source, '').map((command) => command.label)).toEqual([
			'Add place',
			'My places',
			'Add trip',
			'My trips',
		])
	})

	it('leaves out each list without its records', () => {
		expect(actionSource(base).commands.map((command) => command.id)).toEqual(['add', 'add-trip'])
	})
})
