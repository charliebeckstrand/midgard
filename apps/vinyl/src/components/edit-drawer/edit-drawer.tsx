'use client'

import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { FormDrawer } from 'shared/form-drawer'
import { PhotosField, usePhotoUploads } from 'shared/photos'
import { useHeldOnClose, useMediaQuery } from 'ui/hooks'
import { Segment, SegmentControl, SegmentItem } from 'ui/segment'
import { Columns, ColumnsItem } from 'ui/structure/columns'
import { Stack } from 'ui/structure/stack'
import { TabContent, TabContents } from 'ui/tabs'
import { useSaveRecord } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'
import { AlbumFields } from './album-fields'
import { CopyFields } from './copy-fields'
import type { Part, RecordValues } from './record-form'
import { RECORD_RULES, priceCurrency, recordChange, recordValues, refusedPart } from './record-form'

/** Props for {@link EditDrawer}. */
export type EditDrawerProps = {
	/** The record as it was when the edit started, or `undefined` to close the drawer. A save writes each field that differs from it. */
	record?: VinylRecord
	onClose: () => void
}

/** The form of one record. A wide screen shows its two parts side by side, and a phone shows one of them. */
function EditForm({
	record,
	open,
	onClose,
}: {
	record: VinylRecord
	open: boolean
	onClose: () => void
}) {
	const isWide = useMediaQuery('(min-width: 64rem)')

	const [part, setPart] = useState<Part>('copy')

	const panels = { copy: useRef<HTMLDivElement>(null), album: useRef<HTMLDivElement>(null) }

	const save = useSaveRecord({ inlineError: true })

	const uploads = usePhotoUploads()

	const photos = <PhotosField progress={uploads.progress} stored={record.photos} />

	const copy = <CopyFields currency={priceCurrency(record)} />

	return (
		<FormDrawer<RecordValues>
			open={open}
			onOpenChange={(next) => next || onClose()}
			title="Edit record"
			subtitle={record.title}
			submit="Save changes"
			editing
			formKey={record.id}
			draft={`record:${record.id}`}
			defaultValues={recordValues(record)}
			validate={RECORD_RULES}
			onInvalidSubmit={(errors) => {
				const refused = refusedPart(Object.keys(errors), part)

				// A field of the hidden part cannot take the focus that the form moves to it.
				flushSync(() => setPart(refused))

				panels[refused].current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
			}}
			onSubmit={async (values) => {
				const keys = await uploads.upload(values.photos)

				await save.mutateAsync({ id: record.id, change: recordChange(values, record, keys) })

				return undefined
			}}
		>
			<ColumnsItem span="full">
				{isWide ? (
					<Columns columns={3} gap="xl" align="start">
						{photos}

						{copy}

						<AlbumFields />
					</Columns>
				) : (
					<Segment
						activation="manual"
						value={part}
						onValueChange={(next) => setPart(next === 'album' ? 'album' : 'copy')}
					>
						<Stack gap="xl">
							<SegmentControl aria-label="Part of the record">
								<SegmentItem value="copy">Your copy</SegmentItem>

								<SegmentItem value="album">Album</SegmentItem>
							</SegmentControl>

							{/* The two parts stay on the page, so a text that a field has not read yet stays in it. */}
							<TabContents mount="always">
								<TabContent ref={panels.copy} value="copy">
									<Stack gap="xl">
										{photos}

										{copy}
									</Stack>
								</TabContent>

								<TabContent ref={panels.album} value="album">
									<AlbumFields />
								</TabContent>
							</TabContents>
						</Stack>
					</Segment>
				)}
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
