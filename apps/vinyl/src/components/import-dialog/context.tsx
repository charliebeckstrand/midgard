'use client'

import type { ReactNode } from 'react'
import { useState } from 'react'
import { createContext } from 'ui/core'
import { useIntentLoad } from 'ui/hooks'

/** What a button needs to open the import. */
type ImportContextValue = {
	open: () => void
	/** Loads the code of the import, for a pointer or a focus on a button. */
	preload: () => void
}

const [ImportContext, useImport] = createContext<ImportContextValue>('Import', {
	error: 'useImport must be used within <ImportProvider>',
})

/** Gives the function that opens the import, and the props of a button that also loads its code before the press. */
export function useImportPress() {
	const { open, preload } = useImport()

	return { onPointerEnter: preload, onPointerDown: preload, onFocus: preload, onClick: open }
}

const loadDialog = () => import('./import-dialog')

/**
 * Adds a collection from a file. The menu of the collection and an empty
 * collection both open it, and an import ends the empty one, so the dialog
 * lives above the two.
 */
export function ImportProvider({ children }: { children: ReactNode }) {
	const [open, setOpen] = useState(false)

	const { module, request, preload } = useIntentLoad(loadDialog)

	return (
		<ImportContext value={{ open: () => request(() => setOpen(true)), preload }}>
			{children}

			{module && <module.ImportDialog open={open} onClose={() => setOpen(false)} />}
		</ImportContext>
	)
}
