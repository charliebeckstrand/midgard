'use client'

import { useClick, useInteractions } from '@floating-ui/react'
import type { KeyboardEvent, MouseEvent } from 'react'
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef } from 'react'
import { isVirtualClick } from '../../core/virtual-click'
import { queryItems } from '../../hooks/a11y/use-a11y-roving'
import { useControllableFlag } from '../../hooks/use-controllable'
import { useMediaQuery } from '../../hooks/use-media-query'
import { useFloatingDisclosure } from '../../primitives/floating/use-floating-disclosure'
import { PHONE_QUERY } from '../../utilities/media-query'
import { isNativeContextMenuRequest } from '../../utilities/native-context-menu'
import type { MenuProps } from './menu'
import { MENU_ROW_SELECTOR, snapMenuHeight } from './menu-viewport-utilities'

/** Navigable menu items: each row, excluding disabled rows. @internal */
export const MENUITEM_SELECTOR = `${MENU_ROW_SELECTOR}:not([data-disabled])`

/**
 * The first row of a menu panel. A key opens a menu on its first row, as the
 * menu button pattern of the APG tells. Each form of the panel gives it as the
 * arrival target: the floating panel, the submenu panel, and the sheet.
 *
 * @param panel - The menu panel.
 * @returns The first enabled row, or `null` when the menu has none.
 * @internal
 */
export function firstMenuRow(panel: HTMLElement): HTMLElement | null {
	return queryItems(panel, MENUITEM_SELECTOR)[0] ?? null
}

type MenuStateOptions = Pick<
	MenuProps,
	| 'open'
	| 'defaultOpen'
	| 'onOpenChange'
	| 'placement'
	| 'size'
	| 'sheet'
	| 'disabled'
	| 'keepFocus'
>

/**
 * A position-only virtual reference for a right-click menu: a zero-size point at
 * the cursor that rides `element` as it scrolls. `contextElement` ties it to the
 * right-clicked element, so `autoUpdate` tracks that element's scroll container.
 * The cursor offset captured on the first read holds the menu at the same
 * spot within it. Set via `setPositionReference`, never `setReference`, so the
 * element is not floating-ui's dismissal reference. A press on it dismisses the
 * menu like any other outside press. Falls back to a fixed viewport point when
 * the right-click resolves to no element.
 *
 * @internal
 */
function cursorAnchor(element: Element | null, clientX: number, clientY: number) {
	let offsetX: number | null = null
	let offsetY: number | null = null

	return {
		contextElement: element ?? undefined,
		getBoundingClientRect() {
			const rect = element?.getBoundingClientRect()

			const baseX = rect?.x ?? clientX
			const baseY = rect?.y ?? clientY

			// Capture the cursor's offset within the element on the first read, then
			// subtract it on every tick so the point rides the element as it scrolls.
			offsetX ??= baseX - clientX
			offsetY ??= baseY - clientY

			const x = baseX - offsetX
			const y = baseY - offsetY

			return { width: 0, height: 0, x, y, top: y, right: x, bottom: y, left: x }
		},
	}
}

/**
 * Whether a key opened a menu. Floating UI records the event of each open. A
 * key gives a keydown or a keyup, or the click that a button fires for Enter
 * and Space ({@link isVirtualClick}). A screen reader press, also a TalkBack double
 * tap, is such a click too, so it opens the menu on its first row as a key does. A press of
 * the pointer is not virtual. An open with no event, such as a controlled
 * `open`, is not a key open.
 *
 * @internal
 */
function isKeyOpen(event: Event | undefined): boolean {
	return event instanceof KeyboardEvent || (event instanceof MouseEvent && isVirtualClick(event))
}

/**
 * Whether a keydown is the keyboard request for a context menu: the ContextMenu
 * key, or Shift+F10. The browser then fires `contextmenu` at the focused element.
 *
 * @internal
 */
function isContextMenuKey(event: KeyboardEvent): boolean {
	return event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)
}

/**
 * Whether `target` lies in a menu panel that `surface` does not hold in its DOM.
 * That is a panel the menu of the surface portaled: its own panel, or the panel
 * of a submenu. A press there belongs to the open menu, and never opens the
 * menu again from the surface.
 *
 * @internal
 */
export function inPortaledPanel(target: EventTarget | null, surface: EventTarget | null): boolean {
	const panel = target instanceof Element ? target.closest('[role="menu"]') : null

	return panel !== null && surface instanceof Node && !surface.contains(panel)
}

/**
 * Disclosure, positioning, and density state for {@link Menu}, split into a
 * `state`/`actions` pair plus the handlers of the context surface and an
 * `isContextSurface` flag. The right-click `handleContextMenu` opens the menu. The
 * `handleContextKeyDown` and `handleContextPointerDown` captures tell a keyboard
 * open from a pointer open, and only a keyboard open restores focus on close.
 * Drives all three menu modes. A `placement` gives the dropdown. A
 * `defaultOpen` with no `placement` gives the static inline menu. Neither one
 * gives the right-click context menu, a position-only {@link cursorAnchor}
 * that opens at the cursor yet tracks the right-clicked element on scroll.
 *
 * @internal
 * @see {@link useFloatingDisclosure}
 */
export function useMenuRoot({
	open: openProp,
	defaultOpen = false,
	onOpenChange,
	placement,
	size,
	sheet = true,
	disabled = false,
	keepFocus = false,
}: MenuStateOptions) {
	const isDropdown = placement !== undefined

	const phone = useMediaQuery(PHONE_QUERY)

	const isSheet = isDropdown && sheet && phone

	const isStatic = defaultOpen !== false && !isDropdown

	// Only a true right-click context menu wires `onContextMenu`. A static menu is
	// also `!isDropdown`, but suppressing its native context menu (via
	// `handleContextMenu`'s preventDefault) buys nothing: its panel is already open.
	const isContextMenu = !isDropdown && !isStatic

	// A disabled context menu keeps its wrapper, so the content under it keeps its
	// state. It wires no surface and does not open, so the native menu of the
	// browser opens. A dropdown and a static menu ignore the flag.
	const suppressed = isContextMenu && disabled

	// The trigger (`aria-haspopup="menu"`) and the panel (`role="menu"`) carry
	// their own roles. The disclosure takes no role, because floating-ui's
	// `useRole` double-stamps the positioning wrapper. `menuId` wires the trigger's
	// `aria-controls` to the real menu panel.
	const menuId = useId()

	const [open, setOpenFlag] = useControllableFlag({
		value: openProp,
		defaultValue: defaultOpen !== false,
		onValueChange: onOpenChange,
	})

	const triggerRef = useRef<HTMLElement | null>(null)

	// With `keepFocus`, the element that had the focus as the menu opened, such
	// as a field. A close gives the focus back to it, and not to the trigger,
	// when a row took the focus, as the hover of a mouse does.
	const focusOrigin = useRef<HTMLElement | null>(null)

	// A layout effect, so the focus return of the disclosure, a passive effect,
	// reads the element at the open.
	useLayoutEffect(() => {
		if (open && keepFocus && document.activeElement instanceof HTMLElement) {
			focusOrigin.current = document.activeElement
		}
	}, [open, keepFocus])

	const { setOpen, close, refs, floatingStyles, context, getReference, dismiss } =
		useFloatingDisclosure({
			open,
			onOpenChange: setOpenFlag,
			returnFocusTo: keepFocus ? focusOrigin : triggerRef,
			placement: placement ?? 'bottom-start',
			matchReferenceWidth: isDropdown,
			// A menu taller than the space on its side of the trigger shrinks into
			// that space and scrolls, instead of running off the screen. The cut
			// falls at the middle of a row, so the clipped row shows the overflow.
			fitHeight: snapMenuHeight,
			// A static menu renders inline and stays visible: `MenuContent` gates
			// the panel on `isStatic`, not on `open`. Left dismissable it would take
			// a slot on the shared Escape stack, report a close that changes nothing,
			// and swallow the press meant for an enclosing Dialog.
			dismissable: !isStatic,
			// The gate refuses each other close of a static menu. Its submenus open
			// only while the menu is open.
			gate: (next) => (next ? !suppressed : !isStatic),
		})

	// A context menu that turns off while open closes before the paint. Thus it
	// does not open again when it turns back on. The close runs in a layout
	// effect, not in the render, because `setOpen` calls the `onOpenChange` of
	// the caller, and the caller can set its own state there. The gate above
	// refuses an open while the menu is off, so the effect cannot open it again.
	useLayoutEffect(() => {
		if (suppressed && open) setOpen(false)
	}, [suppressed, open, setOpen])

	// Tab in a dropdown closes the menu and goes on from the trigger
	// (`MenuContent`). Routing through `context.onOpenChange` with `'focus-out'`
	// records the reason so the disclosure's focus-return effect leaves focus where
	// the Tab is carrying it (forward to the next tabbable, back with Shift+Tab)
	// instead of snapping it back to the trigger and swallowing the keystroke.
	//
	// The handler, not `context`: floating-ui rebuilds the context
	// object on every reposition, and this callback feeds the `actions` memo that
	// backs `MenuActionsContext`. Depending on the whole object would therefore
	// re-identify that context on each `autoUpdate` tick and re-render every
	// `MenuItem` under it. The handler itself holds one identity for the mount
	// (floating-ui keeps it as an effect event), and so does `dataRef`, so naming
	// those two alone is safe.
	const { onOpenChange: changeOpen, dataRef } = context

	const dismissToTab = useCallback(
		(event: Event) => changeOpen(false, event, 'focus-out'),
		[changeOpen],
	)

	// A dropdown that starts open has no event that opened it. `defaultOpen`
	// tells if a key caused the mount.
	const mountedByKey = useRef(defaultOpen === 'key')

	// A context menu has no trigger. `openAt` lends `triggerRef` the element that
	// held focus at a keyboard open, and the focus restore of the disclosure reads
	// it in an earlier effect. Release it here.
	//
	// The effect also drops the record of the event that opened the menu, and
	// the record of `defaultOpen`. A row and the Close button of a sheet close
	// the menu through `close`, which does not go through Floating UI, so the
	// record stays otherwise. A later open with no event, such as a controlled
	// `open`, then reads it as a key.
	useEffect(() => {
		if (open) return

		dataRef.current.openEvent = undefined

		mountedByKey.current = false

		if (isContextMenu) triggerRef.current = null
	}, [open, isContextMenu, dataRef])

	// Whether a key opened the menu. A key opens the menu on its first row,
	// as the menu button pattern of the APG tells (`firstMenuRow`). A press of
	// the pointer opens it with the focus on the panel and no active row. With
	// `keepFocus`, the focus does not move. A dropdown reads the event that opened it, or `defaultOpen` when it starts
	// open. A context menu has a `triggerRef` only after a keyboard open
	// (`openAt`).
	const openedByKey = useCallback(() => {
		if (isContextMenu) return triggerRef.current !== null

		return mountedByKey.current || isKeyOpen(dataRef.current.openEvent)
	}, [isContextMenu, dataRef])

	// Toggling the menu is floating-ui's, not the trigger's: `useClick` supplies
	// the keyboard activation a cloned non-button child never gets from the
	// browser, plus the main-button guard and `stickIfOpen`. `MenuTrigger` keeps
	// its own auto-repeat guard, which `useClick` has no equivalent for.
	const click = useClick(context)

	const { getReferenceProps, getFloatingProps } = useInteractions([click, dismiss])

	// The element that held focus at the last context-menu key on the surface. A
	// keyboard open restores focus to it on close, as the grid does. A pointer
	// open restores nothing, so focus stays where the user put it.
	const keyboardOpener = useRef<HTMLElement | null>(null)

	// Anchor the menu at a point while tracking `element` as it (or a scroll
	// container) scrolls, but as the *position* reference only, never floating-ui's
	// `reference`. Registering the element as the reference (`setReference`, the
	// `useClientPoint` route) would exempt it from outside-press dismissal, so a
	// left-click on the very element the menu was opened from could not close it; a
	// position-only anchor keeps it a normal outside-press target.
	//
	// Each open also sets the focus restore target. A context menu has no trigger,
	// so `triggerRef` holds the keyboard opener, or null after a pointer open.
	const openAt = useCallback(
		(element: Element | null, clientX: number, clientY: number) => {
			refs.setPositionReference(cursorAnchor(element, clientX, clientY))

			if (isContextMenu) triggerRef.current = keyboardOpener.current

			keyboardOpener.current = null

			setOpen(true)
		},
		[setOpen, refs, isContextMenu],
	)

	const handleContextMenu = useCallback(
		(event: MouseEvent) => {
			// Ctrl + secondary-button click yields to the browser's native menu; bail
			// before `preventDefault` (below) so it is not suppressed. Shared with the
			// grid's own delegation surface via {@link isNativeContextMenuRequest}.
			if (isNativeContextMenuRequest(event)) return

			event.preventDefault()

			// This surface handles the event, so an enclosing context surface must
			// not open its menu for the same event. The grid surface does the same.
			event.stopPropagation()

			// The menu panel and each submenu panel are portaled out of the DOM but
			// stay React children of this wrapper, so their own contextmenu events
			// bubble back here. A right-click inside an open panel must not re-anchor
			// or reposition the menu: anchoring to an element within a floating panel
			// would make the menu chase its own moving rect, jittering it across the
			// screen. Suppress the native menu (above) and leave the panel where it is.
			if (inPortaledPanel(event.target, event.currentTarget)) return

			openAt(event.target instanceof Element ? event.target : null, event.clientX, event.clientY)
		},
		[openAt],
	)

	// The surface takes the keydown in the capture phase, so a handler below it
	// cannot stop the key first. A context-menu key records the focused element
	// for `openAt`, and every other key clears the record.
	const handleContextKeyDown = useCallback((event: KeyboardEvent) => {
		keyboardOpener.current =
			isContextMenuKey(event) && event.target instanceof HTMLElement ? event.target : null
	}, [])

	// A pointer press comes before each pointer `contextmenu` event. It clears the
	// record of a key that opened no menu, so the pointer open does not restore.
	const handleContextPointerDown = useCallback(() => {
		keyboardOpener.current = null
	}, [])

	const state = useMemo(
		() => ({
			open,
			menuId,
			isDropdown,
			isSheet,
			floatingStyles,
			getReferenceProps,
			getFloatingProps,
			size,
		}),
		[open, menuId, isDropdown, isSheet, floatingStyles, getReferenceProps, getFloatingProps, size],
	)

	const actions = useMemo(
		() => ({
			setOpen,
			close,
			dismissToTab,
			openedByKey,
			static: isStatic,
			keepFocus,
			triggerRef,
			setReference: refs.setReference,
			setFloating: refs.setFloating,
			getReference,
			openAt,
		}),
		[
			setOpen,
			close,
			dismissToTab,
			openedByKey,
			isStatic,
			keepFocus,
			refs.setReference,
			refs.setFloating,
			getReference,
			openAt,
		],
	)

	return {
		state,
		actions,
		handleContextMenu,
		handleContextKeyDown,
		handleContextPointerDown,
		isContextSurface: isContextMenu && !suppressed,
	}
}
