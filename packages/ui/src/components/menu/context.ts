'use client'

import type { CSSProperties, PointerEvent, RefObject } from 'react'
import { createContext } from '../../core/create-context'
import type { ScaleStep } from '../../core/density/scale'
import type { scale } from '../../recipes/kata/menu'

type MenuState = {
	open: boolean
	/** Id of the menu panel; the trigger's `aria-controls` points at it. */
	menuId: string
	/**
	 * True for a placement-driven dropdown, which a {@link MenuTrigger} opens. Tab
	 * in its panel closes it, and the focus goes on from the trigger. False for a
	 * right-click context menu, which has no persistent trigger and so holds Tab
	 * in its panel.
	 */
	isDropdown: boolean
	/**
	 * True for a dropdown on a phone, which opens as a bottom sheet. Focus goes
	 * into the sheet, so its rows rove by real focus.
	 */
	isSheet: boolean
	floatingStyles: CSSProperties
	getReferenceProps: (userProps?: Record<string, unknown>) => Record<string, unknown>
	getFloatingProps: () => Record<string, unknown>
	/**
	 * The density step of the menu. Omit it to take the step of the nearest
	 * density scope of the menu, which the portal carries. A step makes the
	 * panel a density scope.
	 */
	size?: ScaleStep<typeof scale>
}

type MenuActions = {
	setOpen: (open: boolean) => void
	close: () => void
	/**
	 * Dismisses the menu as a Tab-out. It closes the menu with a `'focus-out'`
	 * reason. Focus is then left where Tab is carrying it, rather than snapped
	 * back to the trigger. {@link MenuContent} calls this on Tab in a dropdown.
	 */
	dismissToTab: (event: Event) => void
	/**
	 * Whether a key opened the menu that is open now. The menu then opens on
	 * its first row. {@link MenuContent} and {@link MenuSheet} read it to choose
	 * the arrival target.
	 */
	openedByKey: () => boolean
	static: boolean
	/**
	 * Whether a press of the pointer leaves the focus where it is: on the open,
	 * and on a row. {@link MenuContent} reads it (`Menu` `keepFocus`).
	 */
	keepFocus: boolean
	triggerRef: RefObject<HTMLElement | null>
	setReference: (node: HTMLElement | null) => void
	setFloating: (node: HTMLElement | null) => void
	/** Gives the element that the menu opened from, for the `reference` of its surface. */
	getReference: () => Element | null
	/**
	 * Opens the menu as a context menu anchored at a point, tracking `element` as it
	 * scrolls (the keyboard-triggered counterpart to a right-click). `element` null
	 * pins it to the fixed viewport point.
	 */
	openAt: (element: Element | null, clientX: number, clientY: number) => void
}

export const [MenuStateContext, useMenuState] = createContext<MenuState>('MenuState', {
	within: 'Menu',
})

const menuActions = createContext<MenuActions>('MenuActions', { within: 'Menu' })

/** The open-state actions and refs of the enclosing {@link Menu}, which {@link useMenuActions} reads. */
export const MenuActionsContext = menuActions[0]

/**
 * Open-state actions and refs from the enclosing {@link Menu}. Leaves that only
 * need to dismiss the menu (e.g. {@link MenuItem}'s `close`) consume this rather
 * than the full state context.
 *
 * @see {@link useMenuState}
 */
export const useMenuActions = menuActions[1]

/**
 * Whether the enclosing {@link Menu}'s panels cap at their density height. The
 * content viewport reads it, and so does every submenu panel under it, so one
 * menu's panels agree with each other.
 *
 * Split from {@link MenuStateContext} for the reason the open-submenu key is.
 * That value re-identifies on every reposition while the panel is open. A
 * `MenuSub` subscribing to it for one static boolean would re-render on each.
 * Defaulted rather than required, so a panel composed outside a `Menu` grows to
 * its content the way an enclosed one does.
 */
export const [MenuCappedContext, useMenuCapped] = createContext<boolean>('MenuCapped', {
	default: false,
})

/**
 * Whether the panel of the enclosing {@link MenuContent} is glass, from its
 * `glass` prop over the ambient flag. Each submenu panel under the content
 * takes this value, so a menu and its submenus have the same surface. Outside
 * a `MenuContent`, the value is `undefined`, and a submenu follows the ambient
 * flag.
 *
 * Split from {@link MenuStateContext} for the reason that
 * {@link MenuCappedContext} is: {@link MenuContent} sets the value, not the
 * {@link Menu}.
 */
export const [MenuGlassContext, useMenuGlass] = createContext<boolean | undefined>('MenuGlass', {
	default: undefined,
})

/**
 * What one menu level does about the pointer: the arrivals that move its roving
 * cursor, and the submenu those arrivals open. A level is a panel. The root
 * {@link Menu} owns the first, and every {@link MenuSub} owns another for its
 * own rows, so at most one submenu hangs off each.
 *
 * @remarks Every member is stable for the level's lifetime, so a row that only
 * reports arrivals never re-renders on account of one. Which submenu is
 * currently open rides {@link MenuOpenSubContext} instead, read by the handful of
 * rows that are submenu parents.
 */
export type MenuPointerContextValue = {
	/**
	 * The pointer settled on `row` at `point` (client coordinates), which takes
	 * the roving cursor. `subKey` names it as a submenu's parent row, whose panel
	 * then becomes the level's open one.
	 */
	hoverRow: (row: HTMLElement, point: { x: number; y: number }, subKey?: string) => void
	/** Opens `subKey` at once, displacing whatever is open: the click and keyboard paths. */
	openSubmenu: (subKey: string) => void
	/**
	 * Hands `key` to the submenu open at this level, seating the cursor on the row
	 * it points at. `ArrowDown` / `Home` land on the first, `ArrowUp` / `End` on
	 * the last. An open submenu owns navigation for as long as it is up. The
	 * arrows therefore work its rows, rather than roving past it in the menu it
	 * hangs off. `Escape` is the way back out ({@link MenuSub}).
	 *
	 * @returns Whether `key` was one of those and a submenu took it: `false`
	 * leaves the caller's own roving to handle the press.
	 */
	enterSubmenu: (key: string) => boolean
	/** Closes `subKey`, if it is the one open. */
	closeSubmenu: (subKey: string) => void
	/**
	 * Seats the level's roving cursor on `row`: the focus goes to the row. A
	 * submenu that the keyboard closes hands the cursor back to its parent row
	 * through this.
	 */
	moveCursor: (row: HTMLElement) => void
	/**
	 * The `pointerleave` handler of the viewport that holds the rows of the
	 * level. It removes the roving cursor, unless a submenu is open.
	 */
	leave: (event: PointerEvent<HTMLElement>) => void
	/**
	 * Registers `subKey`'s floating panel, whose rect is the corridor
	 * ({@link inCorridor}) a traveling pointer is measured against. Called with
	 * `null` as the panel unmounts.
	 */
	registerPanel: (subKey: string, node: HTMLElement | null) => void
}

export const [MenuPointerContext, useMenuPointer] = createContext<MenuPointerContextValue>(
	'MenuPointer',
	{ within: 'Menu' },
)

/** The closes that one {@link MenuSub} gives the rows and the submenus in its panel. */
export type MenuSubLevel = {
	/**
	 * Closes the submenu, and each submenu above it, for a press on `target`. A
	 * submenu whose parent row or panel holds `target` stays open, and so do the
	 * submenus above it.
	 */
	dismiss: (target: Element) => void
	/**
	 * Closes the submenu, and each submenu above it, after a pick in a static
	 * menu. A focus in the panel goes to the parent row.
	 */
	leave: () => void
}

/** The {@link MenuSub} whose panel holds a row, or `null` in the root panel of the menu. */
export const [MenuSubLevelContext, useMenuSubLevel] = createContext<MenuSubLevel | null>(
	'MenuSubLevel',
	{ default: null },
)

/** The submenu open at one menu level. */
export type MenuOpenSub = {
	/** Key of the open submenu, or `null` when none is. */
	key: string | null
	/**
	 * Key of the sibling submenu that `key` replaced at once, or `null` when no
	 * submenu was open before it. The two then open and close with no motion.
	 */
	from: string | null
}

/**
 * The submenu open at the enclosing level. Split from
 * {@link MenuPointerContext} the way {@link MenuStateContext} is split from
 * {@link MenuActionsContext}, and for the same reason. This is the one value
 * that changes as the pointer sweeps, and only a {@link MenuSub} needs it.
 */
export const [MenuOpenSubContext, useMenuOpenSub] = createContext<MenuOpenSub>('MenuOpenSub', {
	within: 'Menu',
})
