import type { VinylRecord } from '../types'
import { FORMATS } from './formats'
import { GRADES } from './grades'
import type { SortKey } from './record-sort'
import { recordYear } from './record-sort'

/** Gives the subtitle that a record is under. */
export type RecordSection = (record: VinylRecord) => string

/**
 * The subtitles of each sort. A text has too many values for one, so
 * those sorts have none. The date added has none too: its records are one list.
 */
export const RECORD_SECTIONS: Readonly<Partial<Record<SortKey, RecordSection>>> = {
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
