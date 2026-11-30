'use client'

import { autoPlacement, type Middleware, offset, shift } from '@floating-ui/react'
import { isVirtualClick } from '@floating-ui/react/utils'
import { ChevronDown, ChevronRight } from 'lucide-react'
import {
	type FocusEvent,
	type KeyboardEvent,
	type MouseEvent,
	type ReactElement,
	type ReactNode,
	useCallback,
	useEffect,
	useId,
	useRef,
	useState,
} from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { logicalArrowKey } from '../../hooks/a11y/logical-arrow'
import { useReportedChange } from '../../hooks/use-reported-change'
import { useStableEvent } from '../../hooks/use-stable-event'
import { FloatingSurface } from '../../primitives/floating/floating-surface'
import { useFloatingDeferredReference } from '../../primitives/floating/use-floating-deferred-reference'
import { fitMiddleware } from '../../primitives/floating/use-floating-panel'
import { useFloatingUi } from '../../primitives/floating/use-floating-ui'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useResolvedGlass } from '../../primitives/glass/context'
import { PopoverPanel } from '../../primitives/popover/popover-panel'
import { k } from '../../recipes/kata/menu'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import { Icon } from '../icon'
import { useMenuGlass, useMenuOpenSub, useMenuPointer, useMenuState } from './context'
import { isHeldActivation } from './menu-item-utilities'
import { MenuPointerLevel } from './menu-pointer-level'
import { MenuViewport } from './menu-viewport'
import { snapMenuHeight } from './menu-viewport-utilities'
import { MenuLabel } from './slots'
import { MENUITEM_SELECTOR } from './use-menu-root'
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
 * panel takes ({@link SUBMENU_MIDDLEWARE}), as in Radix and React Aria. A screen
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
 * Moves the panel back across the edge of the viewport, after the width is
 * set. It is a second `shift` under its own name: `size` reads the data of the
 * middleware named `shift`, and would then cap the width at the viewport, not
 * at the space on the side.
 *
 * @internal
 */
const SHIFT_ACROSS: Middleware = {
	...shift({ mainAxis: false, crossAxis: true, padding: 8 }),
	name: 'shiftAcross',
}

/**
 * Positions the panel beside its parent row on whichever side has the most
 * room, rather than committing to one and flipping only once it overflows.
 * `autoPlacement` measures both edges every reposition. A menu opened near the
 * right edge of the viewport therefore opens leftward from the start, instead
 * of being clipped. Restricted to the horizontal sides, because a submenu above
 * or below its parent would cover the menu it came from. Top-aligned with the
 * row it hangs off, with `shift` nudging it back into view when it runs past
 * the bottom. A panel taller than the viewport shrinks to fit it, and scrolls.
 *
 * The width cap is the space on the side, so a panel with long rows wraps them
 * and does not cover its parent row. The wrapper has the min-width of the
 * panel, and in CSS a min-width wins over a max-width, so the cap does not go
 * below it. A panel that is wider than the space on both sides, as on a
 * phone, goes on the side with more space, and {@link SHIFT_ACROSS} moves it
 * back into the viewport. It then covers a part of the menu it came from, as a
 * native menu does. If it went past the edge, the page would scroll to the side
 * while it was open.
 *
 * @internal
 */
const SUBMENU_MIDDLEWARE: Middleware[] = [
	offset(4),
	autoPlacement({ allowedPlacements: ['right-start', 'left-start'] }),
	shift({ padding: 8 }),
	fitMiddleware({ fitHeight: snapMenuHeight }),
	SHIFT_ACROSS,
]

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
 * right-to-left menu), an outside press, or the cursor settling on another row. Selecting a row inside closes the whole menu,
 * as any {@link MenuItem} does. A click only opens the submenu, as in a native menu, so a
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
 * The panel takes whichever side of the row has room
 * ({@link SUBMENU_MIDDLEWARE}), so it opens leftward near the viewport's right
 * edge rather than being clipped. Where neither side has room for it, as on a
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
	const { open: rootOpen } = useMenuState()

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

	// Whether the pending open must pull focus into the panel: set by the
	// keyboard path only. The pointer leaves focus on the row.
	const seatFocus = useRef(false)

	// The panel's row container once it mounts. State, not a ref: the portal
	// renders its children a commit *after* `open` flips, so the focus-seating
	// effect below needs a re-render to fire on (an `open`-keyed effect alone
	// would run against an empty panel).
	const [rows, setRows] = useState<HTMLElement | null>(null)

	const triggerId = useId()

	const panelId = useId()

	const { refs, floatingStyles, getReferenceProps, getFloatingProps } = useFloatingUi({
		// A starting point only: `SUBMENU_MIDDLEWARE`'s `autoPlacement` resolves the
		// side on every reposition.
		placement: 'right-start',
		middleware: SUBMENU_MIDDLEWARE,
		open,
		// Only dismissals arrive here: the composed interactions are `useDismiss`
		// and `useRole`, and neither ever reports an open.
		onOpenChange: () => closeSubmenu(subKey),
		// The trigger (`role="menuitem"` + `aria-haspopup`) and the panel
		// (`role="menu"`) carry their own roles; a role here would stamp the
		// positioning wrapper with a duplicate.
		role: null,
		// No `returnFocusTo`: a close the pointer drove never held focus, and
		// restoring it to this row would drag the cursor backwards onto a submenu
		// the user has already left. Worse, it would blur whichever row the pointer
		// has since opened, and so close it. The keyboard paths that *do* owe a
		// return (`collapse`) seat it on the trigger themselves.
	})

	// Seat focus on the first row of a keyboard-opened submenu, once the
	// panel's rows are in the DOM. Keyed on `open` as well as the container: a
	// reopen inside the exit animation reuses the node it was already holding, so
	// the container alone would not change and the seating would never run.
	useEffect(() => {
		if (!open || !rows || !seatFocus.current) return

		seatFocus.current = false

		// The panel mounts before Floating UI places it, so a focus that scrolled would
		// take the page to where the panel first stands.
		focusFromInput(rows.querySelector<HTMLElement>(MENUITEM_SELECTOR), { preventScroll: true })
	}, [open, rows])

	const openWithFocus = useCallback(() => {
		// Already open, from a hover the pointer left standing: there is no mount
		// coming to seat focus on, so take it now. Arming the flag instead would
		// leave it set for whatever opens next.
		if (open && enterSubmenu('ArrowDown')) return

		seatFocus.current = true

		openSubmenu(subKey)
	}, [open, enterSubmenu, openSubmenu, subKey])

	const { setReference } = refs

	// Registration waits for the first open, as it does on {@link MenuTrigger}.
	// Every row of an open menu that carries a submenu would otherwise render
	// twice, and a menu pays that per submenu row on every open. Its own
	// `<button>`, so no cloned child's ref joins here. A submenu unmounts inside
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

	// The trigger handlers reach the seat-focus and trigger refs, so each is a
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

		// `Escape` collapses an open submenu from its parent row, and is consumed
		// so the enclosing menu (which closes on any `Escape` reaching its panel)
		// survives to take the next press.
		if (event.key === 'Escape' && open) {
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

			// A chord such as Alt+ArrowLeft is the browser's Back, not a step out.
			if (hasBrowserModifier(event)) return

			// ArrowLeft steps back out of a submenu (WAI-ARIA APG menu pattern), and
			// ArrowRight does in a right-to-left menu. A nested submenu consumes its
			// own press first, so this closes one level only.
			const back = logicalArrowKey(event.key, event.currentTarget) === 'ArrowLeft'

			if (event.key !== 'Escape' && !back) return

			event.preventDefault()

			collapse()
		},
		[collapse],
	)

	// Roving off the parent row collapses its submenu, so at most one hangs open
	// and the arrow keys always act on the row the cursor is actually sitting on.
	// Focus landing *inside* the panel is the open completing, not a rove away.
	// The test reads the panel that holds the row container, which is mounted by
	// the time focus can reach it (floating-ui's own floating ref settles a
	// commit later). The panel and not only the rows: the panel takes focus
	// itself, from a press on its padding, a heading, a separator, or the gap
	// between two rows.
	const handleBlur = useCallback(
		(event: FocusEvent<HTMLButtonElement>) => {
			const panel = rows?.closest('[role="menu"]')

			if (event.relatedTarget && panel?.contains(event.relatedTarget)) return

			closeSubmenu(subKey)
		},
		[closeSubmenu, rows, subKey],
	)

	// The pointer settling on this row takes the level's cursor and opens this
	// submenu: the level holds both, so a sweep across sibling rows resolves to
	// one panel rather than a flash per row.
	const handlePointerMove = useMenuRowPointer(disabled, subKey)

	// A click with no pointer behind it is a key, such as Enter or Space on the
	// focused row. A screen reader press, also a TalkBack double tap, has no
	// pointer behind it too (`isVirtualClick`), as for the root menu. It goes into the panel as the
	// keys do here. A pointer click opens the submenu and keeps the cursor on
	// this row.
	const handleClick = useStableEvent((event: MouseEvent<HTMLButtonElement>) => {
		if (disabled) return

		if (isVirtualClick(event.nativeEvent)) {
			openWithFocus()

			return
		}

		moveCursor(event.currentTarget)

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
					floatingStyles={floatingStyles}
					getFloatingProps={getFloatingProps}
					className={panel.surface}
				>
					<PopoverPanel
						open={open}
						id={panelId}
						role="menu"
						aria-labelledby={triggerId}
						itemSelector={MENUITEM_SELECTOR}
						// Hover and click open the panel without moving focus; the keyboard
						// path seats it on the first row itself (see `seatFocus`).
						autoFocus={false}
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
					>
						<MenuViewport ref={setRows}>{children}</MenuViewport>
					</PopoverPanel>
				</FloatingSurface>
			</MenuPointerLevel>
		</>
	)
}
