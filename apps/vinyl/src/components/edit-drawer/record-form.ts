import type { PhotoEntry } from 'shared/photos'
import { fromIsoDay, toIsoDay } from 'ui/core'
import type { FormProps } from 'ui/modules/form'
import type { RecordArtist, RecordChange, VinylGrade, VinylRecord } from '../../types'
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

/** The rules of the fields. Each one is about the album, so {@link refusedPart} finds the part of a refused field by them. */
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

/** The two parts of the form: what is true of the copy of the user, and what is true of each copy. */
export type Part = 'copy' | 'album'

/**
 * The part of the form to show when a save refuses `fields`: the part that
 * shows now when it holds one of them, or the other one. A field of the copy has
 * no rule. Its control refuses a text that it cannot read, such as half a date.
 */
export function refusedPart(fields: string[], shown: Part): Part {
	const parts = fields.map((name): Part => (Object.hasOwn(RECORD_RULES, name) ? 'album' : 'copy'))

	return parts.includes(shown) ? shown : (parts[0] ?? shown)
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
		title: values.title.trim(),
		artist: values.artist.trim(),
		color: filled(values.color),
		releasedOn: filled(values.year),
		format: values.format,
		label: filled(values.label),
		catalogNumber: filled(values.catalogNumber),
		barcode: filled(values.barcode),
		// The catalog writes each genre in lower case, so one genre has one spelling.
		genres: [...new Set(values.genres.map((genre) => genre.toLowerCase()))],
		pressing: filled(values.pressing),
	} satisfies RecordChange
}

/**
 * The artists of a record under a new credit, in the order of the credit. An
 * artist that the credit no longer names goes, so the record leaves the list of
 * that artist. A name that is a word of a longer one stays, such as `Queen` in
 * `Queen Latifah`, because the text does not tell the two apart.
 */
function creditedArtists(credit: string, artists: readonly RecordArtist[] = []): RecordArtist[] {
	return splitCredit(credit, artists).flatMap((part) =>
		artists.filter(({ id, name }) => id === part.id && name === part.text),
	)
}

/**
 * The fields that the form changes. A field that the user left stays out, so a
 * save does not undo an edit of it from a second device. The form shows only the
 * year of the release, so the day on record stays while the year does.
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

	const change: RecordChange = Object.fromEntries(
		names
			.filter((name) => JSON.stringify(after[name]) !== JSON.stringify(before[name]))
			.map((name) => [name, after[name]]),
	)

	if (change.artist === undefined) return change

	// The sort name on record is that of the old credit.
	return {
		...change,
		artistSort: undefined,
		artists: record.artists && creditedArtists(change.artist, record.artists),
	}
}
