import { foldText } from 'ui/core'
import type { VinylRecord } from '../types'
import { readBarcode } from './catalog-query'

/** A catalog number with no space and no hyphen, because each label and each person writes them in another way. */
function toCode(text: string): string {
	return foldText(text).replace(/[\s-]/g, '')
}

/** A barcode with no zero at its start: a 12-digit code is the 13-digit one with a zero less. */
function toDigits(barcode: string | undefined | null): string | undefined {
	return barcode?.replace(/^0+/, '')
}

/**
 * The records that match what the reader typed, by the rule of the search of the
 * catalog: each word is in the title, the artist, or the catalog number, or the
 * whole text is the catalog number or the barcode. No text matches each record.
 */
export function searchRecords(records: readonly VinylRecord[], text: string): VinylRecord[] {
	const words = foldText(text).split(/\s+/).filter(Boolean)

	const code = toCode(text)

	const digits = toDigits(readBarcode(text))

	return records.filter(({ title, artist, catalogNumber = '', barcode }) => {
		const fields = foldText([title, artist, catalogNumber].join('\n'))

		return (
			words.every((word) => fields.includes(word)) ||
			(code !== '' && toCode(catalogNumber).includes(code)) ||
			(digits !== undefined && toDigits(barcode) === digits)
		)
	})
}
