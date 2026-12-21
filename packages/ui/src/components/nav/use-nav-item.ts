'use client'

import type { MouseEvent, ReactElement, ReactNode } from 'react'
import { useLayoutEffect, useRef } from 'react'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { useInitialTarget } from '../../hooks/use-initial-target'
import type { CurrentPathMatch } from '../../primitives/current/context'
import { useCurrentItem } from '../../primitives/current/use-current'
import { useCurrentPathMatch } from '../../primitives/current/use-current-path'
import { useMarkPress } from '../../primitives/mark/use-mark-press'
import { useOffcanvasClose } from '../../primitives/offcanvas/use-offcanvas-close'
import type { PolymorphicProps } from '../../primitives/polymorphic'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import { scrollWithin } from '../../utilities/scroll-within'

/**
 * Canonical props shared by nav-item-style components ({@link NavItem},
 * `SidebarItem`). {@link NavMenuItemProps} adds `value` for selection binding,
 * and `SidebarItemProps` adds `size` to `NavMenuItemProps`.
 */
export type NavItemProps = {
	/** Icon before the label. It takes the size of the density step of the item. */
	icon?: ReactElement
	/**
	 * Marks the item as current: the item takes `aria-current` and shows the
	 * mark of the current item. Omit it to let an item with a `value` read the state from
	 * the enclosing selection, or an item with an `href` read it from the
	 * `pathname` of `UIProvider`.
	 *
	 * @defaultValue `false`, or `true` when an `href` matches the `pathname` of `UIProvider` or a `value` matches the enclosing selection.
	 */
	current?: boolean
	/**
	 * How the `href` matches the `pathname` of `UIProvider`: `exact`, or `prefix`
	 * to stay current on each path under the `href`, as a section root does.
	 * @defaultValue 'exact'
	 */
	match?: CurrentPathMatch
	/** Classes for the inner button or link. The wrapper of the row does not take them. */
	className?: string
	/**
	 * Closes an enclosing offcanvas drawer on each click. Set `false` to keep the
	 * drawer open. To keep the drawer open on one click only, call
	 * `preventDefault()` in `onClick`.
	 * @defaultValue true
	 */
	closeOnClick?: boolean
	/** Rendered before the inner button, outside it; the slot can host its own interactive element (e.g. a drag handle button). Slot controls auto-step one size down; an explicit `size` prop overrides. */
	prefix?: ReactNode
	/** Rendered after the inner button, outside it; the slot can host its own interactive element (e.g. an actions button). Slot controls auto-step one size down; an explicit `size` prop overrides. */
	suffix?: ReactNode
	// `color` conflicts with `<Button>`'s variant union; `ref` differs between anchor/button branches; `prefix` is a string-typed RDFa global we repurpose as a slot.
} & PolymorphicProps<'button', 'color' | 'ref' | 'prefix'>

/**
 * Inputs to {@link useNavItem}.
 *
 * @internal
 */
type NavItemOptions = {
	current?: boolean
	/** Binds to the surrounding selection context; when set, click reports it and `current` resolves against it. */
	value?: string
	/** The link of the item. Without `current` or `value`, `current` resolves against the `pathname` of `UIProvider`. */
	href?: string
	match?: CurrentPathMatch
	closeOnClick?: boolean
	onClick?: NavItemProps['onClick']
	/** Whether the item is in a row that scrolls on the inline axis, such as a `NavBar`. */
	inRow?: boolean
}

/**
 * Shared behavior for nav-item components. Resolves the current state from an
 * explicit `current` prop, from the selection binding via `value`, or from the
 * path binding via `href`. It marks the item that is current at its mount as
 * the initial scroll target (`scroll-initial-target`), and the kata of the
 * scroller puts that item in view at the first layout. No script scrolls at the
 * mount. An item that becomes current later scrolls into view on the block axis,
 * and in a row (`inRow`) also on the inline axis.
 * It composes the click handler from the user `onClick`, the selection change, and
 * the offcanvas close. A `preventDefault()` in the user `onClick` cancels the
 * offcanvas close, and does not cancel the selection change (CONVENTIONS §3.9).
 * A Ctrl, Meta, or Alt click on a link does neither, because the chord is for
 * the browser.
 *
 * Only the wiring lives here; each consuming component owns its own markup,
 * slot names, classes, and icon sizing.
 *
 * @returns The scroll-target `ref`, resolved `current`, whether the item is the
 * initial scroll target, the `aria-current`
 * token (`'page'` on a link, `'true'` on a button), the mark
 * handle, and the composed `handleClick`.
 *
 * @internal
 */
export function useNavItem({
	current,
	value,
	href,
	match,
	closeOnClick = true,
	onClick,
	inRow = false,
}: NavItemOptions) {
	const ref = useRef<HTMLSpanElement>(null)

	const indicator = useMarkPress()
	const closeOffcanvas = useOffcanvasClose()
	// The item reads its own value, so a change renders only the item that stops
	// being current and the item that becomes current.
	const item = useCurrentItem(value)
	// The item reads its own `href`, so a navigation renders only the items whose
	// match changes.
	const onPath = useCurrentPathMatch(href, match)
	const isCurrent = current ?? (value === undefined ? onPath : item.current)

	// The item that is current at its mount is the initial scroll target, so the
	// first layout puts it in view with no script.
	const initialTarget = useInitialTarget(isCurrent)

	// Scroll once per becoming-current edge after the mount, tracked in a ref. The
	// ref starts at the current state of the mount, so the mount does not scroll:
	// CSS places that item, and a browser with no `scroll-initial-target` leaves
	// the scroller at its start. The effect also re-fires without an edge:
	// StrictMode's dev double-invoke replays layout effects for fibers that merely
	// moved (keyed list reorders), and scrolling there yanks the scroller to the
	// current item. The ref persists through those replays.
	const scrolledRef = useRef(isCurrent)

	useLayoutEffect(() => {
		if (!isCurrent) {
			scrolledRef.current = false

			return
		}

		if (scrolledRef.current || !ref.current) return

		scrolledRef.current = true

		scrollWithin(ref.current, { block: 'nearest', inline: inRow ? 'nearest' : undefined })
	}, [isCurrent, inRow])

	// The selection is the activation of the item, so a consumer
	// `preventDefault()` does not cancel it. `useOffcanvasClose` owns the rule of
	// the close. A Ctrl, Meta, or Alt click on a link is for the browser, such as
	// a new tab, so this page keeps its selection and its drawer.
	const handleClick = composeEventHandlers<MouseEvent<HTMLElement>>(
		onClick as ((event: MouseEvent<HTMLElement>) => void) | undefined,
		(event) => {
			if (href && hasBrowserModifier(event)) return

			if (value !== undefined) item.onValueChange?.(value)

			if (closeOnClick) closeOffcanvas(event)
		},
		{ checkForDefaultPrevented: false },
	)

	// A link marks the current page, and a button marks the current view in the
	// page.
	const currentKind = href ? 'page' : 'true'

	const ariaCurrent: 'page' | 'true' | undefined = isCurrent ? currentKind : undefined

	return { ref, current: isCurrent, initialTarget, ariaCurrent, indicator, handleClick }
}
