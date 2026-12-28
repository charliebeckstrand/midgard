import type { VinylRecord } from '../types'

/** The name of each size of a record, the largest one first. */
export const FORMATS: Readonly<Record<NonNullable<VinylRecord['format']>, string>> = {
	'12-inch': '12-inch',
	'10-inch': '10-inch',
	'7-inch': '7-inch',
	other: 'Other',
}
