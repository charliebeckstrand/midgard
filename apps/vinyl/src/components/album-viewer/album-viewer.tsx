'use client'

import type { ReactNode } from 'react'
import type { LightboxDetails } from 'ui/lightbox'
import { Lightbox } from 'ui/lightbox'
import type { RecordCover, VinylRecord } from '../../types'
import { coverPhoto } from '../../utilities/cover-photo'
import { CoverArt } from '../cover-art'
import { EditDialog } from '../edit-dialog'
import { RecordDetails } from './record-details'
import { useRecordChange } from './use-record-change'

/** The height of the credit of a release, with the choice of its pressing and the button that adds it. */
const ROOM = '11.25rem'

/** Props for {@link AlbumViewer}. A record and a catalog release use the same stage. */
export type AlbumViewerProps = {
	record?: VinylRecord
	release?: { title: string; cover?: RecordCover; content: ReactNode }
	origin?: Pick<LightboxDetails, 'trigger' | 'thumbnail'>
	onClose: () => void
	/** The form that edits the record is open. @defaultValue false */
	editing?: boolean
	onEditingChange?: (editing: boolean) => void
	/** Leaves the search or the scanner to show an artist or a folder. */
	onLeave?: () => void
}

/** One viewer for the active album. Only the owner can change a record. */
export function AlbumViewer({
	record,
	release,
	origin,
	onClose,
	editing = false,
	onEditingChange,
	onLeave,
}: AlbumViewerProps) {
	const album = record ?? release
	const { edited, removeRecord } = useRecordChange(editing ? record : undefined, onClose)
	const cover = album?.cover
	const large = cover && origin?.thumbnail?.getAttribute('src') === cover.url

	return (
		<Lightbox
			aria-label={album?.title}
			photos={cover && album ? [coverPhoto(cover, album.title, large ? 'url' : 'thumbnail')] : []}
			index={album ? 0 : null}
			onIndexChange={(index) => {
				if (index === null) onClose()
			}}
			details={{
				...origin,
				room: release && ROOM,
				fallback: <CoverArt className="size-full" />,
				content: record ? (
					<>
						<RecordDetails
							key={record.id}
							record={record}
							onLeave={onLeave}
							onEdit={() => onEditingChange?.(true)}
							onRemove={() => removeRecord(record)}
						/>

						{/* A link can open the two together. The dialog is in the viewer, so it opens over it. */}
						<EditDialog record={edited} onClose={() => onEditingChange?.(false)} />
					</>
				) : (
					release?.content
				),
			}}
		/>
	)
}
