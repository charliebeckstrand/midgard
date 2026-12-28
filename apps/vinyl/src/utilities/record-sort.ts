import type { VinylGrade, VinylRecord } from '../types'
import { GRADES } from './grades'

/** What the collection can sort by. */
export const SORT_KEYS = [
	'added',
	'title',
	'artist',
	'year',
	'label',
	'rating',
	'number',
	'format',
	'condition',
	'paid',
] as const

export type SortKey = (typeof SORT_KEYS)[number]

/** The sort key, and the column of the Grid, that a shared page leaves out, because Mimir does not tell what the owner paid. */
export const PRIVATE_KEY = 'paid' satisfies SortKey

export type SortDirection = 'asc' | 'desc'

/** The order of the collection. */
export type RecordSort = { by: SortKey; direction: SortDirection }

/** The order of a new collection, and of one whose sort the user clears: the newest record first. */
export const NEWEST_FIRST: RecordSort = { by: 'added', direction: 'desc' }

/** The grades from the worst to the best, so that a better one is higher. */
const WORST_FIRST = (Object.keys(GRADES) as VinylGrade[]).toReversed()

/** The year of the first release of the album, or the year of the pressing when the album has none. */
export function recordYear({ year, releasedOn }: VinylRecord): number | undefined {
	return year ?? (releasedOn === undefined ? undefined : Number(releasedOn.slice(0, 4)))
}

/** What a record has for each key. A record with nothing there gives `undefined`, and is last in each direction. */
const VALUES: Readonly<Record<SortKey, (record: VinylRecord) => string | number | undefined>> = {
	added: ({ createdAt }) => createdAt,
	title: ({ title }) => title,
	artist: ({ artist, artistSort }) => artistSort || artist,
	year: recordYear,
	label: ({ label }) => label || undefined,
	// A rating of 0 is no rating.
	rating: ({ rating }) => rating || undefined,
	number: ({ catalogNumber }) => catalogNumber || undefined,
	// `10-inch` is a number of inches, so the collator puts it after `7-inch`.
	format: ({ format }) => (format === 'other' ? undefined : format),
	condition: ({ mediaCondition }) => mediaCondition && WORST_FIRST.indexOf(mediaCondition),
	// The amount alone, because the app has no rate between two currencies.
	paid: ({ price }) => price?.amount,
}

/** One language, so that the server and the browser give the same order. */
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })

/** Compares two records by `key` in `direction`. */
function compareBy(key: SortKey, direction: SortDirection) {
	const value = VALUES[key]

	return (one: VinylRecord, other: VinylRecord): number => {
		const [a, b] = [value(one), value(other)]

		if (a === undefined || b === undefined) return Number(a === undefined) - Number(b === undefined)

		const order =
			typeof a === 'number' && typeof b === 'number'
				? a - b
				: collator.compare(String(a), String(b))

		return direction === 'asc' ? order : -order
	}
}

const byArtist = compareBy('artist', 'asc')

const byTitle = compareBy('title', 'asc')

/** The records in the order of `sort`. Records that are equal there are by artist, and then by title. */
export function sortRecords(
	records: readonly VinylRecord[],
	{ by, direction }: RecordSort,
): VinylRecord[] {
	const first = compareBy(by, direction)

	return records.toSorted(
		(one, other) => first(one, other) || byArtist(one, other) || byTitle(one, other),
	)
}
