'use client'

import { createContext } from 'ui/core'
import type { VinylRecord } from '../../types'

/** What the menus of the page do with folders. */
export type FolderActions = {
	/** Asks for the name of a new folder and opens it if the address stays the same. */
	addFolder: () => void
	/** Opens the list of the folders. */
	manageFolders: () => void
	/** Moves records to a folder, or with `NO_FOLDER` out of their folders. `onMoved` fires after the move. */
	moveRecords: (records: readonly VinylRecord[], folderId: string, onMoved?: () => void) => void
	/** Asks for the name of a new folder, and moves records into it. */
	moveToNewFolder: (records: readonly VinylRecord[], onMoved?: () => void) => void
}

export const [FolderActionsContext, useFolderActions] = createContext<FolderActions>(
	'FolderActions',
	{
		error: 'useFolderActions must be used within <FolderActionsProvider>',
	},
)
