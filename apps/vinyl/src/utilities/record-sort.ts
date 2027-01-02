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
] as const

export type SortKey = (typeof SORT_KEYS)[number]

/** The sort key that a shared page leaves out, because Discogs shows the condition only to its owner. */
export const PRIVATE_KEY = 'condition' satisfies SortKey

export type SortDirection = 'asc' | 'desc'

/** The order of the collection. */
export type RecordSort = { by: SortKey; direction: SortDirection }

/** The order of a new collection, and of one whose sort the user clears: the newest record first. */
export const NEWEST_FIRST: RecordSort = { by: 'added', direction: 'desc' }

/** The grades from the worst to the best, so that a better one is higher. */
const WORST_FIRST = (Object.keys(GRADES) as VinylGrade[]).toReversed()

/** The year of the pressing. */
export function pressingYear({ releasedOn }: Pick<VinylRecord, 'releasedOn'>): number | undefined {
	return releasedOn === undefined ? undefined : Number(releasedOn.slice(0, 4))
}

/** The year when the album came out first, or that of the pressing while the app does not know it. */
export function recordYear(record: VinylRecord): number | undefined {
	return record.albumYear ?? pressingYear(record)
}

/** The values for the sorts other than date added. A record with nothing there gives `undefined`, and is last in each direction. */
const VALUES: Readonly<
	Record<Exclude<SortKey, 'added'>, (record: VinylRecord) => string | number | undefined>
> = {
	title: ({ title }) => title,
	// A list of artists has `The Beatles` under B.
	artist: ({ artist }) => artist.replace(/^the /i, ''),
	year: recordYear,
	label: ({ label }) => label || undefined,
	// A rating of 0 is no rating.
	rating: ({ rating }) => rating || undefined,
	number: ({ catalogNumber }) => catalogNumber || undefined,
	// `10-inch` is a number of inches, so the collator puts it after `7-inch`.
	format: ({ format }) => format,
	condition: ({ mediaCondition }) => mediaCondition && WORST_FIRST.indexOf(mediaCondition),
}

/** One language, so that the server and the browser give the same order. */
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })

/** Compares two records by `key` in `direction`. */
function compareBy(
	key: SortKey,
	direction: SortDirection,
): (one: VinylRecord, other: VinylRecord) => number {
	// The Discogs reader and the add action both use toISOString(). The UTC
	// timestamps sort in time order without the collator for names and numbers.
	if (key === 'added') {
		const earlier = direction === 'asc' ? -1 : 1

		return (one, other) => {
			if (one.createdAt === other.createdAt) return 0

			return one.createdAt < other.createdAt ? earlier : -earlier
		}
	}

	const value = VALUES[key]

	return (one, other) => {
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
