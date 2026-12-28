'use client'

import { useState } from 'react'
import { Dialog, DialogHeader, DialogPanel, DialogTitle } from 'ui/dialog'
import { UNDO_TIME, useUndoToast } from '../../hooks/use-undo-toast'
import type { ImportResult } from '../../queries/import-queries'
import { useUndoImport } from '../../queries/import-queries'
import { formatFolderCount, formatRecordCount } from '../../utilities/record-count'
import { succeeds } from '../../utilities/succeeds'
import { FilePicker } from './file-picker'
import type { ImportPreviewProps } from './import-preview'
import { ImportPreview } from './import-preview'
import type { PickedFile } from './use-file-pick'

/** Props for {@link ImportDialog}. */
export type ImportDialogProps = {
	open: boolean
	onClose: () => void
}

/** What an import added, in words. One that fails can have made only its folders. */
function formatAdded({ recordIds, folderIds }: ImportResult): string {
	return recordIds.length === 0
		? formatFolderCount(folderIds.length)
		: formatRecordCount(recordIds.length)
}

/** The steps of an import: the choice of a file, and then what the file adds. */
function ImportSteps(props: Omit<ImportPreviewProps, 'file' | 'onPick'>) {
	const [file, setFile] = useState<PickedFile>()

	if (file === undefined) return <FilePicker onPick={setFile} />

	return <ImportPreview key={file.id} file={file} onPick={setFile} {...props} />
}

/** The dialog that adds the records of a file. An import goes on after the user closes it, and a toast tells its end. */
export function ImportDialog({ open, onClose }: ImportDialogProps) {
	const { mutateAsync: undo } = useUndoImport()

	const showUndo = useUndoToast()

	return (
		<Dialog open={open} onOpenChange={(next) => next || onClose()}>
			<DialogPanel width="md" footer={false}>
				<DialogHeader closable>
					<DialogTitle>Import</DialogTitle>
				</DialogHeader>

				<ImportSteps
					onAdded={(result) =>
						showUndo({
							title: `${formatAdded(result)} added`,
							severity: 'success',
							duration: result.hasSnapshot ? UNDO_TIME : undefined,
							undo: () => succeeds(undo(result)),
						})
					}
					onClose={onClose}
				/>
			</DialogPanel>
		</Dialog>
	)
}
