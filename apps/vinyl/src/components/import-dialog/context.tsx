'use client'

import type { ReactNode } from 'react'
import { useState } from 'react'
import { createContext } from 'ui/core'
import { useIntentLoad } from 'ui/hooks'

/**
 * A dialog that loads its code before it opens. It gives the props of a button
 * that opens the dialog, and that also loads its code on a pointer or a focus.
 */
function useLazyDialog<Module>(load: () => Promise<Module>) {
	const [open, setOpen] = useState(false)

	const { module, request, preload } = useIntentLoad(load)

	return {
		module,
		open,
		close: () => setOpen(false),
		press: {
			onPointerEnter: preload,
			onPointerDown: preload,
			onFocus: preload,
			onClick: () => request(() => setOpen(true)),
		},
	}
}

/** The props of a button that opens a dialog. */
type DialogPress = ReturnType<typeof useLazyDialog>['press']

const [ImportContext, useImport] = createContext<{
	importPress: DialogPress
	restorePress: DialogPress
}>('Import', { error: 'useImport must be used within <ImportProvider>' })

/** Gives the props of a button that opens the import. */
export function useImportPress() {
	return useImport().importPress
}

/** Gives the props of a button that opens the snapshots, to put one back. */
export function useRestorePress() {
	return useImport().restorePress
}

const loadImport = () => import('./import-dialog')

const loadRestore = () => import('./restore-dialog')

/**
 * Adds a collection from a file, and puts back the collection from before an
 * import. The menu of the collection and an empty collection open the two
 * dialogs, and each dialog can end the empty one, so they live above the two.
 */
export function ImportProvider({ children }: { children: ReactNode }) {
	const imports = useLazyDialog(loadImport)

	const restore = useLazyDialog(loadRestore)

	return (
		<ImportContext value={{ importPress: imports.press, restorePress: restore.press }}>
			{children}

			{imports.module && (
				<imports.module.ImportDialog open={imports.open} onClose={imports.close} />
			)}

			{restore.module && (
				<restore.module.RestoreDialog open={restore.open} onClose={restore.close} />
			)}
		</ImportContext>
	)
}
