import { Folder, FolderX, Library } from 'lucide-react'
import { Icon } from 'ui/icon'
import { NO_FOLDER } from '../../utilities/folders'

/** The icon of a folder, of the records in none with `NO_FOLDER`, or of all records with `null`. */
export function FolderIcon({ folderId }: { folderId: string | null }) {
	if (folderId === null) return <Icon icon={<Library />} />

	return <Icon icon={folderId === NO_FOLDER ? <FolderX /> : <Folder />} />
}
