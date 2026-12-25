'use client'

import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useComposedRefs } from 'motion/react'
import type { ComponentProps } from 'react'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Card } from '../../components/card'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { isRtl } from '../../hooks/a11y/logical-arrow'
import { useDevWarning } from '../../hooks/use-dev-warning'
import { useKeyedValue } from '../../hooks/use-keyed-value'
import { useSortableItem } from '../../primitives/sortable/use-sortable-item'
import { k } from '../../recipes/kata/kanban'
import { scrollWithin } from '../../utilities/scroll-within'
import {
	KanbanColumnContext,
	KanbanColumnDragContext,
	useKanbanColumnReorderContext,
	useKanbanContext,
	useKanbanDragState,
} from './context'
import { columnName } from './kanban-names'
import { columnDragId } from './use-kanban-columns'

// One frozen array for every column that names nothing, so a mis-keyed column
// does not mint a new identity per render and miss the memo below.
const NO_ITEMS: string[] = []

/**
 * Props for {@link KanbanColumn}: the `value` matching a board column, with an
 * optional accessible-name override. The `<div>` of the column takes the rest.
 */
export type KanbanColumnProps = ComponentProps<'div'> & {
	/** Stable key matching an entry in the `columns` prop; the keyed-child `value` every compound in the library takes. */
	value: string
	/** Explicit name for the column group. Defaults to the rendered `KanbanColumnTitle`. */
	'aria-label'?: string
	/** Id of an element that names the column group. It replaces the name from the rendered `KanbanColumnTitle`. */
	'aria-labelledby'?: string
}

/**
 * Drop target and sortable context for one board column, keyed by `value`. It
 * provides column context to its cards and title. It is a `Card` with the
 * `tint` fill, and a named `role="group"`, not a landmark: the board is the one
 * region of the board.
 * It takes its name from a mounted {@link KanbanColumnTitle}, or from an
 * explicit `aria-label`. With neither, the group has no name, and the move
 * announcements name the column by the text of its {@link KanbanColumnHeader}.
 * Compose {@link KanbanColumnHeader} and {@link KanbanColumnBody} within.
 *
 * The column highlights while a dragged card from another column is in it,
 * after the live move on drag-over. The column that the drag started in does
 * not highlight.
 *
 * While the reader holds a card that the column refuses (`canMove`), the column
 * dims and takes `aria-disabled`.
 *
 * On a disabled board, the group takes `aria-disabled`. AT then reads each
 * card of the column as inactive, as the dimmed body shows it. WCAG 1.4.3
 * exempts the text of an inactive component from the contrast minimum, and
 * axe reads that state from the group.
 *
 * @remarks Client component.
 */
export function KanbanColumn({
	value: columnId,
	id,
	children,
	className,
	style,
	'aria-label': ariaLabel,
	'aria-labelledby': ariaLabelledby,
	ref,
	...props
}: KanbanColumnProps) {
	const { interactive, disabled } = useKanbanContext()

	const { interactive: reorderable, liftedStore } = useKanbanColumnReorderContext()

	const { dropColumnId, refusedColumnIds, columnItemIds } = useKanbanDragState()

	const known = columnItemIds[columnId]

	const itemIds = known ?? NO_ITEMS

	// The board takes its columns as data and its structure as children, so the
	// same key is written twice and nothing joins them. A key that names no
	// column silently renders an empty group that takes no drop.
	useDevWarning(
		known === undefined,
		`Kanban: <KanbanColumn value="${columnId}"> names no column in the board's \`columns\`. The column renders, takes no drop, and holds no cards.`,
	)

	const { setNodeRef: setDropRef } = useDroppable({ id: columnId, disabled: !interactive })

	const {
		setNodeRef,
		setActivatorNodeRef,
		attributes,
		listeners,
		transform,
		transition,
		dragging,
		index,
	} = useSortableItem({
		id: columnDragId(columnId),
		disabled: !reorderable,
	})

	const lifted = useKeyedValue(liftedStore, columnId)

	const columnRef = useRef<HTMLDivElement | null>(null)

	// A keyboard move keeps the focus on the handle, so the browser does not scroll
	// the column into view. A column that holds the focus scrolls when it moves.
	// The first index is no move, so a mount does not scroll the board.
	const lastIndex = useRef(index)

	useEffect(() => {
		if (index < 0 || index === lastIndex.current) return

		lastIndex.current = index

		const column = columnRef.current

		if (column?.contains(document.activeElement)) scrollWithin(column, { inline: 'nearest' })
	}, [index])

	// The droppable, the sortable, and the title read the node, so a consumer
	// `ref` joins them.
	const setColumn = useComposedRefs(setDropRef, setNodeRef, columnRef, ref)

	const titleId = useId()

	const [hasTitle, setHasTitle] = useState(false)

	const registerTitle = useCallback(() => {
		setHasTitle(true)

		return () => setHasTitle(false)
	}, [])

	// The card key check is a development diagnostic, so production carries no
	// ids and this value's identity never follows the board's data. `Kanban`
	// states that the card-facing cascade holds still through a drag, and
	// `KanbanCard` is memoized on that.
	const knownIds = process.env.NODE_ENV === 'production' ? NO_ITEMS : itemIds

	const value = useMemo(
		() => ({ registerTitle, titleId, columnRef, itemIds: knownIds }),
		[registerTitle, titleId, knownIds],
	)

	const refused = refusedColumnIds.includes(columnId)

	const generatedId = useId()

	const groupId = id ?? generatedId

	const labelledBy = ariaLabelledby ?? (!ariaLabel && hasTitle ? titleId : undefined)

	// A group with an `aria-label` gives its name through its own id.
	const nameId = labelledBy ?? (ariaLabel ? groupId : undefined)

	const drag = useMemo(
		() => ({
			columnId,
			nameId,
			readColumn: () => ({
				name: columnName(columnRef.current?.parentElement ?? null, columnId),
				rtl: isRtl(columnRef.current),
			}),
			setActivatorNodeRef,
			attributes,
			listeners,
			dragging,
			lifted,
		}),
		[columnId, nameId, setActivatorNodeRef, attributes, listeners, dragging, lifted],
	)

	return (
		<KanbanColumnContext value={value}>
			<SortableContext items={itemIds} strategy={verticalListSortingStrategy}>
				{/* A named section is a region landmark, and each column then adds one more
				    landmark to the page. A group keeps the name for the announcements
				    and adds no landmark. */}
				<Card
					{...props}
					ref={setColumn}
					id={groupId}
					bg="tint"
					role="group"
					// The move announcements read this anchor, so it comes after the
					// spread (CONVENTIONS.md §3.9).
					data-slot="kanban-column"
					data-column-id={columnId}
					data-over={dataAttr(columnId === dropColumnId)}
					data-refused={dataAttr(refused)}
					data-dragging={dataAttr(dragging)}
					data-lifted={dataAttr(lifted)}
					// The dimmed body shows the disabled board, and a dimmed column refuses
					// the held card. This state tells AT.
					aria-disabled={ariaAttr(disabled || refused)}
					// Names the column from its rendered title; an explicit name wins,
					// and the reference appears only while a title is mounted.
					aria-label={ariaLabel}
					aria-labelledby={labelledBy}
					style={{
						...style,
						transform: CSS.Translate.toString(transform) ?? style?.transform,
						transition: transition ?? style?.transition,
					}}
					className={cn(k({ lifted }).column.base, className)}
				>
					<KanbanColumnDragContext value={drag}>{children}</KanbanColumnDragContext>
				</Card>
			</SortableContext>
		</KanbanColumnContext>
	)
}
