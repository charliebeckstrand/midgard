'use client'

import type { AddressSuggestion } from 'ui/address-input'
import { Alert } from 'ui/alert'
import { Button } from 'ui/button'
import { useFormActions, useFormValue } from 'ui/modules/form'
import { ColumnsItem } from 'ui/structure/columns'
import type { Place } from '../../types'
import type { VisitEntry } from './place-form'
import { samePlace } from './place-on-record'

/** Props for {@link PlaceOnRecordAlert}. */
export type PlaceOnRecordAlertProps = {
	/** The places on record. */
	places: readonly Place[]
	/** Opens the form of a new visit to the place, with the visit fields that the reader filled. */
	onAddVisit: (place: Place, entry: VisitEntry) => void
}

/**
 * Tells the reader that the match in the search is a place on record, and
 * offers a new visit to it. Without it, a second visit became a second place.
 *
 * It does not stop a save, because two places can share a position, such as two
 * shops in one building. It names the place, so the reader can tell.
 */
export function PlaceOnRecordAlert({ places, onAddVisit }: PlaceOnRecordAlertProps) {
	const actions = useFormActions()

	const { value: match } = useFormValue<AddressSuggestion>('place')

	const place = match ? places.find((held) => samePlace(held, match)) : undefined

	if (place === undefined) return null

	function addVisit(to: Place) {
		const read = <K extends keyof VisitEntry>(name: K) => actions?.getValue(name) as VisitEntry[K]

		const entry: VisitEntry = {
			visitedAt: read('visitedAt'),
			tripId: read('tripId'),
			rating: read('rating'),
			photos: read('photos'),
			review: read('review'),
		}

		// The entry goes on in the form of the visit. The reset deletes the draft of
		// this form, so the next new place does not open on this match.
		actions?.reset()

		onAddVisit(to, entry)
	}

	return (
		<ColumnsItem span="full">
			<Alert
				className="w-full"
				severity="info"
				announceOnMount
				title="You have this place"
				description={place.name}
				actions={
					<Button type="button" onClick={() => addVisit(place)}>
						Add visit
					</Button>
				}
			/>
		</ColumnsItem>
	)
}
