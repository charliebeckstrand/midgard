'use client'

import type { ReactNode } from 'react'
import { useState } from 'react'
import { useToast } from 'ui/toast'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import { UNDO_TIME, useUndoToast } from '../../hooks/use-undo-toast'
import {
	useHeldFolders,
	useMoveRecords,
	useRemoveFolder,
	useRestoreFolder,
} from '../../queries/folders-queries'
import type { VinylFolder, VinylRecord } from '../../types'
import { NO_FOLDER, folderName, recordsIn } from '../../utilities/folders'
import { succeeds } from '../../utilities/succeeds'
import { FolderActionsContext } from './context'
import { ManageDialog } from './manage-dialog'
import type { FolderNaming } from './name-dialog'
import { NameDialog } from './name-dialog'

/** Tells that `count` records went to `folder`, or that they are in none without one. */
function movedText(count: number, folder: string | undefined): string {
	if (count === 1) return folder ? `Moved to ${folder}` : 'Taken out of its folder'

	return folder ? `${count} records moved to ${folder}` : `${count} records now in no folder`
}

/** What is left after a folder goes, or nothing for a folder with no record. */
function keptText(count: number): string | undefined {
	if (count === 0) return undefined

	return count === 1
		? 'Its record is still in your collection.'
		: `Its ${count} records are still in your collection.`
}

/**
 * The dialogs and the toasts of the folders. The title of the page and an open
 * record both open them, so they live above the two. A toast can thus undo its
 * change after the menu that made it is gone.
 */
export function FolderActionsProvider({ children }: { children: ReactNode }) {
	const [managing, setManaging] = useState(false)

	const [naming, setNaming] = useState<FolderNaming>()

	const { showFolder, leaveDeletedFolder } = useCollectionAddress()

	const folders = useHeldFolders() ?? []

	const { mutateAsync: move } = useMoveRecords()

	const { mutateAsync: remove } = useRemoveFolder()

	const { mutateAsync: restore } = useRestoreFolder()

	const showUndo = useUndoToast()

	const { toast } = useToast()

	const sendMove = (moved: readonly VinylRecord[], folderId: string) =>
		succeeds(move({ records: moved, folderId: folderId === NO_FOLDER ? null : folderId }))

	/** Puts each record back in the folder that it had. */
	const undoMove = async (moved: readonly VinylRecord[]) => {
		const places = new Set(moved.map(({ folderId = NO_FOLDER }) => folderId))

		const done = await Promise.all(
			[...places].map((place) => sendMove(recordsIn(place, moved), place)),
		)

		return done.every(Boolean)
	}

	/** Tells where records went. `moved` has them as they were before the move. */
	const showMoved = (moved: readonly VinylRecord[], folder: string | undefined) =>
		showUndo({
			title: movedText(moved.length, folder),
			duration: UNDO_TIME,
			undo: () => undoMove(moved),
		})

	const moveRecords = async (
		moved: readonly VinylRecord[],
		folderId: string,
		onMoved?: () => void,
	) => {
		if (!(await sendMove(moved, folderId))) return

		onMoved?.()

		showMoved(moved, folderId === NO_FOLDER ? undefined : folderName(folderId, folders))
	}

	const deleteFolder = async (folder: VinylFolder) => {
		const { id, name } = folder

		const held = await remove(folder).catch(() => undefined)

		if (held === undefined) return

		leaveDeletedFolder(id)

		showUndo({
			title: `${name} deleted`,
			description: keptText(held.length),
			undo: () => succeeds(restore({ name, records: held })),
		})
	}

	return (
		<FolderActionsContext
			value={{
				addFolder: () => {
					const address = window.location.href

					setNaming({
						records: [],
						onAdded: ({ folder }) => {
							if (window.location.href === address) showFolder(folder.id)
						},
					})
				},
				manageFolders: () => setManaging(true),
				moveRecords: (moved, folderId, onMoved) => void moveRecords(moved, folderId, onMoved),
				moveToNewFolder: (moved, onMoved) =>
					setNaming({
						records: moved,
						onAdded: ({ folder: { name }, moved: isMoved }) => {
							if (!isMoved) {
								toast({ severity: 'error', title: `Couldn't move each record to ${name}.` })

								return
							}

							onMoved?.()

							showMoved(moved, name)
						},
					}),
			}}
		>
			{children}

			<ManageDialog
				open={managing}
				onClose={() => setManaging(false)}
				// The new folder is in the list of the dialog, so the page behind it does not change.
				onAdd={() => setNaming({ records: [], onAdded: () => {} })}
				onRename={(folder) => setNaming({ folder })}
				onDelete={(folder) => void deleteFolder(folder)}
			/>

			<NameDialog naming={naming} onClose={() => setNaming(undefined)} />
		</FolderActionsContext>
	)
}
