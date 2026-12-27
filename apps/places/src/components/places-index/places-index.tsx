'use client'

import type { LucideIcon } from 'lucide-react'
import { MapPin, Mountain, Shirt, Ticket, Utensils } from 'lucide-react'
import { useMemo } from 'react'
import { useToday } from 'ui/hooks'
import { CATEGORY_BY_VALUE } from '../../constants'
import type { Place, PlaceCategory } from '../../types'
import { toDay } from '../../utilities/places-filter'
import type { RecordRegions } from '../../utilities/places-view'
import type { IndexFrame } from '../index-drawer'
import { IndexDrawer, IndexGrid, IndexTile } from '../index-drawer'
import { placeColumns } from './place-columns'

/** The icon of each category. */
const CATEGORY_ICONS: Readonly<Record<PlaceCategory, LucideIcon>> = {
	food: Utensils,
	entertainment: Ticket,
	nature: Mountain,
	shopping: Shirt,
	other: MapPin,
}

/** The tile of a place. It names the category, which the row does not show on a phone. */
function placeTile({ category }: Place) {
	const meta = CATEGORY_BY_VALUE.get(category)

	return meta && <IndexTile icon={CATEGORY_ICONS[category]} color={meta.color} label={meta.label} />
}

/** Props for {@link PlacesIndex}. See {@link IndexFrame} for the frame. */
export type PlacesIndexProps = IndexFrame & {
	/**
	 * The places to list. It is what the bar admits rather than everything
	 * stored, so this list and the map under it agree about what is in play.
	 */
	places: readonly Place[]
	/**
	 * The regions that hold each place, by the place's id, for the column that says
	 * where one is.
	 *
	 * Taken inverted rather than as the grouping, because the app already holds it
	 * that way: the column asks this once per row, and inverting it here would be
	 * the same walk a second time.
	 */
	regionsByPlace: RecordRegions
	/**
	 * The states that hold each place, by the place's id, or absent for no state
	 * column at all.
	 *
	 * The column exists because the region above names the region of the atlas the
	 * map draws, and on the world that is the country: a reader who wants to know
	 * which state they were in is left one step coarser than they asked for.
	 *
	 * Absent is what keeps it from saying the same thing twice. Inside the United
	 * States the drawn region already is the state, so the column would print every
	 * state beside itself. The caller is what knows which atlas is drawn, so the
	 * caller decides whether this column has anything to add.
	 */
	statesByPlace?: RecordRegions
	/**
	 * The region the view is cut to, or `null` for the whole atlas.
	 *
	 * The list opens on it where it holds rows, because the reader came from that
	 * projection and it is a narrowing they already made. Clearing the filter
	 * widens the table back to everything the bar admits.
	 */
	region?: string | null
	/** Opens one place: the caller selects it and takes the map to it. */
	onOpen: (place: Place) => void
}

/**
 * My places: every place as a row, with its region, its last visit, its
 * category, its visits, its rating, and its menu. It opens sorted by name, and
 * a row opens its place in the same drawer. See {@link IndexDrawer}.
 */
export function PlacesIndex({
	places,
	regionsByPlace,
	statesByPlace,
	region,
	onOpen,
	...frame
}: PlacesIndexProps) {
	const { placeActions } = frame.tools

	const date = useToday()

	const today = date === null ? null : toDay(date)

	const columns = useMemo(
		() => placeColumns(regionsByPlace, statesByPlace, today, placeActions),
		[regionsByPlace, statesByPlace, today, placeActions],
	)

	return (
		<IndexDrawer {...frame} title="My places">
			<IndexGrid<Place>
				items={places}
				regionsByItem={regionsByPlace}
				region={region}
				columns={columns}
				// The city, the rating, and the other visits are in the record that the row opens.
				phoneColumns={['name', 'region', ['lastVisit']]}
				phoneLead={placeTile}
				sort={{ defaultValue: [{ column: 'name', direction: 'asc' }] }}
				searchPlaceholder="Find a place"
				empty="No places match."
				onOpen={onOpen}
			/>
		</IndexDrawer>
	)
}
