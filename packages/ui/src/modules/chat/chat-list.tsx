'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps } from 'react'
import { useRef } from 'react'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { useA11yRoving } from '../../hooks/a11y/use-a11y-roving'
import { MarkScope } from '../../primitives/mark'
import { ChatListContext } from './context'

/**
 * Props for {@link ChatList}. The `<ul>` takes the rest. Name the list with
 * `aria-label` (for example `"Conversations"`) or `aria-labelledby`. Put
 * {@link ChatListItem} rows in `children`.
 */
export type ChatListProps = ComponentProps<'ul'> & {
	/**
	 * Whether the mark of the current row moves: it travels to the next
	 * current row, and dips on a press. Set `false` to paint it at its row with
	 * no motion. Under reduced motion, it fades to the next item and does not
	 * travel.
	 *
	 * @defaultValue true
	 */
	animate?: boolean
}

/**
 * Roving-tabindex container for a column of {@link ChatListItem} rows.
 *
 * @remarks
 * The list is a single Tab stop resting on the current conversation (the
 * row with `aria-current`: `"page"` on a link and `"true"` on a button), else
 * the first item. While an item holds focus,
 * Up/Down arrows rove between items, and Left/Right rove into that row's action
 * controls and back. The actions stay out of the Tab order, so Tab always
 * re-enters on an item. Establishes the list context, so nested items render
 * as `<li>` elements. It also opens a `MarkScope`, so the
 * mark of the current row travels between the rows of the list, and not from
 * a mark outside the list.
 */
export function ChatList({
	animate = true,
	className,
	onKeyDown,
	ref: consumerRef,
	...props
}: ChatListProps) {
	const ref = useRef<HTMLUListElement>(null)

	// The roving model reads `ref`, so a consumer `ref` joins it.
	const setRef = useComposedRefs(ref, consumerRef)

	const handleKeyDown = useA11yRoving(ref, {
		// Only the focusable select controls are roving stops; a read-only item's
		// static `<span>` select is skipped.
		itemSelector: '[data-slot="chat-list-item-select"]:is(button,a[href]):not(:disabled)',
		manageTabIndex: true,
		activeSelector: '[aria-current]',
		row: {
			rowSelector: '[data-slot="chat-list-item"]',
			actionSelector: '[data-slot="chat-list-item-actions"] :is(button,a[href]):not(:disabled)',
		},
	})

	return (
		<MarkScope animate={animate}>
			<ChatListContext value={true}>
				<ul
					data-slot="chat-list"
					{...props}
					ref={setRef}
					className={cn('flex flex-col gap-0.5', className)}
					onKeyDown={composeEventHandlers(onKeyDown, handleKeyDown, {
						checkForDefaultPrevented: false,
					})}
				/>
			</ChatListContext>
		</MarkScope>
	)
}
