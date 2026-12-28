'use client'

import { useMemo } from 'react'
import { useDateFormat } from 'ui/providers/locale'
import { formatDateText } from 'ui/server'
import type { VinylRecord } from '../types'
import { FORMATS } from '../utilities/formats'
import { GRADES } from '../utilities/grades'
import type { SortKey } from '../utilities/record-sort'
import { recordYear } from '../utilities/record-sort'

/** Gives the subtitle that a record is under. */
export type RecordSection = (record: VinylRecord) => string

const MONTH = { month: 'long', year: 'numeric' } satisfies Intl.DateTimeFormatOptions

/** The subtitles that need no zone. A text or a price has too many values for one, so those sorts are not here. */
const SECTIONS: Readonly<Partial<Record<SortKey, RecordSection>>> = {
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

/**
 * The subtitles of a sort, or `undefined` for a sort with none. The function
 * stays the same one between renders, as the Grid needs it.
 *
 * The month of a record is in the zone of the reader, as its date in the list
 * is. The server does not know that zone, so the first paint has the month in
 * UTC, and only a record from the edge of a month can move after it.
 */
export function useRecordSection(by: SortKey): RecordSection | undefined {
	const month = useDateFormat(MONTH)

	return useMemo(() => {
		if (by !== 'added') return SECTIONS[by]

		return ({ createdAt }) =>
			month?.format(new Date(createdAt)) ??
			formatDateText(createdAt, { ...MONTH, timeZone: 'UTC' })?.text ??
			''
	}, [by, month])
}
