import type { GridColumn } from 'ui/modules/grid'
import { Text } from 'ui/text'
import type { Located, MapRecord } from '../../types'
import { countryLabel } from '../../utilities/country-labels'
import { placeCount } from '../../utilities/places-trips'
import type { RecordRegions } from '../../utilities/places-view'
import { stateLabel } from '../../utilities/places-view'

/** Each name one time, with no empty name. */
function named(names: readonly (string | undefined)[]): string[] {
	return [...new Set(names.flatMap((name) => name || []))]
}

/**
 * The columns that say where a record is, which My places and My trips share:
 * the region, the state, and the city. A trip can be in more than one of each,
 * and its cell names them all, in the order of the trip.
 *
 * Each column states both accessors, because the quick search and the sort
 * read `value`. A column with no `cell` renders an empty cell. A column with no
 * `value` resolves against the field of the row that has the id of the column.
 * For the state, that is the name from the geocoder alone, which would sort and
 * search over a different answer from the one the cell shows.
 *
 * @param regionsBy - The regions that hold each record, by the id of the record.
 * @param statesBy - The states that hold each record, by the id of the record, or
 * `undefined` for no state column. Inside the United States the drawn region
 * is the state already, so the caller leaves the column out there.
 * @param getSpots - The positions of a record: a place itself, or the places of a
 * trip. A trip that goes nowhere yet has none, and its region says `0 places`.
 */
export function locationColumns<T extends MapRecord>(
	regionsBy: RecordRegions,
	statesBy: RecordRegions | undefined,
	getSpots: (record: T) => readonly Located[],
): GridColumn<T>[] {
	const states = (record: T) =>
		statesBy === undefined ? [] : named(getSpots(record).map((spot) => stateLabel(statesBy, spot)))

	const cities = (record: T) => named(getSpots(record).map((spot) => spot.city))

	return [
		{
			id: 'region',
			title: 'Region',
			filterable: { type: 'select' },
			// A list, so the filter offers each region of a trip on its own. An empty
			// string where there is none, because the sort puts it last, and not `[]`.
			value: (record) => regionsBy.get(record.id)?.map(countryLabel) ?? '',
			cell: (record) => {
				const regions = regionsBy.get(record.id)

				if (regions !== undefined) return regions.map(countryLabel).join(', ')

				if (getSpots(record).length > 0) return <Text tone="warning">Unplaced</Text>

				return <Text tone="muted">{placeCount(0, String)}</Text>
			},
		},
		...(statesBy === undefined
			? []
			: [
					{
						id: 'state',
						title: 'State',
						// The state as the app settles it (see `stateLabel`), and not the
						// stored field. Empty where nothing answers, rather than a warning:
						// the region beside it says where the record is already.
						value: (record) => states(record).join(', '),
						cell: (record) => states(record).join(', '),
					} satisfies GridColumn<T>,
				]),
		{
			id: 'city',
			title: 'City',
			value: (record) => cities(record).join(', '),
			cell: (record) => cities(record).join(', '),
		},
	]
}
