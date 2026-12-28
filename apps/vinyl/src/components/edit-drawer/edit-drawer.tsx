'use client'

import { FormDrawer } from 'shared/form-drawer'
import { PhotosField, usePhotoUploads } from 'shared/photos'
import { useHeldOnClose } from 'ui/hooks'
import { ColumnsItem } from 'ui/structure/columns'
import { Stack } from 'ui/structure/stack'
import { useSaveRecord } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'
import { CopyFields } from './copy-fields'
import type { RecordValues } from './record-form'
import { priceCurrency, recordChange, recordValues } from './record-form'
import { RecordHeading } from './record-heading'

/** Props for {@link EditDrawer}. */
export type EditDrawerProps = {
	/** The record as it was when the edit started, or `undefined` to close the drawer. A save writes each field that differs from it. */
	record?: VinylRecord
	onClose: () => void
}

/** The form of one record. It has the fields about the copy of the user, and shows the album but does not change it. */
function EditForm({
	record,
	open,
	onClose,
}: {
	record: VinylRecord
	open: boolean
	onClose: () => void
}) {
	const save = useSaveRecord({ inlineError: true })

	const uploads = usePhotoUploads()

	return (
		<FormDrawer<RecordValues>
			open={open}
			onOpenChange={(next) => next || onClose()}
			title="Edit record"
			submit="Save changes"
			editing
			formKey={record.id}
			draft={`record:${record.id}`}
			defaultValues={recordValues(record)}
			validate={{}}
			onSubmit={async (values) => {
				const keys = await uploads.upload(values.photos)

				await save.mutateAsync({ id: record.id, change: recordChange(values, record, keys) })

				return undefined
			}}
		>
			<ColumnsItem span="full">
				<Stack gap="xl">
					<RecordHeading record={record} />

					<CopyFields currency={priceCurrency(record)} />

					<PhotosField progress={uploads.progress} stored={record.photos} />
				</Stack>
			</ColumnsItem>
		</FormDrawer>
	)
}

/** The drawer that edits a record. Each field is optional. */
export function EditDrawer({ record, onClose }: EditDrawerProps) {
	const open = record !== undefined

	// The record stays while the drawer closes.
	const shown = useHeldOnClose(record, open)

	return shown && <EditForm key={shown.id} record={shown} open={open} onClose={onClose} />
}
