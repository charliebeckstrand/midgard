'use client'

import { CSS } from '@dnd-kit/utilities'
import { X } from 'lucide-react'
import type { KeyboardEvent } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { useIntl } from '../../primitives/intl/context'
import { sortableMessages } from '../../primitives/sortable/sortable-messages'
import { useSortableItem } from '../../primitives/sortable/use-sortable-item'
import { k } from '../../recipes/kata/file-upload'
import { IconButton } from '../icon-button'
import { LightboxTrigger } from '../lightbox'
import type { MenuMoveItem } from '../menu/menu-move'
import { MenuMoveGrip } from '../menu/menu-move'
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
	/** Whether the grid shows its grips. A grid with one photo has no order to change. */
	sortable: boolean
	/** Whether the keyboard holds the photo. */
	lifted: boolean
	disabled: boolean | undefined
	/** Reads the items of the move menu of the photo, when the menu opens. */
	readMoves: (id: string) => MenuMoveItem[][]
	/** The reorder keys of the grip. */
	onKeyDown: (id: string, event: KeyboardEvent) => void
	/** Drops a keyboard lift when the grip loses the focus. */
	onBlur: () => void
	onRemove: (id: string) => void
}

/**
 * One photo of a {@link FileUploadGrid}: the thumbnail, which opens the viewer,
 * with a grip in the top start corner and a remove button in the top end corner.
 * Only the grip drags, so a finger on the photo scrolls the page. A press on the
 * grip opens the move menu, the path with one pointer and no drag (WCAG 2.2 SC
 * 2.5.7).
 *
 * @internal
 */
export function FileUploadGridTile({
	id,
	index,
	viewerIndex,
	progress,
	sortable,
	lifted,
	disabled,
	readMoves,
	onKeyDown,
	onBlur,
	onRemove,
}: FileUploadGridTileProps) {
	const intl = useIntl()

	const {
		setNodeRef,
		setActivatorNodeRef,
		attributes,
		listeners,
		transform,
		transition,
		dragging,
	} = useSortableItem({ id, disabled })

	const position = index + 1

	return (
		<li
			ref={setNodeRef}
			data-slot="file-upload-tile"
			data-key={id}
			data-index={index}
			data-dragging={dataAttr(dragging)}
			data-lifted={dataAttr(lifted)}
			className={cn(k.tile.base)}
			style={{ transform: CSS.Translate.toString(transform), transition }}
		>
			{viewerIndex !== undefined && (
				<LightboxTrigger index={viewerIndex} className={cn(k.tile.photo)} />
			)}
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
			{sortable && (
				<MenuMoveGrip
					data-slot="file-upload-grip"
					sortable={{
						setActivatorNodeRef,
						attributes,
						listeners: {
							...listeners,
							onKeyDown: (event: KeyboardEvent) => onKeyDown(id, event),
							onBlur,
						},
						dragging: dragging || lifted,
					}}
					label={intl.formatMessage(sortableMessages.moveHandle, {
						item: intl.formatMessage(fileUploadMessages.photo, { position }),
					})}
					read={() => readMoves(id)}
					size="sm"
					disabled={disabled}
					className={cn(k.tile.grip)}
				/>
			)}
			<IconButton
				data-slot="file-upload-remove"
				size="xs"
				color="inherit"
				icon={X}
				aria-label={intl.formatMessage(fileUploadMessages.removePhoto, { position })}
				disabled={disabled}
				onClick={() => onRemove(id)}
				className={cn(k.tile.remove)}
			/>
		</li>
	)
}
