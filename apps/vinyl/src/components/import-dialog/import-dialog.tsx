'use client'

import { useState } from 'react'
import { Dialog, DialogHeader, DialogPanel, DialogTitle } from 'ui/dialog'
import { useUndoToast } from '../../hooks/use-undo-toast'
import { useImportRecords, useUndoImport } from '../../queries/import-queries'
import type { ImportEntry } from '../../utilities/import-records'
import { formatRecordCount } from '../../utilities/record-count'
import { succeeds } from '../../utilities/succeeds'
import { FilePicker } from './file-picker'
import { ImportPreview } from './import-preview'
import type { PickedFile } from './use-file-pick'

/** Props for {@link ImportDialog}. */
export type ImportDialogProps = {
	open: boolean
	onClose: () => void
}

/** The steps of an import: the choice of a file, and then what the file adds. */
function ImportSteps({
	importing,
	onImport,
	onClose,
}: {
	importing: boolean
	onImport: (entries: ImportEntry[]) => void
	onClose: () => void
}) {
	const [file, setFile] = useState<PickedFile>()

	if (file === undefined) return <FilePicker onPick={setFile} />

	return (
		<ImportPreview
			key={file.id}
			file={file}
			onPick={setFile}
			importing={importing}
			onImport={onImport}
			onClose={onClose}
		/>
	)
}

/** The dialog that adds the records of a file. An import goes on after the user closes it, and a toast tells its end. */
export function ImportDialog({ open, onClose }: ImportDialogProps) {
	const send = useImportRecords()

	const { mutateAsync: undo } = useUndoImport()

	const showUndo = useUndoToast()

	const importEntries = (entries: ImportEntry[]) =>
		send.mutate(entries, {
			onSuccess: (result) => {
				onClose()

				showUndo({
					title: `${formatRecordCount(result.recordIds.length)} added`,
					undo: () => succeeds(undo(result)),
				})
			},
		})

	return (
		<Dialog open={open} onOpenChange={(next) => next || onClose()}>
			<DialogPanel width="md" footer={false}>
				<DialogHeader closable>
					<DialogTitle>Import</DialogTitle>
				</DialogHeader>

				<ImportSteps importing={send.isPending} onImport={importEntries} onClose={onClose} />
			</DialogPanel>
		</Dialog>
	)
}
