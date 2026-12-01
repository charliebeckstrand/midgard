'use client'

import { type ReactNode, useLayoutEffect, useState } from 'react'
import { createValueStore } from '../../utilities/emitter'
import { HeaderActionsContext, HeaderActionsHeldContext } from './context'
import { useHeaderActionsStore } from './use-header-actions-store'

/** Props for {@link HeaderActions}. */
export type HeaderActionsProps = {
	/** The box: its header row, which holds a {@link HeaderActionsSlot}, and its content. */
	children: ReactNode
	/**
	 * The box renders its {@link HeaderActionsSlot} now. The element of the slot
	 * comes only after the mount, so this tells a widget in the server render
	 * that its controls go to the header row. The widget then does not draw its
	 * own copy of the controls before the mount, and the controls do not move.
	 * Without it, the widget keeps its controls in its own layout until the
	 * element of a slot comes.
	 *
	 * It holds the controls only until the box commits its first mount. A box
	 * that sets it but renders no slot then shows the controls in the widget.
	 *
	 * @defaultValue false
	 */
	slotted?: boolean
}

/**
 * A box with a header row where a widget in the box can put its own controls,
 * such as a dashboard tile. The box renders a {@link HeaderActionsSlot} in its
 * header row, and a widget reads the element of the slot with
 * {@link useHeaderActions}.
 *
 * Each `HeaderActions` starts a new scope. Put a copy of the widget that must
 * not reach the header row in a `HeaderActions` with no slot. The copy in an
 * expanded view is an example. It then reads `null`.
 *
 * A box that renders its slot sets `slotted`, so the server render puts no
 * control of the widget in the content.
 *
 * @example
 * ```tsx
 * <HeaderActions slotted>
 *   <header>
 *     {title}
 *     <HeaderActionsSlot />
 *   </header>
 *
 *   {widget}
 * </HeaderActions>
 * ```
 */
export function HeaderActions({ children, slotted = false }: HeaderActionsProps) {
	const store = useHeaderActionsStore()

	const [held] = useState(() => createValueStore(true))

	// The slot gives its element in the commit of the mount, before this effect
	// runs. The release thus comes with the element, and a box with no slot
	// releases its widgets to their own layout.
	useLayoutEffect(() => held.set(false), [held])

	return (
		<HeaderActionsContext value={store}>
			<HeaderActionsHeldContext value={slotted ? held : null}>{children}</HeaderActionsHeldContext>
		</HeaderActionsContext>
	)
}
