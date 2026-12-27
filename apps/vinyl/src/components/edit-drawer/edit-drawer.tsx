'use client'

import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { FormDrawer } from 'shared/form-drawer'
import { PhotosField, usePhotoUploads } from 'shared/photos'
import { Accordion, AccordionItem, AccordionPanel, AccordionTrigger } from 'ui/accordion'
import { useHeldOnClose } from 'ui/hooks'
import { ColumnsItem } from 'ui/structure/columns'
import { Stack } from 'ui/structure/stack'
import { useSaveRecord } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'
import { AlbumFields } from './album-fields'
import { CopyFields } from './copy-fields'
import type { RecordValues } from './record-form'
import {
	RECORD_RULES,
	priceCurrency,
	recordChange,
	recordValues,
	refusedParts,
} from './record-form'
import { RecordHeading } from './record-heading'

/** Props for {@link EditDrawer}. */
export type EditDrawerProps = {
	/** The record as it was when the edit started, or `undefined` to close the drawer. A save writes each field that differs from it. */
	record?: VinylRecord
	onClose: () => void
}

/** The form of one record, in two sections. The section of the album starts closed, because the user seldom changes it. */
function EditForm({
	record,
	open,
	onClose,
}: {
	record: VinylRecord
	open: boolean
	onClose: () => void
}) {
	const [parts, setParts] = useState<string[]>(['copy'])

	const sections = useRef<HTMLDivElement>(null)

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
			validate={RECORD_RULES}
			onInvalidSubmit={(errors) => {
				// A field of a closed section cannot take the focus that the form moves to it.
				flushSync(() => setParts([...new Set([...parts, ...refusedParts(Object.keys(errors))])]))

				sections.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
			}}
			onSubmit={async (values) => {
				const keys = await uploads.upload(values.photos)

				await save.mutateAsync({ id: record.id, change: recordChange(values, record, keys) })

				return undefined
			}}
		>
			<ColumnsItem span="full">
				<RecordHeading record={record} />
			</ColumnsItem>

			<ColumnsItem span="full">
				{/* A closed section stays on the page, so a text that a field has not read yet stays in it. */}
				<Accordion
					ref={sections}
					multiple
					value={parts}
					onValueChange={setParts}
					mount="always"
					// The focus goes to a refused field while its section still grows, and the growth moves the field out of view.
					onOpenComplete={() =>
						sections.current
							?.querySelector('[aria-invalid="true"]:focus')
							?.scrollIntoView({ block: 'center' })
					}
				>
					<AccordionItem value="copy">
						<AccordionTrigger>Your copy</AccordionTrigger>

						<AccordionPanel>
							<Stack gap="xl">
								<CopyFields currency={priceCurrency(record)} />

								<PhotosField progress={uploads.progress} stored={record.photos} />
							</Stack>
						</AccordionPanel>
					</AccordionItem>

					<AccordionItem value="album">
						<AccordionTrigger>Album</AccordionTrigger>

						<AccordionPanel>
							<AlbumFields />
						</AccordionPanel>
					</AccordionItem>
				</Accordion>
			</ColumnsItem>
		</FormDrawer>
	)
}

/** The drawer that edits a record. Each field is optional but the title and the artist. */
export function EditDrawer({ record, onClose }: EditDrawerProps) {
	const open = record !== undefined

	// The record stays while the drawer closes.
	const shown = useHeldOnClose(record, open)

	return shown && <EditForm key={shown.id} record={shown} open={open} onClose={onClose} />
}
