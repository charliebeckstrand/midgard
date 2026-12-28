'use client'

import { useCollectionAddress } from '../../hooks/use-collection-address'
import { useHeldFolders } from '../../queries/folders-queries'
import { useHeldRecords } from '../../queries/records-queries'
import { artistName } from '../../utilities/artist-credit'
import { ALL_RECORDS, folderName } from '../../utilities/folders'
import { FolderIcon } from '../folder-items'
import { Trail } from '../trail'
import { FolderRows } from './folder-rows'

/**
 * The trail of the page: `All records`, `All records › Living room` with
 * those of a folder, and `All records › Radiohead` with those of an artist. The
 * last step has the icon of its row in the menu of the folders, and opens that
 * menu, but the name of an artist does not. The trail has the name of a folder or of an artist only once the collection loads.
 */
export function PageTrail() {
	const { artistId, folderId, showAll } = useCollectionAddress()

	const records = useHeldRecords() ?? []

	const folders = useHeldFolders() ?? []

	const page = artistId === null ? folderName(folderId, folders) : artistName(artistId, records)

	return (
		<>
			<h1 className="sr-only">{page ?? ALL_RECORDS}</h1>

			<Trail
				className="text-xl/8"
				steps={
					page === undefined
						? [{ label: ALL_RECORDS }]
						: [{ label: ALL_RECORDS, link: { href: '/', onPick: showAll } }, { label: page }]
				}
				menu={
					artistId === null
						? {
								title: 'Folders',
								icon: <FolderIcon folderId={page === undefined ? null : folderId} />,
								rows: <FolderRows />,
							}
						: undefined
				}
			/>
		</>
	)
}
