import type { ImportedRecord, VinylGrade, VinylRecord } from '../types'
import { parseCsv } from './csv'
import { FORMATS } from './formats'
import { GRADES } from './grades'

/** What a row of a file tells of its record. */
type RowRecord = {
	/** The fields that the user writes, such as the condition. The catalog changes none, also not one that is empty, because the user can have cleared it. */
	own: Partial<ImportedRecord>
	/** The ids of the record, and the fields that come from another catalog. What MusicBrainz tells of the record replaces them. */
	catalog: Partial<ImportedRecord> & Pick<ImportedRecord, 'title' | 'artist'>
	/** The name of its folder, if it is in one. */
	folder?: string
}

/** One record of a file. */
export type FileRecord = RowRecord & {
	/** The place of its row in the file. */
	row: number
}

/** What a file holds. */
export type CollectionFile = {
	/** Its vinyl records, in their order. */
	records: FileRecord[]
	/** How many of its records are not on vinyl. A Discogs collection can hold a CD. */
	others: number
}

/** The field of a row under a title, or `undefined` for an empty one. */
type Cell = (title: string) => string | undefined

/** The most characters of a text that Mimir stores. This limit and the next ones are those of its model, and it refuses a whole import for one field over a limit. */
const MAX_TEXT = 2000

const MAX_FOLDER_NAME = 100

const MAX_DISCS = 200

const MAX_DISCOGS_ID = 2 ** 31 - 1

const MAX_PRICE = 1_000_000

/** A mark that a spreadsheet needs before a text that is like a formula. The export writes it. */
const FORMULA_MARK = /^'(?=[=@+-])/

/** The id of a release in MusicBrainz. */
const RELEASE_ID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** A date with a year, and with a month and a day where they are known. */
const RELEASE_DATE = /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/

/** The time of a Discogs file, such as `2021-03-14 08:12:45`. It names no zone. */
const DISCOGS_TIME = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/

/** The code of a grade in a Discogs file, such as `NM` in `Near Mint (NM or M-)`. */
const DISCOGS_GRADE = /\(([A-Z]+\+?)/

/** The number that Discogs gives an artist whose name another artist has, and its mark for a name as the sleeve writes it. */
const DISCOGS_NAME_MARKS = / \(\d+\)|\*/g

/** The folder of a Discogs record that the user put in none. */
const DISCOGS_NO_FOLDER = 'Uncategorized'

/**
 * The first word of a vinyl disc in the format of a Discogs file, such as `2xLP`
 * or `7"`, with the number of the discs. Discogs sets a lathe cut and a flexi
 * disc apart from vinyl, but a person keeps them with the other records.
 */
const DISCOGS_DISC = /^(?:(\d+)x)?(LP|Vinyl|Lathe|Flexi|\d+")$/

/** The size of a disc in inches, which stands in any place of its format, such as `LP, 10", Album`. */
const DISCOGS_INCHES = /^\d+"$/

/** The sizes of a Discogs file, by the names of Discogs. */
const DISCOGS_SIZES: Record<string, VinylRecord['format']> = {
	'12"': '12-inch',
	'10"': '10-inch',
	'7"': '7-inch',
}

/** The fields of a Discogs record that each user has. A user can add others, with names of their own. */
const DISCOGS_OWN_FIELDS = [
	'Collection Media Condition',
	'Collection Sleeve Condition',
	'Collection Notes',
]

/** `value` as a number from `min` to `max`, or `undefined` for another text. */
function toNumber(value: string | undefined, min: number, max: number): number | undefined {
	const number = Number(value ?? Number.NaN)

	return number >= min && number <= max ? number : undefined
}

function toWhole(value: string | undefined, min: number, max: number): number | undefined {
	const number = toNumber(value, min, max)

	return Number.isInteger(number) ? number : undefined
}

/** The stars of a record, in half steps. No rating is 0. */
function toRating(value: string | undefined): number {
	const rating = toNumber(value, 0, 5) ?? 0

	return Number.isInteger(rating * 2) ? rating : 0
}

/** The time when the user added a record, in UTC. */
function toTime(value = ''): string | undefined {
	const time = Date.parse(DISCOGS_TIME.test(value) ? `${value.replace(' ', 'T')}Z` : value)

	return time >= 0 ? new Date(time).toISOString() : undefined
}

function toMatch(value: string | undefined, pattern: RegExp): string | undefined {
	return value !== undefined && pattern.test(value) ? value : undefined
}

/** The key of a name in `names`, such as `NM` for `Near mint`. */
function findKey<K extends string>(names: Readonly<Record<K, string>>, name: string | undefined) {
	return (Object.keys(names) as K[]).find((key) => names[key] === name)
}

/** Each part of a list once. Discogs repeats the label and the number for each disc of a release. */
function toList(value: string | undefined): string | undefined {
	return value && [...new Set(value.split(', '))].join(', ')
}

function toDiscogsGrade(value = ''): VinylGrade | undefined {
	const code = DISCOGS_GRADE.exec(value)?.[1] ?? ''

	return Object.hasOwn(GRADES, code) ? (code as VinylGrade) : undefined
}

/** The vinyl discs in the format of a Discogs file, such as `2xLP, Album + CD`. The first word of each part tells what it is. */
function readDiscogsDiscs(format: string) {
	return format.split('+').flatMap((part) => {
		const [first = '', ...words] = part.split(',').map((word) => word.trim())

		const [, count = 1, kind = ''] = DISCOGS_DISC.exec(first) ?? []

		if (kind === '') return []

		const inches = [kind, ...words].find((word) => DISCOGS_INCHES.test(word))

		const size = kind === 'LP' ? '12-inch' : undefined

		return {
			count: Number(count),
			size: inches === undefined ? size : (DISCOGS_SIZES[inches] ?? 'other'),
		}
	})
}

/** The notes of a Discogs record, and a line for each field that the user added. */
function readDiscogsNotes(cell: Cell, titles: readonly string[]): string | undefined {
	const added = titles.filter(
		(title) => title.startsWith('Collection ') && !DISCOGS_OWN_FIELDS.includes(title),
	)

	const lines = added.flatMap((title) => {
		const value = cell(title)

		return value ? `${title.replace('Collection ', '')}: ${value}` : []
	})

	const notes = [cell('Collection Notes'), ...lines].filter(Boolean).join('\n')

	return notes.slice(0, MAX_TEXT) || undefined
}

/** A record of the collection file of Discogs, or `null` for one that is not on vinyl. */
function readDiscogsRecord(cell: Cell, titles: readonly string[]): RowRecord | null | undefined {
	const title = cell('Title')

	const artist = cell('Artist')?.replace(DISCOGS_NAME_MARKS, '')

	if (title === undefined || !artist) return undefined

	const format = cell('Format')

	const discs = readDiscogsDiscs(format ?? '')

	if (format !== undefined && discs.length === 0) return null

	const folder = cell('CollectionFolder')

	return {
		own: {
			rating: toRating(cell('Rating')),
			mediaCondition: toDiscogsGrade(cell('Collection Media Condition')),
			sleeveCondition: toDiscogsGrade(cell('Collection Sleeve Condition')),
			notes: readDiscogsNotes(cell, titles),
			createdAt: toTime(cell('Date Added')),
		},
		catalog: {
			title,
			discogsId: toWhole(cell('release_id'), 1, MAX_DISCOGS_ID),
			// The name that MusicBrainz gives the artist of a compilation.
			artist: artist === 'Various' ? 'Various Artists' : artist,
			label: toList(cell('Label')),
			catalogNumber: toList(cell('Catalog#')),
			releasedOn: toMatch(cell('Released'), RELEASE_DATE),
			format: discs[0]?.size,
			discs: toWhole(String(discs.reduce((sum, { count }) => sum + count, 0)), 1, MAX_DISCS),
		},
		folder: folder === DISCOGS_NO_FOLDER ? undefined : folder,
	}
}

/** The price that an exported file has in two columns. */
function readPrice(cell: Cell): ImportedRecord['price'] {
	const amount = toNumber(cell('Price'), 0, MAX_PRICE)

	const currency = toMatch(cell('Currency'), /^[A-Z]{3}$/)

	return amount === undefined || currency === undefined ? undefined : { amount, currency }
}

/** The genres of an exported file. The export starts the list with a capital, and the catalog has none. */
function readGenres(list = ''): string[] {
	return `${list.charAt(0).toLowerCase()}${list.slice(1)}`.split(', ').filter(Boolean)
}

/**
 * A record of a file that this app exported (see `exportColumns`). The file is a
 * copy of the collection, so each field that it has is as the user left it. Its
 * country is a name, and MusicBrainz tells the code again with the release.
 */
function readExportedRecord(cell: Cell): RowRecord | undefined {
	const title = cell('Title')

	const artist = cell('Artist')

	if (title === undefined || artist === undefined) return undefined

	return {
		own: {
			title,
			artist,
			year: toWhole(cell('Year'), 1800, 2100),
			releasedOn: toMatch(cell('Released'), RELEASE_DATE),
			label: cell('Label'),
			catalogNumber: cell('Number'),
			barcode: cell('Barcode'),
			format: findKey(FORMATS, cell('Format')),
			discs: toWhole(cell('Discs'), 1, MAX_DISCS),
			color: cell('Color'),
			pressing: cell('Note'),
			genres: readGenres(cell('Genres')),
			mediaCondition: findKey(GRADES, cell('Record condition')),
			sleeveCondition: findKey(GRADES, cell('Sleeve condition')),
			purchasedOn: toMatch(cell('Purchased'), DAY),
			price: readPrice(cell),
			store: cell('Store'),
			rating: toRating(cell('Rating')),
			notes: cell('Your notes'),
			createdAt: toTime(cell('Date added')),
		},
		catalog: {
			title,
			artist,
			releaseId: toMatch(cell('MusicBrainz release'), RELEASE_ID),
			discogsId: toWhole(cell('Discogs release'), 1, MAX_DISCOGS_ID),
		},
		folder: cell('Folder'),
	}
}

/** The reader of a row, by the titles of its file. A list of wants of Discogs has no folder, so it is not a collection. */
function findReader(titles: readonly string[]) {
	if (titles.includes('release_id') && titles.includes('CollectionFolder')) return readDiscogsRecord

	return titles.includes('MusicBrainz release') ? readExportedRecord : undefined
}

/**
 * Reads a collection from a CSV file: the one that Discogs exports, or the one
 * that this app does. A field that Mimir does not take is left out, and so is a
 * row with no title or no artist.
 *
 * @returns The records, or `undefined` for a file that is not a collection.
 */
export function readCollectionFile(text: string): CollectionFile | undefined {
	const [titles, ...rows] = parseCsv(text) ?? []

	const readRecord = titles && findReader(titles)

	if (titles === undefined || readRecord === undefined) return undefined

	const read = rows.map((cells, row) => {
		const cell: Cell = (title) =>
			cells[titles.indexOf(title)]?.replace(FORMULA_MARK, '').trim().slice(0, MAX_TEXT) || undefined

		const record = readRecord(cell, titles)

		return record && { ...record, folder: record.folder?.slice(0, MAX_FOLDER_NAME).trim(), row }
	})

	return {
		records: read.flatMap((record) => record ?? []),
		others: read.filter((record) => record === null).length,
	}
}
