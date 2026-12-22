'use client'

import type { HTMLAttributes, MouseEvent, ReactNode, Ref } from 'react'
import { useRef } from 'react'
import { useNavItem } from '../../components/nav/use-nav-item'
import { Tooltip, TooltipContent, TooltipTrigger } from '../../components/tooltip'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import { useTruncation } from '../../hooks/use-truncation'
import { useLink } from '../../primitives/link/context'
import { Mark } from '../../primitives/mark'
import { useMarkLabel } from '../../primitives/mark/context'
import { k } from '../../recipes/kata/chat-list-item'
import { hasContent } from '../../utilities/children'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import { useInChatList } from './context'

/**
 * Props for {@link ChatListItem}. The row takes the rest: an `<li>` in a
 * {@link ChatList}, or else a `<div>`. `title` is the content of the row.
 * `href` links the conversation, and `onSelect` selects it.
 */
export type ChatListItemProps = Omit<HTMLAttributes<HTMLElement>, 'title' | 'onSelect'> & {
	/**
	 * Conversation title; the primary line, truncated to one line. While it
	 * truncates, a hover of the row and a keyboard focus of the select region
	 * show the full title in a tooltip.
	 */
	title: ReactNode
	/** Secondary line under the title (e.g. the last message), truncated. */
	preview?: ReactNode
	/**
	 * Marks this row as the open conversation: the select region takes
	 * `aria-current`, and the row shows the `Mark` that travels between rows.
	 * Omit it to let a row with an `href` read the state from the `pathname` of
	 * `UIProvider`.
	 * @defaultValue `false`, or `true` when the `href` matches the `pathname` of `UIProvider`.
	 */
	current?: boolean
	/**
	 * The link of the conversation. When set, the title/preview region is a
	 * link, through the link component of the app.
	 */
	href?: string
	/**
	 * Fires when the user selects this conversation. Without `href`, the
	 * title/preview region is then a button. With `href`, it fires on a plain
	 * click of the link, and not on a Ctrl, Meta, or Alt click, which is for the
	 * browser.
	 */
	onSelect?: () => void
	/**
	 * Closes an enclosing offcanvas drawer when the user selects the row. Set
	 * `false` to keep the drawer open.
	 * @defaultValue true
	 */
	closeOnSelect?: boolean
	/**
	 * Trailing controls, such as a delete button. They are a sibling of the
	 * select region, so no control nests inside another.
	 */
	actions?: ReactNode
}

/**
 * A single conversation row for a chat list or sidebar: a `title` over an
 * optional `preview`, and trailing `actions`.
 *
 * @remarks
 * The title and preview region is a link with `href`, through the link
 * component of the app. Without `href`, it is a `<button>` that calls
 * `onSelect` when it is provided, otherwise a static `<span>`. Each one carries
 * `aria-current`: `"page"` on a link, and `"true"` on a button or a span. The
 * hit area of the link or the button stretches across the whole row through a
 * pointer-capturing `::after`. A click on the padding or the gap of the row
 * thus also selects. `actions` render beside the select region, not in it, and
 * sit above the overlay to stay clickable. A control such as a delete button
 * therefore never nests inside the select control (nested-interactive markup).
 *
 * A select closes an enclosing offcanvas drawer, such as the sidebar of a
 * layout on a phone (`closeOnSelect`). A click of a `SidebarItem` or a
 * `NavItem` does the same (`closeOnClick`). A Ctrl, Meta, or Alt click on a
 * link is for the browser, so the drawer stays open.
 *
 * While the title truncates, a hover of the row and a keyboard focus of the
 * select region show the full title in a tooltip (WCAG 1.4.10). The select
 * region triggers it, because the overlay of the select region takes the pointer off
 * the title. The title is in the name of the link or the button, so the tooltip adds no
 * description. The preview has no tooltip: the conversation shows the message.
 *
 * The open conversation (`current`) gets `aria-current` and a `Mark` that
 * travels between rows as the selection moves, as `SidebarItem` does. A press
 * on the row dips the mark. A row that becomes current after its mount scrolls
 * into view in its nearest scroll container. A row that is current at its
 * mount does not scroll, because the list has no scroll container of its own.
 * The mark travels only from a mark of the nearest `MarkScope`. {@link ChatList}
 * opens one, so its rows travel to each other and not from a mark outside the
 * list. On the mark, the preview takes the muted ink of the mark, which
 * clears 4.5:1 on its fill.
 *
 * Inside a {@link ChatList}, the row is an `<li>` and joins the roving-tabindex
 * keyboard model of the list. Standalone, it is a `<div>`.
 *
 * `actions` render in a slot scope, one step below the nearest density scope:
 * `sm` at `md`. A passed-in `Button` therefore needs no explicit `size` to
 * match.
 */
export function ChatListItem({
	title,
	preview,
	current,
	href,
	onSelect,
	closeOnSelect,
	actions,
	className,
	onPointerDown,
	onPointerUp,
	onPointerLeave,
	...props
}: ChatListItemProps) {
	const { component: LinkComponent } = useLink()

	// A chord on a link is for the browser, such as a new tab, so the row does
	// not select in this page.
	const select = onSelect
		? (event: MouseEvent<HTMLElement>) => {
				if (href && hasBrowserModifier(event)) return

				onSelect()
			}
		: undefined

	const {
		ref: itemRef,
		current: isCurrent,
		ariaCurrent,
		indicator: { ref: indicatorRef, tapHandlers },
		handleClick,
	} = useNavItem({ current, href, closeOnClick: closeOnSelect, onClick: select })

	// Inside a ChatList the row is a list item; standalone it is a plain row.
	const inList = useInChatList()

	const Wrapper = inList ? 'li' : 'div'

	const slots = k({ overlay: href !== undefined || onSelect !== undefined })

	// The select region triggers the reveal, so its contact, not the contact of the title, arms the measure.
	const selectRef = useRef<HTMLElement>(null)

	const [titleRef, truncated] = useTruncation<HTMLSpanElement>({ armRef: selectRef })

	// The preview changes its ink on the mark, so it is a label of the mark.
	const markLabel = useMarkLabel(isCurrent)

	const body = (
		<>
			<span ref={titleRef} className={slots.title}>
				{title}
			</span>
			{hasContent(preview) && (
				<span {...markLabel} className={slots.preview}>
					{preview}
				</span>
			)}
		</>
	)

	// A link with `href`, a button with `onSelect`, and a static span otherwise.
	let selectRegion: ReactNode

	if (href !== undefined) {
		selectRegion = (
			<LinkComponent
				href={href}
				data-slot="chat-list-item-select"
				aria-current={ariaCurrent}
				onClick={handleClick}
				className={slots.select}
			>
				{body}
			</LinkComponent>
		)
	} else if (onSelect) {
		selectRegion = (
			<button
				type="button"
				data-slot="chat-list-item-select"
				aria-current={ariaCurrent}
				onClick={handleClick}
				className={slots.select}
			>
				{body}
			</button>
		)
	} else {
		selectRegion = (
			<span
				data-slot="chat-list-item-select"
				aria-current={ariaAttr(isCurrent)}
				className={slots.select}
			>
				{body}
			</span>
		)
	}

	return (
		<Wrapper
			{...props}
			ref={itemRef as Ref<HTMLLIElement & HTMLDivElement>}
			onPointerDown={composeEventHandlers(onPointerDown, tapHandlers.onPointerDown)}
			// The release always runs, so a dip never stays on the mark.
			onPointerUp={composeEventHandlers(onPointerUp, tapHandlers.onPointerUp, {
				checkForDefaultPrevented: false,
			})}
			onPointerLeave={composeEventHandlers(onPointerLeave, tapHandlers.onPointerLeave, {
				checkForDefaultPrevented: false,
			})}
			// The keyboard navigation of ChatList selects the anchor, so it comes after the spread.
			data-slot="chat-list-item"
			data-current={dataAttr(isCurrent)}
			className={cn(slots.base, className)}
		>
			<Tooltip echo disabled={!truncated}>
				<TooltipTrigger ref={selectRef}>{selectRegion}</TooltipTrigger>

				<TooltipContent>{title}</TooltipContent>
			</Tooltip>

			{hasContent(actions) && (
				<div data-slot="chat-list-item-actions" data-density="slot" className={slots.actions}>
					{actions}
				</div>
			)}

			{isCurrent && <Mark ref={indicatorRef} className={slots.indicator} />}
		</Wrapper>
	)
}
