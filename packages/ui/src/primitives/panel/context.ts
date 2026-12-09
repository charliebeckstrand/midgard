'use client'

import { createContext } from '../../core/create-context'

type PanelStateContextValue = {
	/** Whether the panel is open. */
	open: boolean
	/** Sets the open state. The trigger, the close parts, and the dismissal all call it. A close part calls it with `false`. */
	setOpen: (open: boolean) => void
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
export const [PanelStateContext, usePanelState] = createContext<PanelStateContextValue>(
	'PanelState',
	{ error: 'A panel part must be rendered inside a Dialog, Sheet, or Drawer' },
)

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
