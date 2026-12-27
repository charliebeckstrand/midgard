'use client'

import { useState } from 'react'
import type { AddressSuggestion } from 'ui/address-input'
import { Button } from 'ui/button'
import { Message } from 'ui/fieldset'
import { useFormActions, useFormValue } from 'ui/modules/form'
import type { Place } from '../../types'
import type { VisitEntry } from './place-form'
import { findSamePlace } from './place-on-record'

/** Props for {@link PlaceOnRecordMessage}. */
export type PlaceOnRecordMessageProps = {
	/** The places on record. */
	places: readonly Place[]
	/** Opens the form of a new visit to the place, with the visit fields that the reader filled. */
	onAddVisit: (place: Place, entry: VisitEntry) => void
}

/**
 * Tells the reader under the Name field that the match in the search is a place
 * on record, and offers a new visit to it. Without it, a second visit became a
 * second place.
 *
 * It does not stop a save, because two places can share a position, such as two
 * shops in one building. Where the Name field has another name, it gives the
 * name on record, so the reader can tell.
 */
export function PlaceOnRecordMessage({ places, onAddVisit }: PlaceOnRecordMessageProps) {
	const actions = useFormActions()

	const { value: match } = useFormValue<AddressSuggestion>('place')

	const { value: name } = useFormValue<string>('name')

	// The places from before this form. A save adds its place to `places` while the
	// form is still open, and the match in the search is that place.
	const [known] = useState(() => new Set(places.map((held) => held.id)))

	const place = match
		? findSamePlace(
				places.filter((held) => known.has(held.id)),
				match,
			)
		: undefined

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
		<Message severity="warning">
			{name?.trim() === place.name
				? 'You have this place.'
				: `You have this place as ${place.name}.`}{' '}
			<Button
				type="button"
				variant="bare"
				color="blue"
				// The margin takes back the padding, so the button sits in the line as a word.
				className="-m-2 underline underline-offset-4"
				onClick={() => addVisit(place)}
			>
				Add visit
			</Button>
		</Message>
	)
}
