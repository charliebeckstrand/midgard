'use client'

import { Trail } from 'shared/trail'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import { usePageName } from '../../hooks/use-page-name'
import { useHeldFolders } from '../../queries/folders-queries'
import { useHeldRecords } from '../../queries/records-queries'
import { scopeRecords } from '../../utilities/collection-scope'
import { ALL_RECORDS } from '../../utilities/folders'
import { filterRecords } from '../../utilities/record-filter'
import { FolderIcon } from '../folder-items'
import { FolderRows } from './folder-rows'

/**
 * How many records the page shows, with its filter. A page with no name has the
 * title of the whole collection, so it has the count of the whole collection
 * too. It is `undefined` until the records load.
 */
function useShownCount(page: string | undefined): number | undefined {
	const { filter, ...address } = useCollectionAddress()

	const records = useHeldRecords()

	const folders = useHeldFolders() ?? []

	if (!records) return undefined

	const scope = page === undefined ? records : scopeRecords(address, records, folders).records

	return filterRecords(scope, filter).length
}

/**
 * The trail of the page: `Collection (7)`, `Collection › Living room (3)` with
 * those of a folder, and `Collection › Radiohead (2)` with those of an artist.
 * The last step has the icon of its row in the menu of the folders, and opens
 * that menu, but the name of an artist does not. A shared page has the same trail.
 */
export function PageTrail() {
	const { artistId, folderId, allHref, showAll } = useCollectionAddress()

	const page = usePageName()

	const count = useShownCount(page)

	return (
		<>
			<h1 className="sr-only">{page ?? ALL_RECORDS}</h1>

			<Trail
				className="text-xl/8"
				steps={
					page === undefined
						? [{ label: ALL_RECORDS, count }]
						: [
								{ label: ALL_RECORDS, link: { href: allHref, onPick: showAll } },
								{ label: page, count },
							]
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
