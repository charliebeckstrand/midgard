'use client'

import { CSS } from '@dnd-kit/utilities'
import { X } from 'lucide-react'
import type { KeyboardEvent } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { useIntl } from '../../primitives/intl/context'
import { useSortableItem } from '../../primitives/sortable/use-sortable-item'
import { useSortableSpace } from '../../primitives/sortable/use-sortable-space'
import { k } from '../../recipes/kata/file-upload'
import { Box } from '../../structure/box'
import { IconButton } from '../icon-button'
import { LightboxTrigger } from '../lightbox'
import { useLightboxContext } from '../lightbox/context'
import { getSize } from '../lightbox/lightbox-utilities'
import type { MenuMoveItem } from '../menu/menu-move'
import { MenuMoveSurface } from '../menu/menu-move'
import { ProgressGauge } from '../progress'
import { fileUploadMessages } from './file-upload-messages'

/** Props for {@link FileUploadGridTile}. @internal */
export type FileUploadGridTileProps = {
	/** The key of the photo. */
	id: string
	/** The place of the photo in the grid, from 0. */
	index: number
	/** The place of the photo in the viewer, or `undefined` while a new file has no address. */
	viewerIndex: number | undefined
	/** The share of the photo that has uploaded, from 0 to 1, or `undefined` when it does not upload. */
	progress: number | undefined
	/** Whether the photo can move. A grid with one photo has no order to change. */
	movable: boolean
	/** Whether the keyboard holds the photo. */
	lifted: boolean
	/** Whether the reader can remove the photo. A photo that uploads has no remove button in each case. */
	removable: boolean
	/** Reads the items of the move menu of the photo, when the menu opens. */
	readMoves: (id: string) => MenuMoveItem[][]
	/** The reorder keys of the photo. */
	onKeyDown: (id: string, event: KeyboardEvent) => void
	/** Drops a keyboard lift when the photo loses the focus. */
	onBlur: () => void
	onRemove: (id: string) => void
}

/**
 * One photo of a {@link FileUploadGrid}: the thumbnail, which opens the viewer,
 * with a remove button over the top end corner. The whole photo drags. A mouse
 * drags at once, and a finger drags after a hold, so a swipe scrolls the page. A
 * right-click or a longer hold opens the move menu, the path with one pointer and
 * no drag (WCAG 2.2 SC 2.5.7).
 *
 * @internal
 */
export function FileUploadGridTile({
	id,
	index,
	viewerIndex,
	progress,
	movable,
	lifted,
	removable,
	readMoves,
	onKeyDown,
	onBlur,
	onRemove,
}: FileUploadGridTileProps) {
	const intl = useIntl()

	const { setNodeRef, attributes, listeners, transform, transition, dragging } = useSortableItem({
		id,
		disabled: !movable,
	})

	const held = dragging || lifted

	const { onSpaceDown, onSpaceUp } = useSortableSpace(held)

	const { photos, getLoad } = useLightboxContext()

	const photo = viewerIndex === undefined ? undefined : photos[viewerIndex]

	const load = photo && getLoad(photo.src)

	// A photo whose image did not load has no trigger, so its box takes the
	// focus and the name, and the keyboard can still move it.
	const bare = movable && photo !== undefined && load !== undefined && !getSize(photo, load)

	const position = index + 1

	return (
		<li
			ref={setNodeRef}
			data-slot="file-upload-tile"
			data-key={id}
			data-index={index}
			data-lifted={dataAttr(held)}
			className={cn(k.tile.base)}
			style={{ transform: CSS.Translate.toString(transform), transition }}
		>
			<MenuMoveSurface
				read={() => readMoves(id)}
				disabled={!movable}
				offset={dragging ? transform : null}
			>
				{/* The box takes the press and the keys, so a photo whose image did not load still moves. */}
				<Box
					{...listeners}
					{...(bare && attributes)}
					data-slot="file-upload-photo"
					onKeyDown={(event) => {
						if (movable) onKeyDown(id, event)

						onSpaceDown(event)
					}}
					onKeyUp={onSpaceUp}
					onBlur={onBlur}
					className={cn(k.tile.surface)}
				>
					{viewerIndex !== undefined && (
						<LightboxTrigger
							index={viewerIndex}
							aria-describedby={movable ? attributes['aria-describedby'] : undefined}
							data-dragging={dataAttr(held)}
							className={cn(k.tile.photo, movable && k.tile.movable)}
						/>
					)}
				</Box>
			</MenuMoveSurface>
			{progress !== undefined && (
				<div className={cn(k.tile.progress)}>
					<ProgressGauge
						size="xs"
						color="blue"
						value={progress}
						max={1}
						aria-label={intl.formatMessage(fileUploadMessages.uploadPhoto, { position })}
					/>
				</div>
			)}
			{removable && progress === undefined && (
				<IconButton
					data-slot="file-upload-remove"
					size="sm"
					variant="solid"
					color="red"
					icon={X}
					aria-label={intl.formatMessage(fileUploadMessages.removePhoto, { position })}
					onClick={() => onRemove(id)}
					className={cn(k.tile.remove)}
				/>
			)}
		</li>
	)
}
