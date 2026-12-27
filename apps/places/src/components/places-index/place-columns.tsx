import { Badge } from 'ui/badge'
import type { GridColumn } from 'ui/modules/grid'
import { CATEGORY_BY_VALUE, categoryLabel } from '../../constants'
import type { Place } from '../../types'
import type { RecordRegions } from '../../utilities/places-view'
import { lastVisit, ratedVisit } from '../../utilities/places-visits'
import { DayText } from '../day-text'
import { CountCell, actionsColumn, locationColumns } from '../index-drawer'
import type { PlaceActions } from '../place-menu'
import { placeMenuItems } from '../place-menu'
import { PlaceRating } from '../place-summary'

/**
 * The columns of My places.
 *
 * Every column declares `value`, because that is what the grid's quick search
 * reads and what it sorts by. A column with only a `cell` renders but cannot be
 * found, which for the name, the region, and the category is the whole point of
 * the list.
 *
 * @param regionsByPlace - The regions that hold each place, by the id of the place.
 * @param statesByPlace - The states that hold each place, or `undefined` for no state column.
 * @param today - The day of the reader, or `null` while it is not known ({@link lastVisit}).
 * @param actions - What the menu of each row does.
 */
export function placeColumns(
	regionsByPlace: RecordRegions,
	statesByPlace: RecordRegions | undefined,
	today: string | null,
	actions: PlaceActions,
): GridColumn<Place>[] {
	return [
		{ id: 'name', title: 'Name', value: (place) => place.name, cell: (place) => place.name },
		...locationColumns<Place>(regionsByPlace, statesByPlace, (place) => [place]),
		{
			id: 'lastVisit',
			title: 'Last visit',
			// On a phone, the date takes a full line, so the region is on the line above it.
			className: 'max-sm:basis-full',
			// Sorted by the stored day, which is in date order as text. A place with
			// only planned visits has no last visit, and its cell is empty.
			value: (place) => lastVisit(place, today)?.visitedAt ?? '',
			cell: (place) => {
				const visit = lastVisit(place, today)

				return visit === undefined ? null : <DayText value={visit.visitedAt} />
			},
		},
		{
			id: 'category',
			title: 'Category',
			filterable: { type: 'select' },
			// Sorted and searched by the name the reader reads, never by the stored
			// value: they are looking for "Food", and `food` is what the file says.
			value: (place) => categoryLabel(place.category),
			cell: (place) => {
				const category = CATEGORY_BY_VALUE.get(place.category)

				return category ? <Badge color={category.color}>{category.label}</Badge> : null
			},
		},
		{
			id: 'visits',
			title: 'Visits',
			// The number of visits, and the date of each one, newest first.
			value: (place) => place.visits.length,
			cell: (place) => (
				<CountCell count={place.visits.length} label={`Visit dates for ${place.name}`}>
					{place.visits.map((visit) => (
						<DayText key={visit.id} value={visit.visitedAt} />
					))}
				</CountCell>
			),
		},
		{
			id: 'rating',
			title: 'Rating',
			// The score of the newest rated visit, which is what the place is like
			// now. The tooltip of the stars gives the day of that visit.
			value: (place) => ratedVisit(place)?.rating ?? 0,
			cell: (place) => <PlaceRating place={place} />,
		},
		actionsColumn<Place>(
			(place) => placeMenuItems(place, actions),
			(place) => place.name,
		),
	]
}
