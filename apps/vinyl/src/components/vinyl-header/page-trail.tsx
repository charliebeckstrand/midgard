'use client'

import { Trail } from 'shared/trail'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import { usePageName } from '../../hooks/use-page-name'
import { useSharedId } from '../../hooks/use-shared-id'
import { ALL_RECORDS } from '../../utilities/folders'
import { FolderIcon } from '../folder-items'
import { FolderRows } from './folder-rows'

/**
 * The trail of the page: `Collection`, `Collection › Living room` with
 * those of a folder, and `Collection › Radiohead` with those of an artist. The
 * last step has the icon of its row in the menu of the folders, and opens that
 * menu, but the name of an artist does not. A shared page starts with
 * `Record collection`. The trail has the name of a folder or of an artist only once the collection loads.
 */
export function PageTrail() {
	const { artistId, folderId, allHref, showAll } = useCollectionAddress()

	const page = usePageName()

	// The words of a visitor: the records are those of someone else.
	const base = useSharedId() === undefined ? ALL_RECORDS : 'Record collection'

	return (
		<>
			<h1 className="sr-only">{page ?? base}</h1>

			<Trail
				className="text-xl/8"
				steps={
					page === undefined
						? [{ label: base }]
						: [{ label: base, link: { href: allHref, onPick: showAll } }, { label: page }]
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
