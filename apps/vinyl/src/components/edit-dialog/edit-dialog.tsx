'use client'

import { Button } from 'ui/button'
import { Dialog, DialogBody, DialogClose, DialogFooter, DialogHeader, DialogPanel } from 'ui/dialog'
import { useHeldOnClose } from 'ui/hooks'
import { Form, FormDraft, FormError, FormGuard, FormSubmit } from 'ui/modules/form'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { useSaveRecord } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'
import { CopyFields } from './copy-fields'
import type { RecordValues } from './record-form'
import { recordChange, recordValues } from './record-form'
import { RecordHeading } from './record-heading'

/** Props for {@link EditDialog}. */
export type EditDialogProps = {
	/** The record as it was when the edit started, or `undefined` to close the dialog. A save writes each field that differs from it. */
	record?: VinylRecord
	onClose: () => void
}

/**
 * The form of one record. It has the fields about the copy of the user. A close asks before it drops an entry, and a
 * refresh keeps the entry.
 */
function EditForm({ record, onClose }: { record: VinylRecord; onClose: () => void }) {
	const save = useSaveRecord({ inlineError: true })

	return (
		<Form<RecordValues>
			defaultValues={recordValues(record)}
			onSubmit={(values) =>
				save.mutateAsync({ record, change: recordChange(values, record) }).then(
					() => undefined,
					(error: Error) => ({ formError: error.message }),
				)
			}
			onSettled={(outcome) => outcome.ok && onClose()}
		>
			<FormGuard />

			<FormDraft name={`record:${record.id}`} />

			<DialogBody>
				<CopyFields record={record} />
			</DialogBody>

			<DialogFooter>
				{/* The message shows at the buttons, because the fields can scroll. */}
				<Stack gap="md" className="w-full">
					<FormError />

					<Flex gap="sm" justify="end" full>
						<DialogClose>
							<Button type="button" variant="plain">
								Cancel
							</Button>
						</DialogClose>

						<FormSubmit color="blue">Save changes</FormSubmit>
					</Flex>
				</Stack>
			</DialogFooter>
		</Form>
	)
}

/** The dialog that edits a record. Each field is optional. */
export function EditDialog({ record, onClose }: EditDialogProps) {
	const open = record !== undefined

	// The record stays while the dialog closes.
	const shown = useHeldOnClose(record, open)

	return (
		<Dialog open={open} onOpenChange={(next) => next || onClose()}>
			<DialogPanel height="fit" footer={false}>
				{shown && (
					<>
						<DialogHeader closable>
							<RecordHeading record={shown} />
						</DialogHeader>

						{/* A new open starts a new form, also while the last one still closes. */}
						<EditForm key={`${open}:${shown.id}`} record={shown} onClose={onClose} />
					</>
				)}
			</DialogPanel>
		</Dialog>
	)
}
