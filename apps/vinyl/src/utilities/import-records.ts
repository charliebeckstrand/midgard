import type { CatalogMatch, ImportedRecord, MatchQuery, VinylRecord } from '../types'
import type { FileRecord } from './collection-file'
import { titleKey } from './title-key'

/** The most bytes of the records in one request. The gateway takes 256 kB, and the request has some of its own. */
const MAX_BYTES = 200_000

const encoder = new TextEncoder()

/** The fields of a record of a file, before the catalog tells its part. */
function fileFields({ own, catalog }: FileRecord) {
	return { ...catalog, ...own }
}

/** A record of a file, and what the catalog tells of it. */
export type ImportEntry = { record: FileRecord; match: CatalogMatch | null }

/** What the catalog needs to find a record of a file. */
export function matchQuery(record: FileRecord): MatchQuery {
	const { title, artist, releaseId, discogsId } = fileFields(record)

	return { title, artist, releaseId, discogsId }
}

/** The fields that tell a record from the others. */
type Identity = Pick<VinylRecord, 'title' | 'artist' | 'catalogNumber' | 'releaseId' | 'discogsId'>

/** A record with its names as {@link titleKey} gives them, because each one is compared with many. */
function identify(record: Identity) {
	return {
		...record,
		name: `${titleKey(record.title)}\n${titleKey(record.artist)}`,
		number: titleKey(record.catalogNumber ?? '').replaceAll(' ', ''),
	}
}

/**
 * Whether two records are the same. An id that both have decides it. Else the
 * two have the same title and artist, and no other catalog number.
 */
function isSame(one: ReturnType<typeof identify>, other: ReturnType<typeof identify>): boolean {
	for (const id of ['discogsId', 'releaseId'] as const) {
		if (one[id] !== undefined && other[id] !== undefined) return one[id] === other[id]
	}

	return (
		one.name === other.name &&
		(one.number === other.number || one.number === '' || other.number === '')
	)
}

/** The entries whose record is not in the collection. The second copy of a record is new when the collection has only one. */
export function leaveOutHeld<T extends { record: FileRecord }>(
	entries: readonly T[],
	held: readonly VinylRecord[],
): T[] {
	const left = held.map(identify)

	return entries.filter((entry) => {
		const record = identify(fileFields(entry.record))

		const index = left.findIndex((other) => isSame(other, record))

		if (index === -1) return true

		left.splice(index, 1)

		return false
	})
}

/** A record of a file as the collection adds it: what the user wrote, then what MusicBrainz tells, then what the file tells. */
export function importDraft({ record, match }: ImportEntry): ImportedRecord {
	const { own, catalog } = record

	const written = Object.fromEntries(Object.entries(own).filter(([, value]) => value !== undefined))

	return {
		genres: [],
		tracks: [],
		photos: [],
		rating: 0,
		...catalog,
		...match,
		...written,
	}
}

/** The records in parts that each fit in one request, in their order. */
export function splitImport(records: readonly ImportedRecord[]): ImportedRecord[][] {
	const parts: ImportedRecord[][] = []

	let room = 0

	for (const record of records) {
		const size = encoder.encode(JSON.stringify(record)).length

		if (size > room) {
			parts.push([])

			room = MAX_BYTES
		}

		parts.at(-1)?.push(record)

		room -= size
	}

	return parts
}
