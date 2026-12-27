import { foldText } from 'ui/core'
import type { VinylRecord } from '../types'
import { readBarcode } from './catalog-query'

/**
 * A text for a comparison. MusicBrainz writes the curly apostrophe of
 * `Sgt. Pepper’s`, the hyphen of `10‐inch`, and the dots of `…And Justice for
 * All` as their own characters, and a keyboard gives the plain ones.
 */
function fold(text: string): string {
	return foldText(text)
		.replace(/[‘’ʼ′]/g, "'")
		.replace(/[“”″]/g, '"')
		.replace(/[‐-―−]/g, '-')
		.replace(/…/g, '...')
}

/** A catalog number with no space and no hyphen, because each label and each person writes them in another way. */
function toCode(text: string): string {
	return fold(text).replace(/[\s-]/g, '')
}

/** A barcode with no zero at its start: a 12-digit code is the 13-digit one with a zero less. */
function toDigits(barcode: string | undefined | null): string | undefined {
	return barcode?.replace(/^0+/, '')
}

/**
 * The records that match what the reader typed: each word is in the title, the
 * artist, or the catalog number, or the text is the barcode or the start of the
 * catalog number. No text matches each record.
 */
export function searchRecords(records: readonly VinylRecord[], text: string): VinylRecord[] {
	const words = fold(text).split(/\s+/).filter(Boolean)

	const code = toCode(text)

	const digits = toDigits(readBarcode(text))

	return records.filter(({ title, artist, catalogNumber = '', barcode }) => {
		const fields = fold([title, artist, catalogNumber].join('\n'))

		return (
			words.every((word) => fields.includes(word)) ||
			(code !== '' && toCode(catalogNumber).startsWith(code)) ||
			(digits !== undefined && toDigits(barcode) === digits)
		)
	})
}
