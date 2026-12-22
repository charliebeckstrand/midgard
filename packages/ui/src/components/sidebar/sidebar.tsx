'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps } from 'react'
import { use, useRef } from 'react'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import { useA11yRoving } from '../../hooks/a11y/use-a11y-roving'
import { useSharedCurrent } from '../../primitives/current/context'
import { CurrentRoot } from '../../primitives/current/current-root'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages } from '../../primitives/intl/intl-messages'
import { MarkScope } from '../../primitives/mark'
import { OffcanvasContext } from '../../primitives/offcanvas/context'
import { k } from '../../recipes/kata/sidebar'
import { SidebarMiniContext } from './context'

const messages = defineMessages({
	label: {
		id: 'ui.sidebar.label',
		defaultMessage: 'Sidebar',
		description:
			'The name of the navigation landmark at the side of a page, which a screen reader speaks with its role.',
	},
})

/** Props for {@link Sidebar}: the active `value` and a change callback, the `mini` rail toggle, plus native `<nav>` attributes (less `onChange` and `defaultValue`). */
export type SidebarProps = Omit<
	ComponentProps<'nav'>,
	'aria-label' | 'onChange' | 'defaultValue'
> & {
	/** Controlled active value. Pair it with `onValueChange`. */
	value?: string | null
	/** Initial active value when uncontrolled. */
	defaultValue?: string
	/** Fires when the active value changes. */
	onValueChange?: (value: string | null) => void
	/**
	 * The accessible name of the landmark. Give each navigation landmark its
	 * own name when a page shows more than one.
	 * @defaultValue `'Sidebar'`, in the language of the reader.
	 */
	'aria-label'?: string
	/**
	 * Collapses to an icon rail: labels turn `sr-only`, affixes and item actions
	 * hide, and items gain a hover tooltip naming the label. In the drawer of a
	 * `SidebarLayout`, and in the sheet that its "Open navigation" button opens,
	 * the sidebar keeps its full layout. The rail shows wherever else the sidebar
	 * renders, so the `layout` of the `SidebarLayout` decides where it shows.
	 * @defaultValue false
	 */
	mini?: boolean
	/**
	 * Whether the mark of the current item moves: it travels to the next
	 * current item, and dips on a press. Set `false` to paint it at its item
	 * with no motion. Under reduced motion, it fades to the next item and does not travel.
	 *
	 * @defaultValue true
	 */
	animate?: boolean
}

/**
 * A vertical navigation landmark with arrow-key navigation. It has a true
 * roving-tabindex keyboard model. The item list is a single Tab stop, Up/Down
 * arrows move focus between items, and Left/Right rove into an item's
 * prefix/suffix actions. The resting stop sits on the current item
 * (`aria-current`), falling back to the first item. Scopes the `Mark`
 * of the current item. Like `Nav`, it marks the item of its active `value`
 * as current, so a sidebar that switches views in the page needs no state of
 * its own.
 *
 * @remarks
 * The `<nav>` takes no composite role, so AT does not announce the arrow keys.
 * The model stays, because a change to one Tab stop for each item is a change in
 * behavior. Each item stays reachable: Tab enters the list at the resting stop,
 * and the arrow keys move from there. Tell the reader about the arrow keys in
 * the content of the page when the readers need the hint.
 *
 * The sidebar scrolls on the vertical axis only. It never scrolls on the
 * horizontal axis: content that is too wide clips, and a `SidebarLabel` that is
 * too long truncates.
 *
 * Content that has to differ between the full sidebar and the mini rail reads
 * the resolved state with {@link useSidebarMini}, from a component inside the
 * sidebar. The state needs no width, so the server renders it too.
 */
export function Sidebar({
	'aria-label': ariaLabel,
	value,
	defaultValue,
	onValueChange,
	mini = false,
	animate = true,
	className,
	children,
	onKeyDown,
	ref: consumerRef,
	...props
}: SidebarProps) {
	const intl = useIntl()

	const ref = useRef<HTMLElement>(null)

	// A consumer ref joins the roving ref instead of replacing it (CONVENTIONS.md §3.9).
	const composedRef = useComposedRefs(ref, consumerRef)

	const handleKeyDown = useA11yRoving(ref, {
		itemSelector: '[data-slot="sidebar-item-inner"]:not(:disabled)',
		// Nav is a single Tab stop; the resting position is the current item.
		manageTabIndex: true,
		activeSelector: '[aria-current]',
		/**
		 * Affix actions inside items (prefix/suffix buttons and links) join the
		 * keyboard model on the cross axis. Left/Right rove through the focused row's
		 * controls, while the actions stay out of the Tab order.
		 */
		row: {
			rowSelector: '[data-slot="sidebar-item"]',
			actionSelector:
				'[data-slot="sidebar-item-prefix"] :is(button,a[href]):not(:disabled), [data-slot="sidebar-item-suffix"] :is(button,a[href]):not(:disabled)',
		},
	})

	// The drawer of a layout and its modal sheet hold the full sidebar. Only they
	// provide the offcanvas close handle, so the handle tells the sidebar that it
	// is in one of them. The panel and the peek of a pointer show the rail.
	const resolvedMini = mini && use(OffcanvasContext) === null

	// A `SidebarLayout` renders a copy of the sidebar in each of its surfaces. An
	// uncontrolled sidebar there keeps its value in the layout, so each copy marks
	// the same item. The layout gives the value to the sidebar alone, so a root
	// beside or inside it keeps its own value.
	const shared = useSharedCurrent()

	return (
		<CurrentRoot
			value={value}
			defaultValue={defaultValue}
			onValueChange={onValueChange}
			shared={shared}
		>
			<MarkScope animate={animate}>
				<SidebarMiniContext value={resolvedMini}>
					<nav
						ref={composedRef}
						data-slot="sidebar"
						data-mini={dataAttr(resolvedMini)}
						aria-label={ariaLabel ?? intl.formatMessage(messages.label)}
						className={cn(k().base, className)}
						// Roving is a keyboard model no consumer switches off, so a consumer's
						// preventDefault() does not cancel it (CONVENTIONS.md §3.9).
						onKeyDown={composeEventHandlers(onKeyDown, handleKeyDown, {
							checkForDefaultPrevented: false,
						})}
						{...props}
					>
						{children}
					</nav>
				</SidebarMiniContext>
			</MarkScope>
		</CurrentRoot>
	)
}
