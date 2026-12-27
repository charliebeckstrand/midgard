import type { PhotoEntry } from 'shared/photos'
import { fromIsoDay, toIsoDay } from 'ui/core'
import type { FormProps } from 'ui/modules/form'
import type { RecordChange, VinylGrade, VinylRecord } from '../../types'
import { splitCredit } from '../../utilities/artist-credit'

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
	title: string
	artist: string
	color: string
	/** The year of the pressing. The record can hold its day too. */
	year: string
	format?: VinylRecord['format']
	label: string
	catalogNumber: string
	barcode: string
	genres: string[]
	pressing: string
}

/** The currency of the price of a record that has none. */
const DEFAULT_CURRENCY = 'USD'

/** The currency of the price of a record. */
export function priceCurrency(record: VinylRecord): string {
	return record.price?.currency ?? DEFAULT_CURRENCY
}

/** The year of the release of a pressing, or an empty text. */
function releaseYear({ releasedOn = '' }: VinylRecord): string {
	return releasedOn.slice(0, 4)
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
		title: record.title,
		artist: record.artist,
		color: record.color ?? '',
		year: releaseYear(record),
		format: record.format,
		label: record.label ?? '',
		catalogNumber: record.catalogNumber ?? '',
		barcode: record.barcode ?? '',
		genres: [...record.genres],
		pressing: record.pressing ?? '',
	}
}

/** The rules of the fields. Each one is about the album, so {@link EditDrawer} shows that part when one refuses a save. */
export const RECORD_RULES = {
	title: (title) => (title.trim() === '' ? 'Enter the title.' : undefined),
	artist: (artist) => (artist.trim() === '' ? 'Enter the artist.' : undefined),
	year: (text) => {
		const year = text.trim()

		// The years that Mimir takes.
		return year === '' || (/^\d{4}$/.test(year) && Number(year) >= 1800 && Number(year) <= 2100)
			? undefined
			: 'Enter a year, such as 1977.'
	},
} satisfies NonNullable<FormProps<RecordValues>['validate']>

/** A text with no space around it, or `undefined` for an empty one. */
function filled(text: string): string | undefined {
	return text.trim() || undefined
}

/**
 * The artist of a record from the form. A new text drops the sort name, which
 * was that of the old text. It also drops each artist that it no longer names,
 * so the record leaves the list of that artist.
 */
function artistChange(artist: string, record: VinylRecord): RecordChange {
	if (artist === record.artist) return {}

	const named = new Set(splitCredit(artist, record.artists).map(({ id }) => id))

	return {
		artist,
		artistSort: undefined,
		artists: record.artists?.filter(({ id }) => named.has(id)),
	}
}

/**
 * The change that the form makes to a record. The day of the release stays while
 * its year stays, because the form shows only the year.
 *
 * @param photos - The keys of the photos in their order: those that the form
 * kept, and those that it uploaded.
 */
export function recordChange(
	values: RecordValues,
	record: VinylRecord,
	photos: string[],
): RecordChange {
	const { price } = values

	const year = values.year.trim()

	return {
		photos,
		mediaCondition: values.mediaCondition,
		sleeveCondition: values.sleeveCondition,
		price: price === undefined ? undefined : { amount: price, currency: priceCurrency(record) },
		purchasedOn: values.purchasedOn && toIsoDay(values.purchasedOn),
		store: filled(values.store),
		notes: filled(values.notes),
		title: values.title.trim(),
		...artistChange(values.artist.trim(), record),
		color: filled(values.color),
		releasedOn: year === releaseYear(record) ? record.releasedOn : filled(year),
		format: values.format,
		label: filled(values.label),
		catalogNumber: filled(values.catalogNumber),
		barcode: filled(values.barcode),
		// The catalog writes each genre in lower case, so one genre has one spelling.
		genres: [...new Set(values.genres.map((genre) => genre.toLowerCase()))],
		pressing: filled(values.pressing),
	}
}
