'use client'

import { Plus, Trash } from 'lucide-react'
import { useId, useMemo } from 'react'
import type { AddressProvider, AddressSuggestion } from 'ui/address-input'
import { AddressInput } from 'ui/address-input'
import { Button } from 'ui/button'
import { Card } from 'ui/card'
import { Control } from 'ui/control'
import { foldText } from 'ui/core'
import { DatePicker } from 'ui/date-picker'
import { Field, Label, Message } from 'ui/fieldset'
import { Icon } from 'ui/icon'
import { Input } from 'ui/input'
import { List, ListItem } from 'ui/list'
import { Listbox } from 'ui/listbox'
import type { FormListItem } from 'ui/modules/form'
import { useFormField, useFormList, useFormValue } from 'ui/modules/form'
import { Columns, ColumnsItem } from 'ui/structure/columns'
import { Flex } from 'ui/structure/flex'
import type { Place, PlaceCategory } from '../../types'
import { CategoryOptions, categoryDisplayValue } from '../category-picker'
import { SEARCH_UNAVAILABLE, recordMatch } from './location-form'
import { isPositionMatch } from './place-coordinates'
import { createPlaceSearch } from './place-geocoder'
import { samePlace } from './place-on-record'
import type { StopRow } from './trip-form'
import { useCategoryFill } from './use-category-fill'
import { usePositionEntry } from './use-position-entry'
import { useSearchFailure } from './use-search-failure'

/** How many places on record lead the matches of a row. */
const SAVED_MATCHES = 5

/** A place on record as a match of the search, with its name folded for the search. */
type SavedMatch = { place: Place; match: AddressSuggestion; folded: string }

/**
 * A place on record as a match of the search, so a row can visit it again. It
 * shows the name of the place, and its address under the name.
 */
function savedMatch(place: Place): SavedMatch {
	return {
		place,
		match: { ...recordMatch(place), label: place.name, description: place.address },
		folded: foldText(place.name),
	}
}

/**
 * The search of a row: the places on record whose name holds the query, then
 * the geocoder. A place the reader has been to is the likely answer, and a
 * pick of one visits it again rather than adding it twice. The match of the
 * geocoder for a place that the list already has does not show, because its pick
 * adds the place a second time. The places on record show also when the geocoder
 * fails.
 */
function stopProvider(saved: readonly SavedMatch[], search: AddressProvider): AddressProvider {
	return async (query, options) => {
		const folded = foldText(query)

		const mine: SavedMatch[] = []

		for (const held of saved) {
			if (mine.length === SAVED_MATCHES) break

			if (held.folded.includes(folded)) mine.push(held)
		}

		const found = await search(query, options).catch((error: unknown) => {
			if (mine.length === 0 || options.signal.aborted) throw error

			return []
		})

		return [
			...mine.map((held) => held.match),
			...found.filter((match) => !mine.some((held) => samePlace(held.place, match))),
		]
	}
}

/**
 * The places of a new trip: one row per place ({@link StopFields}). A new row
 * starts on the first day of the trip. Rating, review, and photos are added per
 * visit afterwards.
 *
 * The field holds no row at first, because a trip can start before its places.
 * A row holds up to four controls, so each row is an outlined card: the space
 * between two rows is then not the only mark of where a row ends.
 */
export function TripStopsField({ places }: { places: readonly Place[] }) {
	const { rows, append, remove } = useFormList<StopRow>('stops')

	const { value: days } = useFormValue<[Date, Date]>('days')

	const id = useId()

	// The places on record as matches. Held, so a match keeps its identity while
	// the reader types, and a pick is known as a place on record by that identity.
	// A match of a place on record wears the id of the place.
	const saved = useMemo(() => places.map(savedMatch), [places])

	const savedMatches = useMemo(() => new Set(saved.map((held) => held.match)), [saved])

	// The first place of the trip, which the search prefers the matches near.
	const { value: stops } = useFormValue<StopRow[]>('stops')

	const first = stops?.find((stop) => stop.match?.latitude !== undefined)?.match

	const latitude = first?.latitude

	const longitude = first?.longitude

	const provider = useMemo(() => {
		const near =
			latitude === undefined || longitude === undefined ? undefined : { latitude, longitude }

		return stopProvider(saved, createPlaceSearch(near))
	}, [saved, latitude, longitude])

	return (
		<Field htmlFor={`${id}list`}>
			<Label as="span" id={`${id}label`}>
				Places
			</Label>

			<List
				id={`${id}list`}
				items={rows}
				getKey={(row) => row.key}
				variant="bare"
				keepFocusOnRemove
				aria-labelledby={`${id}label`}
			>
				{(row) => (
					<ListItem>
						{/* An outlined card per row, with no fill, so each row reads as
						    one group without a tint behind its controls. */}
						<Card className="w-full">
							<Flex gap="sm" align="center">
								<StopFields row={row} days={days} provider={provider} savedMatches={savedMatches} />

								<Button
									type="button"
									variant="flush"
									aria-label={`Remove place ${row.index + 1}`}
									onClick={() => remove(row.index)}
								>
									<Icon icon={<Trash />} />
								</Button>
							</Flex>
						</Card>
					</ListItem>
				)}
			</List>

			<Button
				type="button"
				variant="plain"
				prefix={<Icon icon={<Plus />} />}
				onClick={() => append({ day: days?.[0] })}
			>
				Add place
			</Button>
		</Field>
	)
}

/** Props for {@link StopFields}. */
type StopFieldsProps = {
	row: FormListItem<StopRow>
	/** The days of the trip, which the calendar of the row offers. */
	days: [Date, Date] | undefined
	/** The search of the row. */
	provider: AddressProvider
	/** The matches of `provider` that are places on record. */
	savedMatches: ReadonlySet<AddressSuggestion>
}

/**
 * The controls of one row: a search, a day, and a category where the match is a
 * new place. The search and the day share a line, and the category takes the line
 * under them. A place that the reader gave the coordinates of has no name, so
 * its name shares the line of the category. The two come as soon as the text of
 * the search is coordinates. On a phone, each control takes a line of its own.
 * A place on record keeps its own category.
 *
 * Each control is in a Control of its own, so each takes an id of its own
 * rather than the id of the Field.
 */
function StopFields({ row, days, provider, savedMatches }: StopFieldsProps) {
	const { value: match, setValue: setMatch } = useFormValue<AddressSuggestion>(row.name('match'))

	const { searchProps, failed, clear } = useSearchFailure(provider)

	const placeId = useFormField(row.name('placeId'))

	const fillCategory = useCategoryFill(row.name('category'), row.name('filledCategory'))

	const position = row.index + 1

	const named = isPositionMatch(match)

	const entry = usePositionEntry({
		write: (next) => {
			clear()

			setMatch(next)

			placeId?.setValue(undefined)
		},
		hold: () => () => {
			setMatch(match)

			placeId?.setValue(placeId.value)
		},
	})

	return (
		<Columns columns={{ initial: 1, sm: 2 }} gap="sm" align="start" className="min-w-0 flex-1">
			<ColumnsItem {...entry.fieldProps}>
				<Control>
					<AddressInput
						name={row.name('match')}
						required
						aria-label={`Place ${position}`}
						placeholder="Search or enter coordinates"
						{...searchProps}
						onValueChange={(next) => {
							entry.settle()

							placeId?.setValue(next !== null && savedMatches.has(next) ? next.id : undefined)

							if (next !== null) fillCategory(next)
						}}
					/>

					<Message name={row.name('match')} />

					{failed ? <Message severity="warning">{SEARCH_UNAVAILABLE}</Message> : null}
				</Control>
			</ColumnsItem>

			<Control>
				<DatePicker
					name={row.name('day')}
					required
					aria-label={`Day of place ${position}`}
					min={days?.[0]}
					max={days?.[1]}
				/>

				<Message name={row.name('day')} />
			</Control>

			{named ? (
				<Control>
					<Input
						name={row.name('name')}
						required
						aria-label={`Name of place ${position}`}
						placeholder="What is it called?"
					/>

					<Message name={row.name('name')} />
				</Control>
			) : null}

			{match !== undefined && placeId?.value === undefined ? (
				<ColumnsItem span={named ? undefined : 'full'}>
					<Control>
						<Listbox<PlaceCategory>
							name={row.name('category')}
							required
							aria-label={`Category of place ${position}`}
							placeholder="Pick a category"
							displayValue={categoryDisplayValue}
						>
							<CategoryOptions />
						</Listbox>

						<Message name={row.name('category')} />
					</Control>
				</ColumnsItem>
			) : null}
		</Columns>
	)
}
