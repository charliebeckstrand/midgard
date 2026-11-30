'use client'

import { useComposedRefs } from 'motion/react'
import { type ComponentProps, use, useRef } from 'react'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import { useA11yRoving } from '../../hooks/a11y/use-a11y-roving'
import { ActiveIndicatorScope } from '../../primitives/active-indicator/active-indicator'
import {
	CurrentContext,
	CurrentStoreContext,
	useSharedCurrent,
} from '../../primitives/current/context'
import { useCurrentState } from '../../primitives/current/use-current-state'
import { useCurrentStore } from '../../primitives/current/use-current-store'
import { defineMessages } from '../../primitives/intl/intl-messages'
import { useIntl } from '../../primitives/intl/use-intl'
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
	 * `SidebarLayout` the sidebar keeps its full layout, so the drawer is
	 * unaffected. The rail shows wherever else the sidebar renders, so the
	 * `layout` of the `SidebarLayout` decides where it shows.
	 * @defaultValue false
	 */
	mini?: boolean
}

/**
 * A vertical navigation landmark with arrow-key navigation. It has a true
 * roving-tabindex keyboard model. The item list is a single Tab stop, Up/Down
 * arrows move focus between items, and Left/Right rove into an item's
 * prefix/suffix actions. The resting stop sits on the current item
 * (`aria-current`), falling back to the first item. Establishes an
 * active-indicator scope. Like `Nav`, it marks the item of its active `value`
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

	// The drawer of a layout holds the full sidebar. It is the one place that
	// provides the offcanvas close handle, so the handle tells the sidebar that
	// it is in the drawer. The panel and the floating sheet show the rail.
	const resolvedMini = mini && use(OffcanvasContext) === null

	// A `SidebarLayout` renders a copy of the sidebar in each of its surfaces. An
	// uncontrolled sidebar there keeps its value in the store of the layout, so
	// each copy marks the same item. Before the first change, `defaultValue`
	// gives the value.
	const shared = useSharedCurrent()

	const sharedValue = value === undefined && shared !== undefined ? shared : undefined

	// The same current-item cascade as Nav, so a `SidebarItem` with a `value`
	// binds to it as a `NavItem` binds to its Nav.
	const context = useCurrentState(
		sharedValue
			? {
					value: sharedValue.value === undefined ? defaultValue : sharedValue.value,
					onValueChange: (next) => {
						sharedValue.setValue(next)

						onValueChange?.(next)
					},
				}
			: { value, defaultValue, onValueChange },
	)

	// Each item reads its own value from the store, so a change renders only the
	// item that stops being current and the item that becomes current.
	const store = useCurrentStore(context)

	return (
		<CurrentContext value={context}>
			<CurrentStoreContext value={store}>
				<ActiveIndicatorScope>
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
				</ActiveIndicatorScope>
			</CurrentStoreContext>
		</CurrentContext>
	)
}
