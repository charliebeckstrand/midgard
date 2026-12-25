'use client'

import { useComposedRefs } from 'motion/react'
import { useEffect } from 'react'
import type { CardTitleProps } from '../../components/card'
import { CardTitle } from '../../components/card'
import { Tooltip, TooltipContent, TooltipTrigger } from '../../components/tooltip'
import { cn } from '../../core/cn'
import { useKeyboardFocusWithin } from '../../hooks/use-keyboard-focus-within'
import { useTruncation } from '../../hooks/use-truncation'
import { k } from '../../recipes/kata/kanban'
import { useKanbanColumnContext } from './context'

/**
 * Props for {@link KanbanColumnTitle}: the props of a `CardTitle`, without `id`
 * and `size`. The column names its group through the id of the title, so the
 * title sets it. The title takes the step of the nearest density scope.
 */
export type KanbanColumnTitleProps = Omit<CardTitleProps, 'id' | 'size'>

/**
 * Title heading for a {@link KanbanColumn}: a `CardTitle`, at `level` 3 by
 * default. It registers with the column while mounted, so the column group
 * names itself through `aria-labelledby`.
 *
 * A long title truncates to one line. While it truncates, a hover of the
 * title, and a keyboard focus in the column, show the full title in a tooltip
 * (WCAG 1.4.10). The title is not focusable, so the keyboard reaches it
 * through the handle and the cards of the column. This is the reveal of the title of a
 * dashboard tile. The title names the column, so the tooltip adds no
 * description.
 *
 * @remarks Client component.
 */
export function KanbanColumnTitle({ className, ref, children, ...props }: KanbanColumnTitleProps) {
	const { registerTitle, titleId, columnRef } = useKanbanColumnContext()

	useEffect(() => registerTitle(), [registerTitle])

	// The column arms the measure: a focus that shows the reveal is on a handle or a card of the column.
	const [truncationRef, truncated] = useTruncation<HTMLHeadingElement>({ armRef: columnRef })

	const setTitle = useComposedRefs<HTMLHeadingElement>(ref, truncationRef)

	const held = useKeyboardFocusWithin(columnRef, truncated)

	return (
		<Tooltip echo disabled={!truncated} open={held}>
			<TooltipTrigger>
				<CardTitle
					data-slot="kanban-column-title"
					{...props}
					ref={setTitle}
					// The column group refers to this id, so it comes after the spread.
					id={titleId}
					className={cn(k().column.title, className)}
				>
					{children}
				</CardTitle>
			</TooltipTrigger>

			<TooltipContent>{children}</TooltipContent>
		</Tooltip>
	)
}
