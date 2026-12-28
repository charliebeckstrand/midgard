import type { VinylFolder, VinylRecord } from '../types'
import { recordsBy } from './artist-credit'
import { NO_FOLDER, folderName, recordsIn } from './folders'

/** The records that the address asks for, before the filter, and the text of the page when there are none. */
export type CollectionScope = { records: readonly VinylRecord[]; emptyText: string }

/** Finds the records of an artist, those of a folder, or each one. An artist goes before a folder. */
export function scopeRecords(
	{ artistId, folderId }: { artistId: string | null; folderId: string | null },
	records: readonly VinylRecord[],
	folders: readonly VinylFolder[],
): CollectionScope {
	if (artistId !== null) {
		return { records: recordsBy(artistId, records), emptyText: 'No records by this artist.' }
	}

	if (folderId === null) return { records, emptyText: 'No records.' }

	if (folderId === NO_FOLDER) {
		return { records: recordsIn(folderId, records), emptyText: 'Every record is in a folder.' }
	}

	if (folderName(folderId, folders) === undefined) {
		return { records: [], emptyText: 'Folder not found.' }
	}

	return { records: recordsIn(folderId, records), emptyText: 'This folder is empty.' }
}
