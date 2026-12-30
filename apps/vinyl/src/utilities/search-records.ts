import { foldText } from 'ui/core'
import type { VinylRecord } from '../types'

/**
 * A text for a comparison. The catalog can have the curly apostrophe of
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
function toCode(folded: string): string {
	return folded.replace(/[\s-]/g, '')
}

// The query cache replaces changed records. Keep the folded text only as long as its record.
const searchText = new WeakMap<VinylRecord, { fields: string; code?: string }>()

/**
 * The records that match what the reader typed: each word is in the title, the
 * artist, or the catalog number, or the text is the start of the catalog
 * number. No text matches each record.
 */
export function searchRecords(records: readonly VinylRecord[], text: string): VinylRecord[] {
	const folded = fold(text)

	const words = folded.split(/\s+/).filter(Boolean)

	if (words.length === 0) return records.slice()

	const code = toCode(folded)

	return records.filter((record) => {
		let entry = searchText.get(record)

		if (!entry) {
			const { title, artist, catalogNumber } = record

			// Keep the number on the first line so the prefix check can reuse the same fold.
			const number = catalogNumber?.replaceAll('\n', ' ')

			entry = { fields: fold([number, title, artist].join('\n')) }

			searchText.set(record, entry)
		}

		const { fields } = entry

		if (words.every((word) => fields.includes(word))) return true

		if (!code || fields.startsWith('\n')) return false

		entry.code ??= toCode(fields.slice(0, fields.indexOf('\n')))

		return entry.code.startsWith(code)
	})
}
