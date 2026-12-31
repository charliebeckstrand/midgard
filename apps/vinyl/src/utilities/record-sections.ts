import { formatDateText } from 'ui/server'
import type { VinylRecord } from '../types'
import { FORMATS } from './formats'
import { GRADES } from './grades'
import type { SortKey } from './record-sort'
import { recordYear } from './record-sort'

/** Gives the subtitle that a record is under. */
export type RecordSection = (record: VinylRecord) => string

// The wall and list compare each record with the one before it. Only the
// year changes the heading, so keep one text per UTC year.
const addedYears = new Map<number, string>()

/**
 * The subtitles of each sort. A text has too many values for one, so
 * those sorts have none.
 */
export const RECORD_SECTIONS: Readonly<Partial<Record<SortKey, RecordSection>>> = {
	// The year is in UTC, because the server does not know the zone of the reader.
	// In that zone, a record from the edge of a year would change its section
	// after hydration, and move each record after it.
	added: ({ createdAt }) => {
		const date = new Date(createdAt)
		const year = date.getUTCFullYear()

		if (Number.isNaN(year)) return ''

		const saved = addedYears.get(year)

		if (saved !== undefined) return saved

		const text = formatDateText(date, { year: 'numeric', timeZone: 'UTC' })?.text ?? ''

		addedYears.set(year, text)

		return text
	},
	year: (record) => {
		const year = recordYear(record)

		return year === undefined ? 'No year' : `${Math.floor(year / 10)}0s`
	},
	rating: ({ rating }) => {
		if (!rating) return 'Not rated'

		return rating === 1 ? '1 star' : `${rating} stars`
	},
	format: ({ format }) => (format ? FORMATS[format] : 'Other'),
	condition: ({ mediaCondition }) => (mediaCondition ? GRADES[mediaCondition] : 'Not graded'),
}
