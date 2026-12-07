'use client'

import type { MouseEventHandler, ReactElement } from 'react'
import { cloneCloseControl } from '../trigger/trigger-element'
import { usePanelState } from './context'

/** Props for {@link PanelClose}: a single clickable child whose `onClick` also dismisses the panel. @internal */
export type PanelCloseProps = {
	children: ReactElement<{ onClick?: MouseEventHandler }>
}

/**
 * A wrapper that makes its single child close the enclosing panel (Dialog,
 * Sheet, Drawer) on a click. The child's own `onClick` runs first, then the
 * panel closes. A press on the child does not move the focus. It reads the open state of the root, so it throws outside a
 * root.
 *
 * @internal
 */
export function PanelClose({ children }: PanelCloseProps) {
	const { setOpen } = usePanelState()

	return cloneCloseControl(children, () => setOpen(false))
}
