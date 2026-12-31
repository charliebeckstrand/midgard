import type { VinylRecord } from '../types'
import { FORMATS } from './formats'
import { GRADES } from './grades'
import { formatGenres } from './pressing-text'
import { recordYear } from './record-sort'

/** What the collection can filter by, in the order of its fields. Each key is a param of the address. */
export const FILTER_KEYS = ['decade', 'genre', 'format', 'condition', 'rating'] as const

export type FilterKey = (typeof FILTER_KEYS)[number]

/**
 * The picks of each key, in the words of the address, such as `1970` for the
 * decade. A record matches a key with one of its picks. A key with no pick is absent.
 */
export type RecordFilter = Partial<Record<FilterKey, readonly string[]>>

/** The name of each pick of the rating. A record with 4 stars is in `4` and in `3`. */
const RATINGS: ReadonlyMap<string, string> = new Map([
	['5', '5 stars'],
	['4', '4 stars and up'],
	['3', '3 stars and up'],
	['0', 'Not rated'],
])

type Filter = {
	label: string
	/** The picks that a record matches. */
	read: (record: VinylRecord) => readonly string[]
	/** The text of a pick, or `undefined` for a word of the address that is not one. */
	toText: (pick: string) => string | undefined
	/** The order of two picks in their list. */
	compare: (one: string, other: string) => number
}

/** The filter of a key whose picks have a fixed list. */
function fromNames(names: ReadonlyMap<string, string>): Pick<Filter, 'toText' | 'compare'> {
	const order = [...names.keys()]

	return {
		toText: (pick) => names.get(pick),
		compare: (one, other) => order.indexOf(one) - order.indexOf(other),
	}
}

export const FILTERS: Readonly<Record<FilterKey, Filter>> = {
	decade: {
		label: 'Decade',
		read: (record) => {
			const year = recordYear(record)

			return year === undefined ? [] : [`${Math.floor(year / 10)}0`]
		},
		toText: (pick) => (/^\d{3}0$/.test(pick) ? `${pick}s` : undefined),
		compare: (one, other) => Number(other) - Number(one),
	},
	genre: {
		label: 'Genre',
		read: ({ genres }) => genres,
		toText: (pick) => formatGenres([pick]) || undefined,
		compare: new Intl.Collator('en').compare,
	},
	format: {
		label: 'Format',
		read: ({ format }) => (format === undefined ? [] : [format]),
		...fromNames(new Map(Object.entries(FORMATS))),
	},
	condition: {
		label: 'Record condition',
		read: ({ mediaCondition }) => (mediaCondition === undefined ? [] : [mediaCondition]),
		...fromNames(new Map(Object.entries(GRADES))),
	},
	rating: {
		label: 'Rating',
		read: ({ rating }) =>
			[...RATINGS.keys()].filter((pick) => (pick === '0' ? rating === 0 : rating >= Number(pick))),
		...fromNames(RATINGS),
	},
}

/** The filter of an address. A word that is no pick stays out, such as a decade of `soon`. */
export function readFilter(params: URLSearchParams): RecordFilter {
	return Object.fromEntries(
		FILTER_KEYS.flatMap((key) => {
			const picks = params.getAll(key).filter((pick) => FILTERS[key].toText(pick) !== undefined)

			return picks.length === 0 ? [] : [[key, picks]]
		}),
	)
}

/** The records that match each key of `filter`. With no picks, the list stays the same. */
export function filterRecords(
	records: readonly VinylRecord[],
	filter: RecordFilter,
): readonly VinylRecord[] {
	const active = FILTER_KEYS.flatMap((key) => {
		const picks = filter[key]

		return picks?.length ? [{ read: FILTERS[key].read, picks }] : []
	})

	if (active.length === 0) return records

	return records.filter((record) =>
		active.every(({ read, picks }) => read(record).some((pick) => picks.includes(pick))),
	)
}

/** The picks that a key can offer, in order: those that match a record, and those of the filter. */
export function listPicks(
	key: FilterKey,
	records: readonly VinylRecord[],
	filter: RecordFilter,
): string[] {
	const { read, compare } = FILTERS[key]

	const picks = new Set<string>()

	for (const record of records) {
		for (const pick of read(record)) picks.add(pick)
	}

	for (const pick of filter[key] ?? []) picks.add(pick)

	return [...picks].sort(compare)
}
