import type { PhotoEntry } from 'shared/photos'
import { fromIsoDay, toIsoDay } from 'ui/core'
import type { RecordChange, VinylGrade, VinylRecord } from '../../types'

/**
 * What the form of a record holds, in the shapes that its controls give.
 * {@link recordChange} makes the change to the record from it. A control that
 * the reader clears gives `undefined`.
 */
export type RecordValues = {
	photos: PhotoEntry[]
	mediaCondition?: VinylGrade
	sleeveCondition?: VinylGrade
	price?: number
	purchasedOn?: Date
	store: string
	notes: string
}

/** The currency of the price of a record that has none. */
const DEFAULT_CURRENCY = 'USD'

/** The currency of the price of a record. */
export function priceCurrency(record: VinylRecord): string {
	return record.price?.currency ?? DEFAULT_CURRENCY
}

/** The values that the form starts with. */
export function recordValues(record: VinylRecord): RecordValues {
	return {
		photos: [...record.photos],
		mediaCondition: record.mediaCondition,
		sleeveCondition: record.sleeveCondition,
		price: record.price?.amount,
		purchasedOn: record.purchasedOn === undefined ? undefined : fromIsoDay(record.purchasedOn),
		store: record.store ?? '',
		notes: record.notes ?? '',
	}
}

/** A text with no space around it, or `undefined` for an empty one. */
function filled(text: string): string | undefined {
	return text.trim() || undefined
}

/** What the form writes for each field that it shows, but not for the photos. */
function written(values: RecordValues, record: VinylRecord) {
	const { price, purchasedOn } = values

	return {
		mediaCondition: values.mediaCondition,
		sleeveCondition: values.sleeveCondition,
		price: price === undefined ? undefined : { amount: price, currency: priceCurrency(record) },
		purchasedOn: purchasedOn && toIsoDay(purchasedOn),
		store: filled(values.store),
		notes: filled(values.notes),
	} satisfies RecordChange
}

/**
 * The fields that the form changes. A field that the user left stays out, so a
 * save does not undo an edit of it from a second device.
 *
 * @param record - The record that the form started from.
 * @param photos - The keys of the photos in their order: those that the form
 * kept, and those that it uploaded.
 */
export function recordChange(
	values: RecordValues,
	record: VinylRecord,
	photos: string[],
): RecordChange {
	const before = {
		...written(recordValues(record), record),
		photos: record.photos.map(({ key }) => key),
	}

	const after = { ...written(values, record), photos }

	const names = Object.keys(after) as (keyof typeof after)[]

	return Object.fromEntries(
		names
			.filter((name) => JSON.stringify(after[name]) !== JSON.stringify(before[name]))
			.map((name) => [name, after[name]]),
	)
}
