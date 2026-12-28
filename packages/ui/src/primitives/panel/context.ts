'use client'

import { createContext } from '../../core/create-context'

type PanelState = {
	/** Whether the panel is open. */
	open: boolean
	/**
	 * Sets the open state. The trigger, the close parts, and the dismissal all call it. A close part calls it with `false`.
	 *
	 * @returns `false` when a {@link PanelCloseCheck} holds the close, and `true` when the change went to the owner.
	 */
	setOpen: (open: boolean) => boolean
	/**
	 * Asks each {@link PanelCloseCheck}, and closes nothing. A check that asks the reader
	 * closes the panel itself, after a yes.
	 *
	 * @returns `false` when a check holds the close.
	 */
	canClose: () => boolean
	/** The id of the dialog, the root of the overlay. The trigger names it in `aria-controls`. */
	panelId: string
	/** The id of the panel inside the dialog, which slides and resizes. A resize handle names it in `aria-controls`. */
	paneId: string
}

/**
 * Carries the open state of a Dialog, Sheet, or Drawer root to its trigger, its
 * panel, and its close parts. `usePanelState` reads it, and throws outside a root.
 *
 * @internal
 */
export const [PanelStateContext, usePanelState] = createContext<PanelState>('PanelState', {
	error: 'A panel part must be rendered inside a Dialog, Sheet, or Drawer',
})

/**
 * Tells whether the panel can close: at once, or after a question to the
 * reader. `false` keeps the panel open.
 *
 * @internal
 */
export type PanelCloseCheck = () => boolean | Promise<boolean>

/**
 * Carries the function that adds a {@link PanelCloseCheck} to the nearest panel
 * root and gives the function that removes it. `undefined` outside a root. It
 * is a context of its own, because a part that can also be outside a panel
 * reads it.
 *
 * @internal
 */
export const [PanelCloseCheckContext, usePanelCloseCheck] = createContext<
	((check: PanelCloseCheck) => () => void) | undefined
>('PanelCloseCheck', { default: undefined })

export type PanelA11yContextValue = {
	titleId?: string
	descriptionId?: string
	registerTitle?: (renderedId?: string) => () => void
	registerDescription?: (renderedId?: string) => () => void
}

/**
 * Broadcasts the panel's accessible-name ids and registration callbacks from
 * the `useA11yScope` of `PanelSurface` to the Title / Description slots, which
 * adopt the ids and register their presence.
 *
 * @internal
 */
export const [PanelA11yContext, usePanelA11y] = createContext<PanelA11yContextValue>('PanelA11y', {
	default: {},
})
