import type { VinylFolder, VinylRecord } from '../types'

/** The word of the address for the records in no folder. Discogs gives each folder a number, so no folder has it. */
export const NO_FOLDER = 'none'

/** The name of the page with each record, whatever its folder. */
export const ALL_RECORDS = 'Collection'

/** The folders by name. Discogs keeps no order of the user. */
export function sortFolders(folders: readonly VinylFolder[]): VinylFolder[] {
	return folders.toSorted((one, other) =>
		one.name.localeCompare(other.name, 'en', { numeric: true, sensitivity: 'base' }),
	)
}

/** The records of a folder, or with {@link NO_FOLDER} those in no folder. */
export function recordsIn(folderId: string, records: readonly VinylRecord[]): VinylRecord[] {
	return records.filter((record) => (record.folderId ?? NO_FOLDER) === folderId)
}

/** The name of a folder, or `undefined` when the user has no such folder. */
export function folderName(
	folderId: string | null | undefined,
	folders: readonly VinylFolder[],
): string | undefined {
	if (folderId === NO_FOLDER) return 'No folder'

	return folders.find(({ id }) => id === folderId)?.name
}
