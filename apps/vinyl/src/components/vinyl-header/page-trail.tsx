'use client'

import { useCollectionAddress } from '../../hooks/use-collection-address'
import { useHeldFolders } from '../../queries/folders-queries'
import { useHeldRecords } from '../../queries/records-queries'
import { artistName } from '../../utilities/artist-credit'
import { folderName } from '../../utilities/folders'
import { Trail } from '../trail'
import { FolderRows } from './folder-rows'

/**
 * The trail of the page: `Vinyl` with each record, `Vinyl › Living room` with
 * those of a folder, and `Vinyl › Radiohead` with those of an artist. The last
 * step opens the menu of the folders, but the name of an artist does not. The
 * trail has the name of a folder or of an artist only once the collection loads.
 */
export function PageTrail() {
	const { artistId, folderId, showAll } = useCollectionAddress()

	const records = useHeldRecords() ?? []

	const folders = useHeldFolders() ?? []

	const page = artistId === null ? folderName(folderId, folders) : artistName(artistId, records)

	return (
		<>
			<h1 className="sr-only">{page ?? 'Vinyl'}</h1>

			<Trail
				className="text-xl/8"
				steps={
					page === undefined
						? [{ label: 'Vinyl' }]
						: [{ label: 'Vinyl', link: { href: '/', onPick: showAll } }, { label: page }]
				}
				menu={artistId === null ? { title: 'Folders', rows: <FolderRows /> } : undefined}
			/>
		</>
	)
}
