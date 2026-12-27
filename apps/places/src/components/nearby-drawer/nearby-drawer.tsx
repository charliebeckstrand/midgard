'use client'

import type { ReactNode } from 'react'
import { useCallback, useState } from 'react'
import { Heading } from 'ui/heading'
import { useToday } from 'ui/hooks'
import { useIntl } from 'ui/primitives/intl'
import { Stack } from 'ui/structure/stack'
import type { FormatNumber, MapRecord, Place, PlaceCategory } from '../../types'
import { toDay } from '../../utilities/places-filter'
import { isTrip, recordCount, sortTrips, tripSpots } from '../../utilities/places-trips'
import { groupName } from '../../utilities/places-view'
import type { PlaceOrder } from '../../utilities/places-visits'
import { sortPlaces } from '../../utilities/places-visits'
import type { PlaceListProps } from '../place-summary'
import { PlaceList } from '../place-summary'
import type { RecordTools } from '../record-details'
import { RecordDetails, RecordMenu } from '../record-details'
import type { SummaryFrame } from '../summary-drawer'
import { SummaryDrawer } from '../summary-drawer'
import { TripList } from '../trip-summary'

/** Props for {@link NearbyDrawer}. See {@link SummaryFrame} for the frame. */
export type NearbyDrawerProps = SummaryFrame<MapRecord> & {
	/**
	 * The ids of the records that the reader picked on the map. A new pick
	 * returns the pickers of the list to their start.
	 */
	picked: readonly string[]
	/** What an open record needs from the app. */
	tools: RecordTools
}

/** The places of a list of records, in their order. */
function getPlaces(records: readonly MapRecord[]): Place[] {
	return records.filter((record): record is Place => !isTrip(record))
}

/** The count that names a list with no region, in the locale of `format`. */
function countRecords(shown: readonly MapRecord[], format: FormatNumber): string {
	const tripCount = shown.filter(isTrip).length

	return recordCount(shown.length - tripCount, tripCount, format)
}

/** One kind of a list, under its heading where the list holds both kinds. */
function NearbySection({ heading, children }: { heading: string | null; children: ReactNode }) {
	return (
		<Stack gap="md">
			{heading === null ? null : (
				<Heading level={3} size="sm">
					{heading}
				</Heading>
			)}

			{children}
		</Stack>
	)
}

/** Props for {@link NearbyList}. */
type NearbyListProps = Omit<PlaceListProps, 'shown' | 'spanned'> & {
	/** Every record of the list, before the category picker narrows the places. */
	list: readonly MapRecord[]
	/** The records that the category picker lets through, the places first. */
	shown: readonly MapRecord[]
	placesByTrip: ReadonlyMap<string, readonly Place[]>
}

/**
 * The body of the drawer over a group: its places with their pickers, and its
 * trips. Where the group holds both kinds, each list is under its own heading,
 * the places first.
 */
function NearbyList({ list, shown, placesByTrip, onOpen, ...pickers }: NearbyListProps) {
	const listedPlaces = getPlaces(list)

	const trips = shown.filter(isTrip)

	const hasBoth = listedPlaces.length > 0 && trips.length > 0

	return (
		<Stack gap="xl">
			{listedPlaces.length === 0 ? null : (
				<NearbySection heading={hasBoth ? 'Places' : null}>
					<PlaceList
						{...pickers}
						shown={getPlaces(shown)}
						// How many categories the places span. A picker over one of them
						// offers the reader a choice between everything and everything, so
						// it is not offered.
						spanned={new Set(listedPlaces.map((place) => place.category)).size}
						onOpen={onOpen}
					/>
				</NearbySection>
			)}

			{trips.length === 0 ? null : (
				<NearbySection heading={hasBoth ? 'Trips' : null}>
					<TripList shown={trips} placesByTrip={placesByTrip} onOpen={onOpen} />
				</NearbySection>
			)}
		</Stack>
	)
}

/**
 * The summary drawer over what a point of the map stands for: one place, one
 * trip, or a list of the places and the trips of the point. A place list has a
 * category picker and a sort picker; trips list newest first. See
 * {@link SummaryDrawer} for the trail, the steps, and the size.
 */
export function NearbyDrawer({ tools, picked, ...frame }: NearbyDrawerProps) {
	const intl = useIntl()

	// Held, because the trail is keyed on it.
	const count = useCallback(
		(shown: readonly MapRecord[]) => countRecords(shown, intl.formatNumber),
		[intl.formatNumber],
	)

	const { placesByTrip } = tools

	// A trip has the cities of its places. Held, because the trail is keyed on it.
	const nameGroup = useCallback(
		(group: readonly MapRecord[]) =>
			groupName(
				group.flatMap((record) =>
					isTrip(record) ? tripSpots(record, placesByTrip.get(record.id)) : [record],
				),
				group.length,
				intl.formatNumber,
			),
		[placesByTrip, intl.formatNumber],
	)

	// Which categories the places are narrowed to; empty is unfiltered. Held here
	// rather than lifted, because it narrows this panel's list and nothing else:
	// the bar over the map already narrows the map. Held here rather than in the
	// list, because the list unmounts while a record is open, and the reader comes
	// back to the list they narrowed.
	const [categories, setCategories] = useState<PlaceCategory[]>([])

	// The order of the places. Alphabetical by default, and back to it on a new
	// pick, the same as the categories.
	const [order, setOrder] = useState<PlaceOrder>('name')

	// Which records the reader picked, as one string. It is what a new pick
	// changes and what a re-read of the same pick does not: an edit or a refetch
	// hands back an equal group in a new array, and a delete in the drawer hands
	// back a smaller group. A reset on either would throw a reader out of the
	// list that they narrowed.
	const groupKey = picked.join('|')

	// The group the pickers were last returned to their start for.
	const [pickedKey, setPickedKey] = useState(groupKey)

	// Returns the list's own pickers to their start. Keyed on the pick alone (the
	// reset belongs to a new pick, not to every re-read) and skipped while
	// closing, or the list would change under its own exit. A render-time
	// comparison rather than an effect, so the first frame of a new group never
	// carries the last group's filter.
	if (groupKey !== pickedKey) {
		setPickedKey(groupKey)

		if (groupKey !== '') {
			setCategories([])

			setOrder('name')
		}
	}

	const date = useToday()

	const today = date === null ? null : toDay(date)

	// What the list narrows to: the places that the category picker lets through,
	// in the picked order, then the trips, newest first. No category admits every
	// place: a reader who clears the last category means to stop filtering, not
	// to empty the panel.
	const narrow = useCallback(
		(list: readonly MapRecord[]): MapRecord[] => {
			const places = getPlaces(list)

			const picked =
				categories.length === 0
					? places
					: places.filter((place) => categories.includes(place.category))

			return [...sortPlaces(picked, order, today), ...sortTrips(list.filter(isTrip))]
		},
		[categories, order, today],
	)

	return (
		<SummaryDrawer<MapRecord>
			{...frame}
			narrow={narrow}
			count={count}
			nameGroup={nameGroup}
			menu={(record) => <RecordMenu record={record} {...tools} />}
			details={(record) => <RecordDetails record={record} {...tools} />}
			list={({ list, shown, open }) => (
				<NearbyList
					list={list}
					shown={shown}
					placesByTrip={placesByTrip}
					categories={categories}
					onCategoriesChange={setCategories}
					order={order}
					onOrderChange={setOrder}
					onOpen={open}
				/>
			)}
		/>
	)
}
