'use client'

import { useHeldFolders } from '../queries/folders-queries'
import { useHeldRecords } from '../queries/records-queries'
import { artistName } from '../utilities/artist-credit'
import { folderName } from '../utilities/folders'
import { useCollectionAddress } from './use-collection-address'

/**
 * The name of the folder or of the artist whose records the page shows. It is
 * `undefined` for the page with each record, and for a folder or an artist that
 * the collection does not have.
 */
export function usePageName(): string | undefined {
	const { artistId, folderId } = useCollectionAddress()

	const records = useHeldRecords() ?? []

	const folders = useHeldFolders() ?? []

	return artistId === null ? folderName(folderId, folders) : artistName(artistId, records)
}
