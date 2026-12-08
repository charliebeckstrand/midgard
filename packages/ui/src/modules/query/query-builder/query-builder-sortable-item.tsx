'use client'

import { ArrowUpDown } from 'lucide-react'
import type { KeyboardEvent, ReactNode } from 'react'
import { Button } from '../../../components/button'
import { Icon } from '../../../components/icon'
import type { MenuMoveItem } from '../../../components/menu/menu-move'
import { MenuMove } from '../../../components/menu/menu-move'
import { dataAttr } from '../../../core/data-attr'
import { useIntl } from '../../../primitives/intl/context'
import { SortableGrip } from '../../../primitives/sortable/sortable-grip'
import { sortableMessages } from '../../../primitives/sortable/sortable-messages'
import type { useSortableItem } from '../../../primitives/sortable/use-sortable-item'
import { k } from '../../../recipes/kata/query-builder'

/** The slots of the query builder. */
const slots = k()

/** Props for {@link QueryBuilderSortableItem}. @internal */
export type QueryBuilderSortableItemProps = {
	/** The id of the node. */
	id: string
	/** The name of the node, which labels its grip. */
	label: string
	disabled: boolean
	/** Whether the grip shows. A group with one child has no order to change. */
	handle: boolean
	/** Whether the keyboard holds the node. */
	lifted: boolean
	/** Reads the items of the move menu of the node, when the menu opens. */
	readMoves: (id: string) => MenuMoveItem[][]
	/** The id of the hidden reorder instructions. */
	describedBy: string
	/** The reorder keys of the grip. */
	onKeyDown: (id: string, event: KeyboardEvent) => void
	/** Drops a keyboard lift when the grip loses focus. */
	onBlur: () => void
	/** The pointer drag of the node, or `undefined` until the dnd-kit layer loads. */
	drag?: ReturnType<typeof useSortableItem>
	children: ReactNode
}

/**
 * One node of a group that reorders: a grip before the rule or the nested
 * group, and a move menu after it. The grip is the only drag activator, so the
 * controls of the rule do not start a drag and a touch on the rule scrolls. The
 * grip also takes the reorder keys. The move menu is the path of the drag with
 * one pointer and no drag (WCAG 2.2 SC 2.5.7).
 *
 * The node renders the same markup before and after the dnd-kit layer loads.
 * Until then, the keys and the menu move the node, and a pointer starts no
 * drag. A node that a pointer drags shows as a gap, and the overlay of the
 * builder draws its copy under the pointer.
 *
 * @internal
 */
export function QueryBuilderSortableItem({
	id,
	label,
	disabled,
	handle,
	lifted,
	readMoves,
	describedBy,
	onKeyDown,
	onBlur,
	drag,
	children,
}: QueryBuilderSortableItemProps) {
	const intl = useIntl()

	// A pointer drag shows the node as a gap, and its copy in the overlay has
	// the look of a held node.
	const dragging = drag?.dragging ?? false

	return (
		<div
			ref={drag?.setNodeRef}
			style={drag?.style}
			data-slot="query-sortable"
			data-node-id={id}
			data-dragging={dataAttr(dragging)}
			data-lifted={dataAttr(lifted)}
			className={slots.sortable.base}
		>
			{handle && (
				<SortableGrip
					data-slot="query-reorder-handle"
					aria-describedby={describedBy}
					sortable={{
						setActivatorNodeRef: drag?.setActivatorNodeRef,
						listeners: disabled
							? undefined
							: {
									...drag?.listeners,
									onKeyDown: (event: KeyboardEvent) => onKeyDown(id, event),
									onBlur,
								},
						dragging: lifted || dragging,
					}}
					label={intl.formatMessage(sortableMessages.reorderHandle, { item: label })}
					size="sm"
					disabled={disabled}
					className={k({ held: lifted }).sortable.handle}
				/>
			)}
			<div className={slots.sortable.node}>{children}</div>
			{handle && (
				<MenuMove read={() => readMoves(id)}>
					<Button
						variant="bare"
						type="button"
						data-slot="query-move-menu"
						aria-label={intl.formatMessage(sortableMessages.moveHandle, { item: label })}
						disabled={disabled}
						className={slots.sortable.menu}
					>
						<Icon icon={ArrowUpDown} />
					</Button>
				</MenuMove>
			)}
		</div>
	)
}
