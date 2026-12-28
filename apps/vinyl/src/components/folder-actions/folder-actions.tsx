'use client'

import type { ReactNode } from 'react'
import { useState } from 'react'
import { Button } from 'ui/button'
import type { ToastInput } from 'ui/toast'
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
import { FolderActionsContext } from './context'
import { ManageDialog } from './manage-dialog'
import type { FolderNaming } from './name-dialog'
import { NameDialog } from './name-dialog'

/** Tells if a change went through. The app shows the error of each one that fails. */
const succeeds = (change: Promise<unknown>) =>
	change.then(
		() => true,
		() => false,
	)

/** How long the toast of a move stays, in milliseconds. The menu of the record can undo the move too, so Undo can have a time limit. */
const MOVED_TIME = 8000

/** A toast with Undo: its text, its time, and what takes the change back. */
type UndoToast = Pick<ToastInput, 'title' | 'description' | 'duration'> &
	Pick<UndoButtonProps, 'undo'>

/** Props for {@link UndoButton}. */
type UndoButtonProps = {
	/** Takes the change back, and tells if that worked. */
	undo: () => Promise<boolean>
	/** Fires after the change is back. */
	onUndone: () => void
}

/** The button that takes a change back, once at a time. It stays after a failure, for a second try. */
function UndoButton({ undo, onUndone }: UndoButtonProps) {
	const [undoing, setUndoing] = useState(false)

	const press = async () => {
		setUndoing(true)

		if (await undo()) onUndone()
		else setUndoing(false)
	}

	return (
		<Button loading={undoing} onClick={() => void press()}>
			Undo
		</Button>
	)
}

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

	const { mutateAsync: restore } = useRestoreFolder()

	const { toast, dismiss } = useToast()

	/** Shows a change with a button that takes it back. */
	const showUndo = ({ undo, ...input }: UndoToast) => {
		const id = toast({
			severity: 'neutral',
			...input,
			actions: <UndoButton undo={undo} onUndone={() => dismiss(id)} />,
		})
	}

	const sendMove = (moved: readonly VinylRecord[], folderId: string) =>
		succeeds(
			move({
				ids: moved.map(({ id }) => id),
				folderId: folderId === NO_FOLDER ? null : folderId,
			}),
		)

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
			duration: MOVED_TIME,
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

		const recordIds = recordsIn(id, records).map((record) => record.id)

		const index = folders.findIndex((other) => other.id === id)

		if (!(await succeeds(remove(folder)))) return

		// The page of the folder is gone.
		if (openId === id) showAll()

		showUndo({
			title: `${name} deleted`,
			description: keptText(recordIds.length),
			undo: () => succeeds(restore({ name, index, recordIds })),
		})
	}

	return (
		<FolderActionsContext
			value={{
				addFolder: () => setNaming({ recordIds: [], onAdded: ({ id }) => showFolder(id) }),
				manageFolders: () => setManaging(true),
				moveRecords: (moved, folderId, onMoved) => void moveRecords(moved, folderId, onMoved),
				moveToNewFolder: (moved, onMoved) =>
					setNaming({
						recordIds: moved.map(({ id }) => id),
						onAdded: ({ name }) => {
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
				onAdd={() => setNaming({ recordIds: [], onAdded: () => {} })}
				onRename={(folder) => setNaming({ folder })}
				onDelete={(folder) => void deleteFolder(folder)}
			/>

			<NameDialog naming={naming} onClose={() => setNaming(undefined)} />
		</FolderActionsContext>
	)
}
