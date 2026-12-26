'use client'

import type { RefObject } from 'react'
import { useCallback } from 'react'
import { isRtl, logicalArrowKey } from '../../hooks/a11y/logical-arrow'
import { useKeyboardReorder } from '../../hooks/use-keyboard-reorder'
import { useStableEvent } from '../../hooks/use-stable-event'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useIntl } from '../../primitives/intl/context'
import { useSortableList } from '../../primitives/sortable/use-sortable-list'
import { querySlot } from '../../utilities/query-slot'
import { placeMoveItems } from '../menu/menu-move'
import { fileUploadMessages } from './file-upload-messages'
import type { FileUploadPhoto } from './types'

const getKey = (photo: FileUploadPhoto) => photo.key

/** The number of columns that the browser gives the grid. */
function countColumns(grid: Element | null): number {
	return grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : 1
}

/**
 * How far an arrow key moves a photo. Left and right move it one place in the
 * reading order, and up and down move it one row. It is 0 for a row that is not
 * there, and `null` for a key that does not move.
 */
function gridStep(pressed: string, index: number, last: number, grid: Element | null) {
	const key = logicalArrowKey(pressed, grid)

	if (key === 'ArrowLeft') return -1

	if (key === 'ArrowRight') return 1

	if (key !== 'ArrowUp' && key !== 'ArrowDown') return null

	const columns = countColumns(grid)

	const row = Math.floor(index / columns)

	if (key === 'ArrowUp') return row === 0 ? 0 : -columns

	return row === Math.floor(last / columns) ? 0 : columns
}

/** Options for {@link useFileUploadGridReorder}. @internal */
type FileUploadGridReorderOptions = {
	photos: FileUploadPhoto[]
	/** The element whose CSS grid holds the tiles. */
	gridRef: RefObject<HTMLElement | null>
	enabled: boolean
	onReorder: (next: FileUploadPhoto[]) => void
}

/**
 * The reorder of the photos of a grid: the pointer drag of dnd-kit, the keyboard
 * lift, and the move menu of a photo. A finger holds a photo before it drags, so
 * a swipe scrolls the page. Each announcement names a photo by its place, because
 * a stored photo has no name.
 *
 * @internal
 */
export function useFileUploadGridReorder({
	photos,
	gridRef,
	enabled,
	onReorder,
}: FileUploadGridReorderOptions) {
	const intl = useIntl()

	const itemName = (id: string) =>
		intl.formatMessage(fileUploadMessages.photo, {
			position: photos.findIndex((photo) => photo.key === id) + 1,
		})

	const drag = useSortableList({
		items: photos,
		getKey,
		onReorder,
		orientation: 'grid',
		disabled: !enabled,
		describe: ({ key }) => itemName(key),
		keyboard: 'lift',
		touch: 'hold',
	})

	const focusItem = useCallback(
		(id: string) => {
			const tile = querySlot(gridRef.current, 'file-upload-tile', 'key', id)

			const box = tile?.querySelector<HTMLElement>('[data-slot="file-upload-photo"]')

			// A photo whose image did not load has no trigger, and its box takes the focus.
			focusFromInput(box?.querySelector('button') ?? box)
		},
		[gridRef],
	)

	const { liftedId, onItemKeyDown, onItemBlur, menuMoves, menuMove } = useKeyboardReorder({
		items: photos,
		getKey,
		onReorder,
		focusItem,
		itemName,
		stepFor: (key, index) => gridStep(key, index, photos.length - 1, gridRef.current),
		enabled,
	})

	const readMoves = useStableEvent((id: string) => {
		const name = itemName(id)

		const layout = { orientation: 'horizontal', rtl: isRtl(gridRef.current) } as const

		return [placeMoveItems(intl, menuMoves(id), layout, (move) => menuMove(id, move, name))]
	})

	return { drag, liftedId, onItemKeyDown, onItemBlur, readMoves }
}
