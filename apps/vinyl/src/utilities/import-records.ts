import type { CatalogMatch, ImportedRecord, MatchQuery, VinylRecord } from '../types'
import { creditedArtists } from './artist-credit'
import type { FileRecord } from './collection-file'
import { emptyRecord } from './empty-record'
import { titleKey } from './title-key'

/** The most bytes of the records in one request. The gateway takes 256 kB, and the request has some of its own. */
const MAX_BYTES = 200_000

const encoder = new TextEncoder()

/** A record of a file, and what the catalog tells of it. */
export type ImportEntry = { record: FileRecord; match: CatalogMatch | null }

/**
 * A record of a file as the collection adds it: what the user writes, then what
 * MusicBrainz tells, then what the file tells. The user can have changed the
 * credit, and then only the artists that it still names have a link, as after an edit.
 */
export function importDraft({ record: { own, catalog }, match }: ImportEntry): ImportedRecord {
	const draft = {
		...emptyRecord(),
		...catalog,
		...match,
		...own,
	}

	if (match?.artist === undefined || match.artist === draft.artist) return draft

	return {
		...draft,
		artistSort: undefined,
		artists: creditedArtists(draft.artist, match.artists),
	}
}

/** What the catalog needs to find a record of a file. */
export function matchQuery(record: FileRecord): MatchQuery {
	const { title, artist, releaseId, discogsId } = importDraft({ record, match: null })

	return { title, artist, releaseId, discogsId }
}

/** The fields that tell a record from the others. */
type Identity = Pick<VinylRecord, 'title' | 'artist' | 'releaseId' | 'discogsId'> &
	Partial<Pick<VinylRecord, 'catalogNumber'>>

/** A record with its names as {@link titleKey} gives them, because each one is compared with many. */
function identify(record: Identity) {
	return {
		...record,
		name: `${titleKey(record.title)}\n${titleKey(record.artist)}`,
		number: titleKey(record.catalogNumber ?? '').replaceAll(' ', ''),
	}
}

type Identified = ReturnType<typeof identify>

/** Whether two records are the same by the first id that both have, or `undefined` when they have none. */
function compareIds(one: Identified, other: Identified): boolean | undefined {
	for (const id of ['discogsId', 'releaseId'] as const) {
		if (one[id] !== undefined && other[id] !== undefined) return one[id] === other[id]
	}

	return undefined
}

/** Whether two records with no common id have the same title and artist. */
function compareNames(one: Identified, other: Identified): boolean {
	return compareIds(one, other) === undefined && one.name === other.name
}

/** What tells that two records are the same, the surest first. A catalog number that one of the two does not have can be any number. */
const RULES: ((one: Identified, other: Identified) => boolean | undefined)[] = [
	compareIds,
	(one, other) => compareNames(one, other) && one.number === other.number,
	(one, other) => compareNames(one, other) && (one.number === '' || other.number === ''),
]

/**
 * The entries that have no pair in `held`. Each held record pairs with one entry.
 * A rule sees each entry before the next rule starts, so that a record does not
 * take the pair of a surer one.
 */
function leaveOutPairs<T extends Identified>(
	entries: readonly T[],
	held: readonly VinylRecord[],
	rules = RULES,
): T[] {
	const left = held.map(identify)

	let alone = [...entries]

	for (const isSame of rules) {
		alone = alone.filter((entry) => {
			const index = left.findIndex((record) => isSame(record, entry))

			if (index === -1) return true

			left.splice(index, 1)

			return false
		})
	}

	return alone
}

/** The records that the catalog looks for: those that no id of the file finds in the collection. A name alone can be that of another pressing. */
export function leaveOutKnown(
	records: readonly FileRecord[],
	held: readonly VinylRecord[],
): FileRecord[] {
	const entries = records.map((record) => ({ record, ...identify(matchQuery(record)) }))

	return leaveOutPairs(entries, held, [compareIds]).map(({ record }) => record)
}

/**
 * The entries whose record is not in the collection. `entries` has each record
 * of the file, also those that the collection has. Thus the second copy of a
 * record is new when the collection has only one.
 */
export function leaveOutHeld(
	entries: readonly ImportEntry[],
	held: readonly VinylRecord[],
): ImportEntry[] {
	const all = entries.map((entry) => ({ entry, ...identify(importDraft(entry)) }))

	return leaveOutPairs(all, held).map(({ entry }) => entry)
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
