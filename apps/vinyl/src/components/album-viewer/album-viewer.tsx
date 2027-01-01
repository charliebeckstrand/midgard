'use client'

import type { ReactNode } from 'react'
import type { LightboxDetails } from 'ui/lightbox'
import { Lightbox } from 'ui/lightbox'
import type { RecordCover, VinylRecord } from '../../types'
import { coverPhoto } from '../../utilities/cover-photo'
import { CoverArt } from '../cover-art'
import { EditDrawer } from '../edit-drawer'
import { RecordDetails } from './record-details'
import { useRecordChange } from './use-record-change'

/** Props for {@link AlbumViewer}. A record and a catalog release use the same stage. */
export type AlbumViewerProps = {
	record?: VinylRecord
	release?: { title: string; cover?: RecordCover; content: ReactNode }
	origin?: Pick<LightboxDetails, 'trigger' | 'thumbnail'>
	onClose: () => void
	/** Leaves the search or the scanner to show an artist or a folder. */
	onLeave?: () => void
}

/** One viewer for the active album. Only the owner can change a record. */
export function AlbumViewer({ record, release, origin, onClose, onLeave }: AlbumViewerProps) {
	const album = record ?? release
	const { edited, startEdit, endEdit, removeRecord } = useRecordChange(record, onClose)
	const cover = album?.cover
	const large = cover && origin?.thumbnail?.getAttribute('src') === cover.url

	return (
		<>
			<Lightbox
				aria-label={album?.title}
				photos={cover && album ? [coverPhoto(cover, album.title, large ? 'url' : 'thumbnail')] : []}
				index={album ? 0 : null}
				onIndexChange={(index) => {
					if (index === null) onClose()
				}}
				details={{
					...origin,
					fallback: <CoverArt className="size-full" />,
					content: record ? (
						<RecordDetails
							key={record.id}
							record={record}
							onLeave={onLeave}
							onEdit={() => startEdit(record)}
							onRemove={() => removeRecord(record)}
						/>
					) : (
						release?.content
					),
				}}
			/>
			<EditDrawer record={edited} onClose={endEdit} />
		</>
	)
}
