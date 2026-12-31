'use client'

import { useMemo, useState } from 'react'
import type { MapFeatureCollection } from 'ui/modules/map'
import { MapPlat } from 'ui/modules/map'
import { COUNTRIES } from '../../countries'
import { winnerCategories } from '../../elections/parties'
import type { Region } from '../../elections/regions'
import { readError } from '../../queries/read-error'
import { useSubregionShapes } from '../../queries/region-queries'
import type { SubregionRow } from '../../utilities/results'
import { RetryAlert } from '../retry-alert'

/** Props for {@link SubregionMap}. */
export type SubregionMapProps = {
	/** The name of the race, for the label of the map, such as `Georgia Senate`. */
	label: string
	/** The region of the race, such as the state. */
	region: Region
	/** The race covers the whole region, so its map holds every subregion. */
	whole: boolean
	/** The subregions of the race, from `subregionRows`, or `undefined` while the race loads or after it fails. */
	subregions: SubregionRow[] | undefined
	/**
	 * The race did not load, so the shapes stop their pulse. The caller says so
	 * in words.
	 * @defaultValue false
	 */
	failed?: boolean
	/** Opens a subregion of the race, by its id. Omit it for a map whose subregions open nothing. */
	onSubregion?: (id: string) => void
	/**
	 * The ratio of the width to the height of the frame, such as the ratio of
	 * the region from `subregionAspect`.
	 * @defaultValue 'auto'
	 */
	aspectRatio?: number | 'auto'
	/** Keep one legend row on district maps, even with fewer than two leaders. */
	legend?: true | undefined
	/**
	 * The subregion shapes of the region, which the page read on the server, so
	 * the first paint draws the map. Omit it to read them in the browser.
	 */
	shapes?: MapFeatureCollection | null
}

/** The rows of a map whose race did not load, one list so that each render gives the map the same data. */
const NO_ROWS: SubregionRow[] = []

/** What the map says of a subregion after its leader. */
const subregionDetail = (row: SubregionRow) => row.detail

/**
 * MapPlat fits the map again when its features change. Keep the same collection
 * while only the votes change. The shapes are in atlas order, even when the
 * results come in a different order.
 */
function useStableGeography(next: MapFeatureCollection | null) {
	const [current, setCurrent] = useState(next)

	if (current === next) return current

	if (
		current !== null &&
		next !== null &&
		current.features.length === next.features.length &&
		current.features.every((shape, index) => shape === next.features[index])
	) {
		return current
	}

	setCurrent(next)

	return next
}

/**
 * The subregions of a race on a map of its region, colored by the party that
 * leads each subregion. A district race draws only the subregions of the
 * district. A click on a subregion opens it. A subregion with no result is
 * disabled, so it takes no click, no pointer cursor, and no hover. The reader
 * can zoom and pan the map with gestures and keys, and it has no zoom buttons.
 * A race card can load the map chunk and shapes before the race opens in
 * the Drawer. On a reload, the Drawer uses the map from the page when the
 * page supplies it (`SubregionMapSeed`). The page of a region shows the map
 * of each office.
 *
 * Until the subregions of the race load, a region-wide race draws the shapes of
 * its region, and they pulse. The subregions of a district are known only from
 * the race, so a district race reserves the frame until then. A race that did
 * not load stops the pulse (`failed`). When the outlines do not load, Retry
 * reads only the outlines. If both reads fail, the caller offers Retry for
 * the results first, so that the reader sees only one Retry button.
 */
export function SubregionMap({
	label,
	region,
	whole,
	legend,
	subregions,
	failed = false,
	onSubregion,
	aspectRatio = 'auto',
	shapes: seeded = null,
}: SubregionMapProps) {
	const shapes = useSubregionShapes(region, seeded)

	const rows = subregions ?? NO_ROWS

	const raced = useMemo(() => new Set(subregions?.map((subregion) => subregion.id)), [subregions])

	// The shapes of the subregions of the race: all of the region, or the
	// subregions of a district.
	const collection = useMemo(() => {
		if (shapes.data === undefined) return null

		if (subregions === undefined) return whole ? shapes.data : null

		const features = shapes.data.features.filter((shape) => raced.has(String(shape.id)))

		return features.length === shapes.data.features.length
			? shapes.data
			: { ...shapes.data, features }
	}, [shapes.data, subregions, raced, whole])

	const geography = useStableGeography(collection)

	const error = readError(shapes, shapes.data !== undefined)

	if (error !== null) {
		return failed ? null : <RetryAlert description="The map outlines did not load." error={error} />
	}

	const present = new Set(rows.map((row) => row.winner))

	return (
		<MapPlat
			aria-label={`${label} results by ${COUNTRIES[region.country].subregion?.slug}`}
			geography={geography}
			projection="identity"
			legend={legend}
			aspectRatio={aspectRatio}
			loading={subregions === undefined && !failed}
			regionKey="id"
			onRegionClick={onSubregion}
			isRegionDisabled={(id: string) => !raced.has(id)}
			data={rows}
			categoryKey="winner"
			colorName="Leader"
			regionDetail={subregionDetail}
			categories={winnerCategories(region.country).filter((category) =>
				present.has(category.value),
			)}
			// The page and the Drawer scroll under the map, so the default modifier
			// stays: shift and the wheel zoom, and two fingers pinch. One finger
			// scrolls at the fit and pans a zoomed map.
			zoom={{ controls: false }}
		/>
	)
}
