import { Badge } from 'ui/badge'
import { useIntl } from 'ui/primitives/intl'
import { Text } from 'ui/text'
import { CATEGORY_BY_VALUE } from '../../constants'
import type { Place, PlaceCategory } from '../../types'
import { latestVisit } from '../../utilities/places-visits'
import { DayText } from '../day-text'
import { SummaryRow } from '../summary-drawer'
import { PlaceRating } from './place-rating'

/**
 * The lines under a place's name: the score of the newest rated visit, then the
 * date of the newest visit, or the number of visits where there is more than
 * one. With `day` off, the date is left out. They are spans, because a list row
 * puts them inside a button.
 */
function PlaceMeta({ place, day }: { place: Place; day: boolean }) {
	const intl = useIntl()

	const latest = latestVisit(place)

	const several = place.visits.length > 1

	return (
		<>
			<PlaceRating place={place} tooltip={false} />

			{several ? (
				<Text as="span" tone="muted">
					{intl.formatNumber(place.visits.length)} visits
				</Text>
			) : null}

			{day && !several ? (
				<Text as="span" tone="muted">
					<DayText value={latest.visitedAt} />
				</Text>
			) : null}
		</>
	)
}

/** The badge of a category, or nothing for a category that the app does not know. */
function PlaceCategoryBadge({ category }: { category: PlaceCategory }) {
	const meta = CATEGORY_BY_VALUE.get(category)

	return meta ? <Badge color={meta.color}>{meta.label}</Badge> : null
}

/**
 * The height of the content of a place row in a windowed list: the name, the
 * stars, and the day, with the gaps between them. A row with no rating has one
 * line less, and sits in the middle of that height.
 */
export const PLACE_ROW_CONTENT =
	'density-set-[18.5,19.5,20.5,21.5,22.5]/[--list-row-content-height]'

/**
 * One place as a row of a list: its name, the lines under it, and its category
 * badge. A press opens the place.
 *
 * Set `day` to `false` in a list under the heading of a day, which gives the day
 * of each row.
 */
export function PlaceRow({
	place,
	day = true,
	onOpen,
}: {
	place: Place
	day?: boolean
	onOpen: (id: string) => void
}) {
	return (
		<SummaryRow
			name={place.name}
			meta={<PlaceMeta place={place} day={day} />}
			end={<PlaceCategoryBadge category={place.category} />}
			onOpen={() => onOpen(place.id)}
		/>
	)
}
