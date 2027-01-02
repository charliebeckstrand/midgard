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

/** Marks the start of each word, so that `red` finds `Red Marble` and not `Splattered`. */
function markWords(folded: string): string {
	return folded.replace(/[\p{L}\p{N}]+/gu, '\n$&')
}

// The query cache replaces changed records. Keep the folded text only as long as its record.
const searchText = new WeakMap<VinylRecord, { fields: string; facts: string; code?: string }>()

/**
 * The records that match what the reader typed. First come those with each word
 * in the title, the artist, or the catalog number, and those whose catalog
 * number starts with the text. After them come those that match only with the
 * words of their label and their note, which has the color of the vinyl.
 */
export function searchRecords(records: readonly VinylRecord[], text: string): VinylRecord[] {
	const folded = fold(text)

	const words = folded.split(/\s+/).filter(Boolean)

	const code = toCode(folded)

	const byFact: VinylRecord[] = []

	const byName = records.filter((record) => {
		let entry = searchText.get(record)

		if (!entry) {
			const { title, artist, catalogNumber, label, color, pressing } = record

			// Keep the number on the first line so the prefix check can reuse the same fold.
			const number = catalogNumber?.replaceAll('\n', ' ')

			entry = {
				fields: fold([number, title, artist].join('\n')),
				// The app knows only some names of colors. The others, such as `Dreamsicle`, are in `pressing`.
				facts: markWords(fold([label, color, pressing].join(' '))),
			}

			searchText.set(record, entry)
		}

		const { fields, facts } = entry

		if (words.every((word) => fields.includes(word))) return true

		if (code && !fields.startsWith('\n')) {
			entry.code ??= toCode(fields.slice(0, fields.indexOf('\n')))

			if (entry.code.startsWith(code)) return true
		}

		if (words.every((word) => fields.includes(word) || facts.includes(markWords(word)))) {
			byFact.push(record)
		}

		return false
	})

	return [...byName, ...byFact]
}
