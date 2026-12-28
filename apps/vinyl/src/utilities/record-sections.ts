import { formatDateText } from 'ui/server'
import type { VinylRecord } from '../types'
import { FORMATS } from './formats'
import { GRADES } from './grades'
import type { SortKey } from './record-sort'
import { recordYear } from './record-sort'

/** Gives the subtitle that a record is under. */
export type RecordSection = (record: VinylRecord) => string

/**
 * The subtitles of each sort. A text or a price has too many values for one, so
 * those sorts have none.
 */
export const RECORD_SECTIONS: Readonly<Partial<Record<SortKey, RecordSection>>> = {
	// The month is in UTC, because the server does not know the zone of the reader.
	// In that zone, a record from the edge of a month would change its section
	// after hydration, and move each record after it.
	added: ({ createdAt }) =>
		formatDateText(createdAt, { month: 'long', year: 'numeric', timeZone: 'UTC' })?.text ?? '',
	year: (record) => {
		const year = recordYear(record)

		return year === undefined ? 'No year' : `${Math.floor(year / 10)}0s`
	},
	rating: ({ rating }) => {
		if (!rating) return 'Not rated'

		return rating === 1 ? '1 star' : `${rating} stars`
	},
	format: ({ format }) => FORMATS[format ?? 'other'],
	condition: ({ mediaCondition }) => (mediaCondition ? GRADES[mediaCondition] : 'Not graded'),
}
