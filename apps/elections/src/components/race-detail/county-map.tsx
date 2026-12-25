'use client'

import { useMemo } from 'react'
import type { MapFeature, MapFeatureCollection, MapRegionDetail } from 'ui/modules/map'
import { MapPlat } from 'ui/modules/map'
import { useCountyShapes } from '../../queries/county-queries'
import type { CountyResult } from '../../types'
import { WINNER_CATEGORIES, countyWinner, raceDetail } from '../../utilities/results'

/** Props for {@link CountyMap}. */
export type CountyMapProps = {
	/** The name of the race, for the label of the map, such as `Georgia Senate`. */
	label: string
	/** The lowercase postal code of the state of the race. */
	state: string
	/** The race is statewide, so its map holds every county of the state. */
	statewide: boolean
	/** The counties of the race, or `undefined` while the race loads or after it fails. */
	counties: readonly CountyResult[] | undefined
	/**
	 * The race did not load, so the shapes stop their pulse. The caller says so
	 * in words.
	 * @defaultValue false
	 */
	failed?: boolean
	/** Opens a county of the race, by its FIPS code. Omit it for a map whose counties open nothing. */
	onCounty?: (fips: string) => void
	/**
	 * The ratio of the width to the height of the frame, such as the ratio of
	 * the state from `countyAspect`.
	 * @defaultValue 'auto'
	 */
	aspectRatio?: number | 'auto'
	/**
	 * The county shapes of the state, which the page read on the server, so the
	 * first paint draws the map. Omit it to read them in the browser.
	 */
	shapes?: MapFeatureCollection | null
}

/** One county of the map: its FIPS code, its category, or `null` with no votes yet, and its tooltip lines. */
type CountyRow = { fips: string; winner: string | null; detail: MapRegionDetail[] }

/** What the map says of a county after its leader. */
const countyDetail = (row: CountyRow) => row.detail

/** The name of a county, which the map draws on it. */
const countyText = (feature: MapFeature) =>
	typeof feature.properties?.name === 'string' ? feature.properties.name : undefined

/**
 * The counties of a race on a map of its state, colored by the side that leads
 * each county. A district race draws only the counties of the district. A click
 * on a county opens it. A county with no result is disabled, so it takes no
 * click, no pointer cursor, and no hover. The reader can zoom and pan the map
 * with gestures and keys, and it has no zoom buttons. In the Drawer, the map is
 * the entry of a lazy chunk, which the Drawer loads with the shapes when it
 * opens on a state. A reload on the map takes the map from the page instead
 * (`CountyMapSeed`). The page of a state shows the map of each office.
 *
 * Until the counties of the race load, a statewide race draws the shapes of its
 * state, and they pulse. The counties of a district are known only from the
 * race, so a district race reserves the frame until then. A race that did not
 * load stops the pulse (`failed`).
 */
export function CountyMap({
	label,
	state,
	statewide,
	counties,
	failed = false,
	onCounty,
	aspectRatio = 'auto',
	shapes: seeded = null,
}: CountyMapProps) {
	const shapes = useCountyShapes(state, seeded)

	const rows = useMemo(
		() =>
			(counties ?? []).map(
				(county): CountyRow => ({
					fips: county.fips,
					winner: countyWinner(county),
					detail: raceDetail(county),
				}),
			),
		[counties],
	)

	// The shapes of the counties of the race: all of the state, or the counties of a district.
	const geography = useMemo(() => {
		if (shapes.data === undefined) return null

		if (counties === undefined) return statewide ? shapes.data : null

		const raced = new Set(counties.map((county) => county.fips))

		return {
			...shapes.data,
			features: shapes.data.features.filter((shape) => raced.has(String(shape.id))),
		}
	}, [shapes.data, counties, statewide])

	const present = new Set(rows.map((row) => row.winner))

	const counted = new Set(counties?.map((county) => county.fips))

	return (
		<MapPlat
			aria-label={`${label} results by county`}
			geography={geography}
			projection="identity"
			aspectRatio={aspectRatio}
			loading={counties === undefined && !failed}
			regionKey="fips"
			onRegionClick={onCounty}
			isRegionDisabled={(fips: string) => !counted.has(fips)}
			data={rows}
			categoryKey="winner"
			colorName="Leader"
			regionText={countyText}
			regionDetail={countyDetail}
			categories={WINNER_CATEGORIES.filter((category) => present.has(category.value))}
			// The page and the Drawer scroll under the map, so the default modifier
			// stays: shift and the wheel zoom, and two fingers pinch. One finger
			// scrolls at the fit and pans a zoomed map.
			zoom={{ controls: false }}
		/>
	)
}
