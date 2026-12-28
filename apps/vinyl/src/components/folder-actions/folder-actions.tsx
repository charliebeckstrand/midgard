'use client'

import type { ReactNode } from 'react'
import { useState } from 'react'
import { Button } from 'ui/button'
import { createContext } from 'ui/core'
import { useToast } from 'ui/toast'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import {
	useHeldFolders,
	useMoveRecords,
	useRemoveFolder,
	useRestoreFolder,
} from '../../queries/folders-queries'
import { useHeldRecords } from '../../queries/records-queries'
import type { VinylFolder, VinylRecord } from '../../types'
import { NO_FOLDER, folderName, recordsIn } from '../../utilities/folders'
import { ManageDialog } from './manage-dialog'
import type { FolderNaming } from './name-dialog'
import { NameDialog } from './name-dialog'

/** What the menus of the page do with folders. */
export type FolderActions = {
	/** Asks for the name of a new folder, and then shows the folder. */
	addFolder: () => void
	/** Opens the list of the folders. */
	manageFolders: () => void
	/** Moves a record to a folder, or with `NO_FOLDER` out of its folder. */
	moveRecord: (record: VinylRecord, folderId: string) => void
	/** Asks for the name of a new folder, and moves a record into it. */
	moveToNewFolder: (record: VinylRecord) => void
}

const [FolderActionsContext, useFolderActions] = createContext<FolderActions>('FolderActions', {
	error: 'useFolderActions must be used within <FolderActionsProvider>',
})

export { useFolderActions }

/** How long the toast of a move stays, in milliseconds. The menu of the record can undo the move too, so Undo can have a time limit. */
const MOVED_TIME = 8000

/** What is left after a folder goes, or nothing for a folder with no record. */
function keptText(count: number): string | undefined {
	if (count === 0) return undefined

	return count === 1
		? 'Its record is still in your collection.'
		: `Its ${count} records are still in your collection.`
}

/**
 * The dialogs and the toasts of the folders. The title of the page and the
 * drawer of a record both open them, so they live above the two, and a toast
 * can undo its change after the menu that made it is gone.
 */
export function FolderActionsProvider({ children }: { children: ReactNode }) {
	const [managing, setManaging] = useState(false)

	const [naming, setNaming] = useState<FolderNaming>()

	const { folderId: openId, showFolder, showAll } = useCollectionAddress()

	const folders = useHeldFolders() ?? []

	const records = useHeldRecords() ?? []

	const { mutateAsync: move } = useMoveRecords()

	const { mutateAsync: remove } = useRemoveFolder()

	const { mutate: restore } = useRestoreFolder()

	const { toast, dismiss } = useToast()

	/** Shows a change with a button that takes it back. */
	const showUndo = (
		{ onUndo, ...text }: { title: string; description?: string; onUndo: () => void },
		options: { id?: string; duration?: number } = {},
	) => {
		const id = toast({
			severity: 'neutral',
			...text,
			...options,
			actions: (
				<Button
					onClick={() => {
						dismiss(id)

						onUndo()
					}}
				>
					Undo
				</Button>
			),
		})
	}

	// The app shows the error of each change that fails, so nothing else reads it.
	const sendMove = (id: string, folderId: string) =>
		move({ ids: [id], folderId: folderId === NO_FOLDER ? null : folderId }).then(
			() => true,
			() => false,
		)

	/** Tells where a record went. `record` is the record before the move. */
	const showMoved = ({ id, folderId = NO_FOLDER }: VinylRecord, title: string) =>
		showUndo(
			{ title, onUndo: () => void sendMove(id, folderId) },
			{ id: 'moved', duration: MOVED_TIME },
		)

	const moveRecord = async (record: VinylRecord, folderId: string) => {
		if (!(await sendMove(record.id, folderId))) return

		showMoved(
			record,
			folderId === NO_FOLDER
				? 'Taken out of its folder'
				: `Moved to ${folderName(folderId, folders)}`,
		)
	}

	const deleteFolder = async (folder: VinylFolder) => {
		const recordIds = recordsIn(folder.id, records).map(({ id }) => id)

		const index = folders.findIndex(({ id }) => id === folder.id)

		const removed = await remove(folder).then(
			() => true,
			() => false,
		)

		if (!removed) return

		if (openId === folder.id) showAll()

		showUndo({
			title: `${folder.name} deleted`,
			description: keptText(recordIds.length),
			onUndo: () => restore({ name: folder.name, index, recordIds }),
		})
	}

	return (
		<FolderActionsContext
			value={{
				addFolder: () => setNaming({ recordIds: [], onAdded: ({ id }) => showFolder(id) }),
				manageFolders: () => setManaging(true),
				moveRecord: (record, folderId) => void moveRecord(record, folderId),
				moveToNewFolder: (record) =>
					setNaming({
						recordIds: [record.id],
						onAdded: ({ name }) => showMoved(record, `Moved to ${name}`),
					}),
			}}
		>
			{children}

			<ManageDialog
				open={managing}
				onClose={() => setManaging(false)}
				onAdd={() => setNaming({ recordIds: [], onAdded: () => {} })}
				onRename={(folder) => setNaming({ folder })}
				onDelete={(folder) => void deleteFolder(folder)}
			/>

			<NameDialog naming={naming} onClose={() => setNaming(undefined)} />
		</FolderActionsContext>
	)
}
