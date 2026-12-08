'use client'

import type { ReactNode } from 'react'
import { useMemo, useState } from 'react'
import { createValueStore } from '../../utilities/emitter'
import { HeaderActionsContext } from './context'

/** Props for {@link HeaderActions}. */
export type HeaderActionsProps = {
	/** The box: its header row and its content. */
	children: ReactNode
	/**
	 * The header row draws the controls of the widget in the box. The widget then
	 * draws no copy of its own, and gives the state of its controls to the header
	 * row with {@link useHeaderActions}. Without it, the widget keeps its
	 * controls in its own layout. Set it when the header row renders the
	 * controls of that widget, such as a `ChartHeaderActions` of the chart. Also
	 * set it when the box shows no controls of the widget, as a dashboard tile in
	 * edit mode does. Set it in no other case: the widget cannot see the header
	 * row, so it trusts the box.
	 *
	 * @defaultValue false
	 */
	slotted?: boolean
}

/**
 * A box with a header row that draws the controls of a widget in the box, such
 * as a dashboard tile. The box can also show no controls of the widget, as a
 * tile in edit mode does. The header row renders the controls itself, so they are
 * in the server render, and the widget gives them their state after the mount.
 * There is no portal and no swap.
 *
 * The header row renders before the widget, so it cannot learn the controls
 * from the widget. The box names the controls instead, for example a
 * `ChartHeaderActions` of the chart element. The controls read the state that
 * the widget gives with {@link useHeaderActionsValue}. Until the widget mounts,
 * they draw the same markup from what the box names.
 *
 * Each `HeaderActions` starts a new scope. Put a copy of the widget that must
 * not reach the header row in a `HeaderActions` of its own, as the expand
 * dialog of a dashboard tile does. With `slotted`, the header row of the copy
 * draws its controls. Without it, the copy keeps them.
 *
 * Put one widget with controls in each box: the header row reads the state of
 * the last widget that gave it.
 *
 * @example
 * ```tsx
 * <HeaderActions slotted>
 *   <header>
 *     {title}
 *     <ChartHeaderActions chart={chart} />
 *   </header>
 *
 *   {chart}
 * </HeaderActions>
 * ```
 */
export function HeaderActions({ children, slotted = false }: HeaderActionsProps) {
	const [store] = useState(() => createValueStore<unknown>(null))

	const scope = useMemo(() => ({ slotted, store }), [slotted, store])

	return <HeaderActionsContext value={scope}>{children}</HeaderActionsContext>
}
