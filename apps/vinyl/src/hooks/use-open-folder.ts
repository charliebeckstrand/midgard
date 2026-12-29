'use client'

import { useHeldFolders } from '../queries/folders-queries'
import { useCollectionAddress } from './use-collection-address'

/** The id of the folder that the page shows, which a new record goes into, or `undefined` for none. */
export function useOpenFolder(): string | undefined {
	const { folderId } = useCollectionAddress()

	// The address can name a folder that is gone, and Discogs refuses a record for it.
	return useHeldFolders()?.find(({ id }) => id === folderId)?.id
}
