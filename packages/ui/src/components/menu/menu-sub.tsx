'use client'

import type { OpenChangeReason } from '@floating-ui/react'
import { useInteractions } from '@floating-ui/react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import type { FocusEvent, KeyboardEvent, MouseEvent, ReactElement, ReactNode } from 'react'
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { isVirtualClick } from '../../core/virtual-click'
import { logicalArrowKey } from '../../hooks/a11y/logical-arrow'
import { useReportedChange } from '../../hooks/use-reported-change'
import { useStableEvent } from '../../hooks/use-stable-event'
import { FloatingSurface } from '../../primitives/floating/floating-surface'
import { useFloatingDeferredReference } from '../../primitives/floating/use-floating-deferred-reference'
import { useFloatingDisclosure } from '../../primitives/floating/use-floating-disclosure'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { keepFocusOnPress } from '../../primitives/focus/focus-press'
import { useResolvedGlass } from '../../primitives/glass/context'
import { PopoverPanel } from '../../primitives/popover/popover-panel'
import { k } from '../../recipes/kata/menu'
import { containsThroughPortals } from '../../utilities/floating-portal-registry'
import { isHeldActivation } from '../../utilities/keyboard-navigation'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import { Icon } from '../icon'
import {
	MenuSubLevelContext,
	useMenuActions,
	useMenuGlass,
	useMenuOpenSub,
	useMenuPointer,
	useMenuState,
	useMenuSubLevel,
} from './context'
import { MenuPointerLevel } from './menu-pointer-level'
import { MenuViewport } from './menu-viewport'
import { snapMenuHeight } from './menu-viewport-utilities'
import { MenuLabel } from './slots'
import { MENUITEM_SELECTOR, firstMenuRow } from './use-menu-root'
import { useMenuRowPointer } from './use-menu-row-pointer'

/** The slots of a menu panel. */
const panel = k()

/**
 * Keys that open a submenu from its roved parent row, in addition to the
 * forward arrow (see {@link opensSubmenu}).
 *
 * @internal
 */
const OPEN_KEYS = ['Enter', ' ']

/**
 * Whether `event` opens the submenu of the parent row `row`: Enter, Space, or
 * ArrowRight (ArrowLeft in a right-to-left menu), as in the WAI-ARIA APG menu
 * pattern. The arrow follows the reading direction, not the side that the
 * panel takes (`sides: 'roomier'`), as in Radix and React Aria. A screen
 * reader user cannot see the side. A browser chord such as Alt+ArrowRight
 * (Forward) opens nothing.
 *
 * @internal
 */
export function opensSubmenu(event: KeyboardEvent, row: Element): boolean {
	if (OPEN_KEYS.includes(event.key)) return true

	return !hasBrowserModifier(event) && logicalArrowKey(event.key, row) === 'ArrowRight'
}

/**
 * Whether `event` steps back out of an open submenu: ArrowLeft, or ArrowRight
 * in a right-to-left menu (WAI-ARIA APG menu pattern). A browser chord such as
 * Alt+ArrowLeft (Back) does not.
 *
 * @internal
 */
function stepsBack(event: KeyboardEvent, element: Element): boolean {
	return !hasBrowserModifier(event) && logicalArrowKey(event.key, element) === 'ArrowLeft'
}

/** Props for {@link MenuSub}. */
export type MenuSubProps = {
	/** The parent row's label. */
	label: ReactNode
	/** Leading icon element (e.g. a Lucide icon), rendered through `Icon`. */
	icon?: ReactElement
	/** Renders the parent row inert and dimmed; the submenu never opens. @defaultValue false */
	disabled?: boolean
	/**
	 * Fires when this submenu opens or closes, whatever drove it. That covers hover
	 * intent, a click, Enter / Space / ArrowRight, `Escape`, a blur off the row, an outside press,
	 * or a sibling row taking the level's cursor.
	 *
	 * Observation only. The enclosing level owns which submenu is open (one at a time),
	 * so there is no `open` prop to pair with. Use this to mirror the state elsewhere, not
	 * to drive it.
	 */
	onOpenChange?: (open: boolean) => void
	className?: string
	/** The submenu's own rows: {@link MenuItem}s and {@link MenuSeparator}s. */
	children: ReactNode
}

/**
 * A menu row that opens a nested menu beside itself. It is a `role="menuitem"`
 * parent carrying `aria-haspopup="menu"` and a trailing chevron, plus the
 * floating panel its rows render in. Opens on hover, on click, and (while the
 * row is the roved one) on Enter / Space / ArrowRight (ArrowLeft in a right-to-left
 * menu). Closes on `Escape` or ArrowLeft (ArrowRight in a
 * right-to-left menu), a press in the menu outside the submenu, or the cursor
 * settling on another row. A press outside the whole menu closes the menu.
 * Selecting a row inside closes the whole menu, as any {@link MenuItem} does. In
 * a static menu, it closes the submenus only. A click only opens the submenu, as in a native menu, so a
 * click on the row of an open submenu changes nothing.
 *
 * @remarks **An open submenu owns the arrows.** However it was opened, the
 * navigation keys work its rows and wrap inside them, rather than roving on
 * through the menu the row sits in. That would leave the panel hanging open
 * behind the cursor. `Escape` or ArrowLeft closes it and hands them back, cursor
 * on the parent row. In a right-to-left menu, ArrowRight does the same (WAI-ARIA
 * APG menu pattern). A hover or a click leaves focus on the row, and the press
 * keeps it there, until the first such key. Enter, Space, and ArrowRight
 * (ArrowLeft in a right-to-left menu) move focus to the first row of the panel
 * (APG).
 *
 * The panel takes whichever side of the row has more room, so it opens
 * leftward near the viewport's right edge rather than being clipped. Where neither side has room for it, as on a
 * phone, it covers a part of the menu and stays on the screen. The arrows follow the reading direction and
 * not that side: the forward arrow opens the panel, and the back arrow closes
 * it, whatever side it opened on. The APG pattern names those keys, and a
 * screen reader user cannot see the side. Open state is the enclosing level's, not this row's
 * ({@link MenuPointerLevel}), so one submenu hangs off a menu at a time. The
 * pointer reads its course against that one panel, and the row's own panel
 * provides the next level down. The first submenu of a level fades in. A
 * submenu that replaces an open sibling opens at once, and the sibling closes
 * at once, as in a native menu. Tab is held inside the open panel, cycling its
 * rows. The panel portals out of the enclosing {@link MenuContent}, so its
 * height-capped, scrolling viewport can't clip it.
 * The panel takes the surface of that `MenuContent` (its `glass` prop).
 *
 * In the bottom sheet of a phone dropdown (the `sheet` prop of {@link Menu}),
 * there is no space for a panel at the side. There the row is a disclosure
 * instead: a tap shows the rows of the submenu below it, indented, in the same
 * sheet. The row then has `aria-expanded`, controls a `<fieldset>` (role
 * `group`) of the rows, and has no `aria-haspopup`.
 *
 * The row stamps `data-open` while the submenu is open, and `data-disabled`
 * while it is disabled. The panel or the group of rows stamps `data-open` too.
 * @see {@link MenuItem}
 */
export function MenuSub(props: MenuSubProps) {
	const { isSheet } = useMenuState()

	return isSheet ? <MenuSubSheet {...props} /> : <MenuSubFloating {...props} />
}

/**
 * The rows of a {@link MenuSub} in the bottom sheet of a phone. The sheet is
 * the full width of the screen, so there is no space for a panel at the side
 * of the row. The row is a disclosure: a tap, Enter, or Space shows the rows of
 * the submenu below it, and does so again to hide them. The arrow away from the
 * start edge shows them, and the arrow back hides them. The arrow back from a
 * row inside also hides them, and puts focus on the parent row. The rows stay
 * in the focus order of the sheet, so the up and down arrows go through them.
 *
 * @internal
 */
function MenuSubSheet({
	label,
	icon,
	disabled = false,
	onOpenChange,
	className,
	children,
}: MenuSubProps) {
	const [open, setOpen] = useState(false)

	useReportedChange(open, onOpenChange)

	const triggerRef = useRef<HTMLButtonElement>(null)

	const groupRef = useRef<HTMLFieldSetElement>(null)

	// A row that turns disabled hides its rows. The focus in them goes to the
	// parent row first, because the rows unmount at the close.
	useLayoutEffect(() => {
		if (!disabled || !open) return

		if (groupRef.current?.contains(document.activeElement)) focusFromInput(triggerRef.current)

		setOpen(false)
	}, [disabled, open])

	const triggerId = useId()

	const groupId = useId()

	const handlePointerMove = useMenuRowPointer(disabled)

	const handleClick = useStableEvent(() => {
		if (!disabled) setOpen((prev) => !prev)
	})

	const handleTriggerKeyDown = useStableEvent((event: KeyboardEvent<HTMLButtonElement>) => {
		if (disabled || hasBrowserModifier(event)) return

		// The key that opened the menu can come here as a repeat, and it does not
		// toggle the row.
		if (isHeldActivation(event)) {
			event.preventDefault()

			return
		}

		const key = logicalArrowKey(event.key, event.currentTarget)

		if (OPEN_KEYS.includes(event.key)) {
			event.preventDefault()

			setOpen((prev) => !prev)

			return
		}

		// Consumed only when it changes the state, so the arrow back from a closed
		// row reaches the group of an enclosing submenu, which closes.
		if ((key === 'ArrowRight' && !open) || (key === 'ArrowLeft' && open)) {
			event.preventDefault()

			event.stopPropagation()

			setOpen(key === 'ArrowRight')
		}
	})

	const handleGroupKeyDown = useStableEvent((event: KeyboardEvent<HTMLFieldSetElement>) => {
		if (hasBrowserModifier(event)) return

		if (logicalArrowKey(event.key, event.currentTarget) !== 'ArrowLeft') return

		event.preventDefault()

		event.stopPropagation()

		setOpen(false)

		focusFromInput(triggerRef.current)
	})

	return (
		<>
			<button
				id={triggerId}
				ref={triggerRef}
				type="button"
				role="menuitem"
				tabIndex={-1}
				aria-expanded={open}
				aria-controls={open ? groupId : undefined}
				aria-disabled={ariaAttr(disabled)}
				data-disabled={dataAttr(disabled)}
				data-slot="menu-sub-trigger"
				data-open={dataAttr(open)}
				className={cn(k.item().base, k.sub.trigger, className)}
				onClick={handleClick}
				onKeyDown={handleTriggerKeyDown}
				onPointerMove={handlePointerMove}
			>
				{icon ? <Icon icon={icon} /> : null}

				<MenuLabel>{label}</MenuLabel>

				<Icon icon={ChevronDown} className={cn(k.sub.chevron)} />
			</button>

			{open ? (
				<fieldset
					id={groupId}
					ref={groupRef}
					aria-labelledby={triggerId}
					data-slot="menu-sub-group"
					data-open={dataAttr(open)}
					className={k.sub.group}
					onKeyDown={handleGroupKeyDown}
				>
					{children}
				</fieldset>
			) : null}
		</>
	)
}

/**
 * The floating panel of a {@link MenuSub}, beside its parent row.
 *
 * @internal
 */
function MenuSubFloating({
	label,
	icon,
	disabled = false,
	onOpenChange,
	className,
	children,
}: MenuSubProps) {
	const glass = useResolvedGlass(useMenuGlass()) === 'glass'

	const triggerRef = useRef<HTMLButtonElement>(null)

	const subKey = useId()

	// The enclosing level's cursor: it holds which of its submenus is open, so
	// arbitration between siblings (and the travel geometry the pointer paths
	// read) lives in one place rather than in each row's own timers.
	const { openSubmenu, enterSubmenu, closeSubmenu, moveCursor, registerPanel } = useMenuPointer()

	// A row that closes the root changes the root `open` only, and the level keeps
	// its `openKey`. The gate closes the submenu in the same commit, so its surface
	// takes no input during the exit of the root.
	const { open: rootOpen, menuId, isDropdown } = useMenuState()

	const { close, keepFocus, triggerRef: menuTriggerRef } = useMenuActions()

	const above = useMenuSubLevel()

	// A submenu is a part of its menu. An outside press in the menu, or on the
	// trigger of a dropdown, closes the submenu. A context menu has no trigger,
	// so a press on the element that it opened from closes the menu. Its
	// `triggerRef` holds the focus target of a key open, which is not a trigger. A press outside the
	// whole menu closes the menu, as a native menu does. The layer stack gives the
	// press to the top layer only. Thus the submenu closes the menu itself, and
	// each submenu above it that does not hold the press (`MenuSubLevel`). Escape
	// still closes one level.
	const dismiss = (event: Event | undefined, reason: OpenChangeReason | undefined) => {
		closeSubmenu(subKey)

		const target = event?.target

		if (reason !== 'outside-press' || !(target instanceof Element)) return

		above?.dismiss(target)

		const inMenu = [
			document.getElementById(menuId),
			isDropdown ? menuTriggerRef.current : null,
		].some((part) => part !== null && containsThroughPortals(part, target))

		if (!inMenu) close()
	}

	const { key: openKey, from } = useMenuOpenSub()

	const shown = openKey === subKey

	const open = shown && rootOpen

	// A swap from one sibling submenu to another shows no motion. Two panels that
	// fade across each other would show the page through both. The panel that
	// opens and the panel that it replaces both read it, in the same commit.
	const instant = open ? from !== null : from === subKey

	// Clears the key, so a reopen of the root starts with the submenu closed.
	useEffect(() => {
		if (!rootOpen && shown) closeSubmenu(subKey)
	}, [rootOpen, shown, closeSubmenu, subKey])

	// Watched rather than wrapped around a call site: this row does not own the state. The
	// enclosing level does, and it flips on routes the row never runs: a sibling taking
	// the cursor, a pointer sweep resolving elsewhere, the level closing the whole menu.
	useReportedChange(open, onOpenChange)

	// Whether a key opened the submenu: its panel then takes the arrival focus,
	// on the first row. The pointer leaves the focus on the parent row. State and
	// not a ref, because the panel reads it as its `autoFocus`. A close resets
	// it, so the next open starts from the pointer.
	const [keyOpened, setKeyOpened] = useState(false)

	if (keyOpened && !open) setKeyOpened(false)

	// The panel, for the blur of the parent row. A ref and not state: the panel
	// takes the arrival focus in the commit that attaches it, before a render
	// could give the blur handler a new value.
	const panelRef = useRef<HTMLDivElement>(null)

	const triggerId = useId()

	const panelId = useId()

	const {
		refs,
		floatingStyles,
		getReference,
		dismiss: dismissal,
	} = useFloatingDisclosure({
		// Beside the parent row, on the side with more space at each reposition. A
		// submenu above or below its row would cover the menu it came from. A
		// panel that fits on neither side covers a part of that menu and stays on
		// the screen, as a native submenu does.
		placement: 'right-start',
		sides: 'roomier',
		// A panel taller than the viewport shrinks to fit it, and scrolls. Its last
		// visible row is cut at the middle.
		fitHeight: snapMenuHeight,
		open,
		// Only dismissals arrive here: the only composed interaction is
		// `useDismiss`, which never reports an open.
		onOpenChange: (_open, event, reason) => dismiss(event, reason),
		// No `returnFocusTo`: a close the pointer drove never held focus, and
		// restoring it to this row would drag the cursor backwards onto a submenu
		// the user has already left. Worse, it would blur whichever row the pointer
		// has since opened, and so close it. The keyboard paths that *do* owe a
		// return (`collapse`) seat it on the trigger themselves.
	})

	const { getReferenceProps, getFloatingProps } = useInteractions([dismissal])

	const openWithFocus = useCallback(() => {
		// Already open, from a hover the pointer left standing: the panel has
		// arrived, so the focus goes to its first row now.
		if (open && enterSubmenu('ArrowDown')) return

		setKeyOpened(true)

		openSubmenu(subKey)
	}, [open, enterSubmenu, openSubmenu, subKey])

	const { setReference } = refs

	// Registration waits for the first open, as it does on {@link MenuTrigger}.
	// Every row of an open menu that carries a submenu would otherwise render
	// twice, and a menu pays that per submenu row on every open. The row takes
	// no ref from the consumer, so none joins here. A submenu unmounts inside
	// its parent menu's deletion, which is exactly where nulling the reference
	// can cascade, so it takes the guarded composition too.
	const setTrigger = useFloatingDeferredReference<HTMLButtonElement>(
		setReference,
		open,
		triggerRef,
		undefined,
	)

	// The positioned wrapper doubles as the panel's rect for the level's travel
	// triangle; it shrink-wraps the panel (see the `relative` note below), so the
	// two measure alike.
	const setPanel = useCallback(
		(node: HTMLElement | null) => {
			refs.setFloating(node)

			registerPanel(subKey, node)
		},
		[refs, registerPanel, subKey],
	)

	/**
	 * Collapses the submenu and gives the focus back to its parent row.
	 */
	const collapse = useCallback(() => {
		closeSubmenu(subKey)

		if (triggerRef.current) moveCursor(triggerRef.current)
	}, [closeSubmenu, moveCursor, subKey])

	/**
	 * Closes the submenu. A focus in the panel goes to the parent row, because
	 * the close would drop it. A focus in another place stays.
	 */
	const retire = useCallback(() => {
		const active = document.activeElement

		if (panelRef.current && active && containsThroughPortals(panelRef.current, active)) collapse()
		else closeSubmenu(subKey)
	}, [closeSubmenu, collapse, subKey])

	// A row that turns disabled closes its submenu. A layout effect, so the focus
	// goes to the row before the surface closes and blurs what it holds.
	useLayoutEffect(() => {
		if (disabled && open) retire()
	}, [disabled, open, retire])

	const level = useMemo(
		() => ({
			dismiss: (target: Element) => {
				// The parent row and the panel are one unit: a press on the row of an
				// open submenu changes nothing.
				const held = [triggerRef.current, panelRef.current].some(
					(part) => part !== null && containsThroughPortals(part, target),
				)

				if (held) return

				closeSubmenu(subKey)

				above?.dismiss(target)
			},
			leave: () => {
				retire()

				above?.leave()
			},
		}),
		[above, closeSubmenu, retire, subKey],
	)

	// The trigger handlers reach the trigger ref, so each is a
	// stable event and not a closure that render passes to a function.
	const handleTriggerKeyDown = useStableEvent((event: KeyboardEvent<HTMLButtonElement>) => {
		if (disabled) return

		// The key that opened the menu can come here as a repeat, and it does not
		// open the submenu.
		if (isHeldActivation(event)) {
			event.preventDefault()

			return
		}

		if (opensSubmenu(event, event.currentTarget)) {
			event.preventDefault()

			openWithFocus()

			return
		}

		// `Escape` or the back arrow collapses an open submenu from its parent row,
		// and is consumed so the enclosing menu or submenu (which closes on such a
		// key that reaches its panel) survives to take the next press.
		if (open && (event.key === 'Escape' || stepsBack(event, event.currentTarget))) {
			event.preventDefault()

			event.stopPropagation()

			collapse()

			return
		}

		// An open submenu owns the arrows: they move within its rows rather than
		// roving on through the menu this row sits in, which would leave the
		// panel hanging open behind the cursor. Consumed here so the enclosing
		// menu's roving never sees the press; `Escape` above is the way back out.
		if (open && enterSubmenu(event.key)) {
			event.preventDefault()

			event.stopPropagation()
		}
	})

	const handlePanelKeyDown = useCallback(
		(event: KeyboardEvent) => {
			// The panel is portaled out of the DOM but stays a React child of this
			// row, so its keystrokes bubble back through the *enclosing* menu's
			// roving handler, which would read the focused submenu row as "nothing
			// of mine focused" and yank focus to its own first item on the next
			// arrow or Tab. The submenu owns its keyboard model; nothing escapes it.
			// Runs after `PopoverPanel`'s own roving, which fires first.
			//
			// React's `stopPropagation` stops the native event too, so the
			// document-level dismiss layer never sees a press from in here. That is
			// why `Escape` is closed out below rather than left to that layer.
			event.stopPropagation()

			if (hasBrowserModifier(event)) return

			// A nested submenu consumes its own press first, so this closes one level
			// only.
			if (event.key !== 'Escape' && !stepsBack(event, event.currentTarget)) return

			event.preventDefault()

			collapse()
		},
		[collapse],
	)

	// Roving off the parent row collapses its submenu, so at most one hangs open
	// and the arrow keys always act on the row the cursor is actually sitting on.
	// Focus landing *inside* the panel is the open completing, not a rove away.
	// The panel and not only the rows: the panel takes focus itself, from a
	// press on its padding, a heading, a separator, or the gap between two rows.
	// A stable event: it reads the panel ref, and render gives it to
	// `getReferenceProps`.
	const handleBlur = useStableEvent((event: FocusEvent<HTMLButtonElement>) => {
		if (event.relatedTarget && panelRef.current?.contains(event.relatedTarget)) return

		closeSubmenu(subKey)
	})

	// The pointer settling on this row takes the level's cursor and opens this
	// submenu: the level holds both, so a sweep across sibling rows resolves to
	// one panel rather than a flash per row.
	const handlePointerMove = useMenuRowPointer(disabled, subKey)

	// A click with no pointer behind it is a key, such as Enter or Space on the
	// focused row. A screen reader press, also a TalkBack double tap, has no
	// pointer behind it too (`isVirtualClick`), as for the root menu. It goes into the panel as the
	// keys do here. A pointer click opens the submenu and keeps the cursor on
	// this row, or with `keepFocus` leaves the focus where it is.
	const handleClick = useStableEvent((event: MouseEvent<HTMLButtonElement>) => {
		if (disabled) return

		if (isVirtualClick(event.nativeEvent)) {
			openWithFocus()

			return
		}

		if (!keepFocus) moveCursor(event.currentTarget)

		openSubmenu(subKey)
	})

	// Keeps focus where it is through the press. Safari and Firefox on macOS do
	// not focus a button on a press, so focus falls to the panel, and the blur
	// closes the submenu before the click opens it again.
	const handleMouseDown = useCallback((event: MouseEvent<HTMLButtonElement>) => {
		event.preventDefault()
	}, [])

	return (
		<>
			<button
				id={triggerId}
				ref={setTrigger}
				type="button"
				role="menuitem"
				// Focus roves through the menu's own key handling, never the tab order.
				tabIndex={-1}
				aria-haspopup="menu"
				aria-expanded={open}
				aria-controls={open ? panelId : undefined}
				aria-disabled={ariaAttr(disabled)}
				data-disabled={dataAttr(disabled)}
				data-slot="menu-sub-trigger"
				// The open parent row stays washed (`k.sub.trigger`) while the pointer
				// works inside the panel, so the trail back to the menu it came from
				// reads as live.
				data-open={dataAttr(open)}
				className={cn(k.item().base, k.sub.trigger, className)}
				{...getReferenceProps({
					onPointerMove: handlePointerMove,
					onBlur: handleBlur,
					onKeyDown: handleTriggerKeyDown,
					onMouseDown: handleMouseDown,
					onClick: handleClick,
				})}
			>
				{icon ? <Icon icon={icon} /> : null}

				<MenuLabel>{label}</MenuLabel>

				<Icon icon={ChevronRight} mirror className="ms-auto" />
			</button>

			{/* The level this row's own panel opens, wrapping the surface rather than
			sitting inside it so it outlives each open. Its rows rove by real focus,
			whatever model the menu above them uses. */}
			<MenuPointerLevel>
				<FloatingSurface
					open={open}
					instant={instant}
					setFloating={setPanel}
					reference={getReference}
					floatingStyles={floatingStyles}
					getFloatingProps={getFloatingProps}
					className={panel.surface}
				>
					<PopoverPanel
						ref={panelRef}
						open={open}
						id={panelId}
						role="menu"
						aria-labelledby={triggerId}
						itemSelector={MENUITEM_SELECTOR}
						// Hover and click open the panel without moving focus. A key opens
						// it with the focus on its first row.
						autoFocus={keyOpened}
						arrivalTarget={firstMenuRow}
						// Tab cycles the submenu's own rows; the parent menu is reached back
						// through ArrowLeft or `Escape`, not by tabbing past the last row.
						trapTab
						typeahead
						glass={glass}
						// `floating` puts the panel back in flow (its recipe base is
						// `absolute`) so the positioning wrapper shrink-wraps to it. Without
						// it the wrapper measures 0×0 and the engine has no width to place
						// against: a left-side placement would land on top of the parent
						// menu. {@link MenuContent} does the same for its floating panel.
						className={cn(panel.floating, panel.base)}
						onKeyDown={handlePanelKeyDown}
						// The press on a row bubbles to the menu panel in React, but this
						// panel is not in the DOM of that one.
						onMouseDown={keepFocus ? keepFocusOnPress : undefined}
					>
						<MenuSubLevelContext value={level}>
							<MenuViewport>{children}</MenuViewport>
						</MenuSubLevelContext>
					</PopoverPanel>
				</FloatingSurface>
			</MenuPointerLevel>
		</>
	)
}
