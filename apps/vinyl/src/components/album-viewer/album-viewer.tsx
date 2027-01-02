'use client'

import type { ReactNode } from 'react'
import type { LightboxDetails, LightboxPhoto, LightboxProps } from 'ui/lightbox'
import { Lightbox } from 'ui/lightbox'
import { useSharedId } from '../../hooks/use-shared-id'
import type { RecordCover, VinylRecord } from '../../types'
import { CoverArt } from '../cover-art'
import { EditDialog } from '../edit-dialog'
import { RecordDetails } from './record-details'
import { RecordMenu } from './record-menu'
import { useRecordChange } from './use-record-change'

/** The height of the credit of a release, with the choice of its pressing and the button that adds it. */
const ROOM = '11.25rem'

/** The width and the height of the large copy of a cover, in px. */
const LARGE = 600

/** The cover for the stage. Until the large copy loads, the copy that `opener` shows is in its place. */
function coverPhoto(
	{ url, thumbnail }: RecordCover,
	title: string,
	opener: HTMLImageElement | undefined,
): LightboxPhoto {
	return {
		src: url,
		thumbnail: opener?.getAttribute('src') === url ? url : thumbnail,
		alt: `Cover of ${title}`,
		width: LARGE,
		height: LARGE,
	}
}

/** Props for {@link AlbumViewer}. A record and a catalog release use the same stage. */
export type AlbumViewerProps = Pick<LightboxProps, 'onOpenComplete' | 'onCloseComplete'> & {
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
	onOpenComplete,
	onCloseComplete,
	editing = false,
	onEditingChange,
	onLeave,
}: AlbumViewerProps) {
	const album = record ?? release

	const isShared = useSharedId() !== undefined

	const { edited, removeRecord } = useRecordChange(editing ? record : undefined, onClose)

	return (
		<>
			<Lightbox
				aria-label={album?.title}
				photos={album?.cover ? [coverPhoto(album.cover, album.title, origin?.thumbnail)] : []}
				index={album ? 0 : null}
				onIndexChange={(index) => {
					if (index === null) onClose()
				}}
				onOpenComplete={onOpenComplete}
				onCloseComplete={onCloseComplete}
				details={{
					...origin,
					room: release && ROOM,
					fallback: <CoverArt className="size-full" />,
					actions: record && !isShared && (
						<RecordMenu
							key={record.id}
							record={record}
							onEdit={() => onEditingChange?.(true)}
							onRemove={() => removeRecord(record)}
						/>
					),
					content: record ? (
						<RecordDetails key={record.id} record={record} onLeave={onLeave} />
					) : (
						release?.content
					),
				}}
			/>

			{/* A link can open the two together, and the server then renders them in place. The dialog is
			    beside the viewer, because the parts of the viewer move, and a part that moves holds what is
			    fixed in it. It comes after the viewer, so it opens over it. */}
			<EditDialog record={edited} onClose={() => onEditingChange?.(false)} />
		</>
	)
}
