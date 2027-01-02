'use client'

import { inPlaceClick } from 'shared/in-place-click'
import { Link } from 'ui/link'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import { useHeldFolders } from '../../queries/folders-queries'
import type { VinylFolder, VinylRecord } from '../../types'
import { RecordFacts } from '../record-view'

/** The name of a folder, as a link to the records in it. */
function FolderLink({ id, name, onFollow }: VinylFolder & { onFollow?: () => void }) {
	const { folderHref, showFolder } = useCollectionAddress()

	return (
		<Link
			href={folderHref(id)}
			onClick={inPlaceClick(() => {
				showFolder(id)

				onFollow?.()
			})}
			className="hover:underline"
		>
			{name}
		</Link>
	)
}

/** Props for {@link RecordCopyFacts}. */
type RecordCopyFactsProps = {
	record: VinylRecord
	/** Fires when the reader goes to the records of the folder, which are on the page. */
	onLeave?: () => void
}

/** The facts of a record of the collection, with its folder. */
export function RecordCopyFacts({ record, onLeave }: RecordCopyFactsProps) {
	const folder = useHeldFolders()?.find(({ id }) => id === record.folderId)

	return (
		<RecordFacts record={record} folder={folder && <FolderLink {...folder} onFollow={onLeave} />} />
	)
}
