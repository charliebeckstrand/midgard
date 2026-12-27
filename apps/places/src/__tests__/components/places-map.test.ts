// @vitest-environment jsdom
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { createElement as h } from 'react'
import type { ChartPress } from 'ui/modules/chart'
import type { MapPlatProps, MapPointsProps } from 'ui/modules/map'
import { describe, expect, it, vi } from 'vitest'
import type { PlacesMapProps } from '../../components/places-map/places-map'
import { PlacesMap } from '../../components/places-map/places-map'
import { atlasRegions } from '../../utilities/places-atlas'
import { UNITED_STATES_VIEW, WORLD, viewZoomMax } from '../../utilities/places-view'
import { place, trip } from '../fixtures'

/** The handlers that the map gave to the two marks at the last render. */
const handlers: {
	region?: (region: string, index: number, press: ChartPress) => void
	point?: (id: string, index: number, merged: number[], press: ChartPress) => void
} = {}

/** The clustering that the map gave to its points at the last render. */
let cluster: MapPointsProps['cluster']

/** The rows of the tint that the map gave to its regions at the last render. */
let rows: readonly object[] = []

/** The legend groups that the map switched off at the last render. */
let hidden: MapPlatProps['hiddenItems']

/** The names that the map gave to its regions and to itself at the last render. */
let names: Pick<MapPlatProps, 'regionLabel' | 'aria-label'> = {}

/** The zoom that the map gave to the plat at the last render. */
let zoom: MapPlatProps['zoom']

// The marks keep the handlers that the map gives them and draw nothing. The
// engine sends each press to these handlers, and `ui` tests how it does that.
vi.mock('ui/modules/map', async (original) => ({
	...(await original<typeof import('ui/modules/map')>()),
	MapPlat: (props: {
		onRegionClick: typeof handlers.region
		data: readonly object[]
		hiddenItems: MapPlatProps['hiddenItems']
		zoom: MapPlatProps['zoom']
		regionLabel: MapPlatProps['regionLabel']
		'aria-label': string
		children: ReactNode
	}) => {
		handlers.region = props.onRegionClick

		rows = props.data

		hidden = props.hiddenItems

		zoom = props.zoom

		names = props

		return props.children
	},
	MapPoints: (props: { onClick: typeof handlers.point; cluster: typeof cluster }) => {
		handlers.point = props.onClick

		cluster = props.cluster

		return null
	},
}))

const TAP: ChartPress = { pointerType: 'touch', count: 1 }

const DOUBLE_TAP: ChartPress = { pointerType: 'touch', count: 2 }

const CLICK: ChartPress = { pointerType: 'mouse', count: 1 }

function renderMap(fields: Partial<PlacesMapProps> = {}) {
	const onDrill = vi.fn<PlacesMapProps['onDrill']>()

	const onSelect = vi.fn<PlacesMapProps['onSelect']>()

	const props: PlacesMapProps = {
		regions: { type: 'FeatureCollection', features: [] },
		places: [place('a')],
		trips: [],
		tripPoints: new Map(),
		view: WORLD,
		visited: new Set(),
		tinted: true,
		onDrill,
		selected: { places: [], trips: [] },
		onSelect,
		heldFocusRef: { current: null },
		...fields,
	}

	render(h(PlacesMap, props))

	// Without the handlers, a case that expects no call asserts nothing.
	expect(handlers.region).toBeTypeOf('function')

	expect(handlers.point).toBeTypeOf('function')

	return { onDrill, onSelect }
}

describe('PlacesMap names', () => {
	it('names a country in full, on the map and over it', () => {
		renderMap({ view: { country: 'S. Sudan', state: null } })

		const shape = atlasRegions('countries').features.find(
			(region) => region.properties?.name === 'S. Sudan',
		)

		expect(shape && names.regionLabel?.(shape)).toBe('South Sudan')

		expect(names['aria-label']).toBe('Places in South Sudan')
	})
})

// On a phone, one tap opens a point, and a region drills only on a double tap.
describe('PlacesMap presses', () => {
	it('opens a point on one tap', () => {
		const { onSelect } = renderMap()

		handlers.point?.('records', 0, [0], TAP)

		expect(onSelect).toHaveBeenCalledWith({ places: ['a'], trips: [] })
	})

	it('picks a trip one time where two of its points merge', () => {
		const { onSelect } = renderMap({
			trips: [trip('t1')],
			tripPoints: new Map([
				[
					't1',
					[
						{ region: 'Oregon', spots: [place('b')] },
						{ region: 'California', spots: [place('c')] },
					],
				],
			]),
		})

		handlers.point?.('records', 0, [0, 1, 2], TAP)

		expect(onSelect).toHaveBeenCalledWith({ places: ['a'], trips: ['t1'] })
	})

	it('does not drill into a region on one tap', () => {
		const { onDrill } = renderMap()

		handlers.region?.('Oregon', 0, TAP)

		expect(onDrill).not.toHaveBeenCalled()
	})

	it('drills into a region on a double tap and on a click', () => {
		const { onDrill } = renderMap()

		handlers.region?.('Oregon', 0, DOUBLE_TAP)

		handlers.region?.('Ohio', 1, CLICK)

		expect(onDrill.mock.calls).toEqual([['Oregon'], ['Ohio']])
	})
})

describe('PlacesMap summary', () => {
	/** What the map says of a point that merged the points with these names. */
	function summary(...labels: string[]) {
		return typeof cluster === 'object' ? cluster.detail?.(labels.length, 0, labels) : undefined
	}

	it('names a trip one time where two of its points merge', () => {
		renderMap({
			trips: [trip('t1', { name: 'Coast' })],
			tripPoints: new Map([
				[
					't1',
					[
						{ region: 'Oregon', spots: [place('b')] },
						{ region: 'California', spots: [place('c')] },
					],
				],
			]),
		})

		expect(summary('Coast', 'Coast', 'Pier')).toBe('Coast, Pier')
	})

	it('counts each of the records that share a name', () => {
		renderMap({
			trips: ['t1', 't2'].map((id) => trip(id, { name: 'Ski' })),
			tripPoints: new Map(
				['t1', 't2'].map((id) => [id, [{ region: 'Oregon', spots: [place(`${id}-stop`)] }]]),
			),
		})

		expect(summary('Ski', 'Ski')).toBe('Ski, Ski')

		expect(summary('Cafe', 'Cafe', 'Cafe', 'Cafe', 'Pier')).toBe('Cafe, Cafe, Cafe and 2 more')
	})
})

describe('PlacesMap tint', () => {
	const visited = new Set(['France', 'Japan'])

	it('tints each visited region', () => {
		renderMap({ visited })

		expect(rows).toEqual([
			{ region: 'France', visited: 'Visited' },
			{ region: 'Japan', visited: 'Visited' },
		])
	})

	it('switches off the category of the tint, and keeps its rows', () => {
		renderMap({ visited })

		expect(hidden).toEqual(new Set())

		renderMap({ visited, tinted: false })

		expect(hidden).toEqual(new Set(['category:Visited']))

		expect(rows).toHaveLength(2)
	})

	it('tints nothing in a view cut to one region', () => {
		renderMap({ visited, view: { country: 'France', state: null } })

		expect(rows).toEqual([])
	})
})

describe('PlacesMap zoom', () => {
	it('zooms in as far as the view allows, and follows the view', () => {
		const regions = atlasRegions('states')

		renderMap({ regions, view: UNITED_STATES_VIEW })

		expect(zoom).toMatchObject({ max: viewZoomMax(UNITED_STATES_VIEW, regions) })

		renderMap()

		expect(zoom).toMatchObject({ max: 8 })
	})
})
