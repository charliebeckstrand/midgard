'use client'

import type { ContextMenuEntry } from '../components/context-menu/types'
import { createContext } from '../core/create-context'

/**
 * The state of the chart menu that its buttons act on. The chart gives it to
 * the header row of the box around it (`ChartHeaderActions`), and `hosted`
 * tells the chart that the header row draws the buttons, so the chart draws no
 * copy of its own.
 *
 * @internal
 */
export type PlotMenu = {
	entries: ContextMenuEntry[]
	button: boolean
	capped?: boolean
	name?: string
}

/**
 * The chart menu, which `ChartContextMenu` publishes: its `entries`, whether
 * `ChartMenuButton` shows (`button`), whether its menu caps its height as the
 * right-click menu does (`capped`), and the name of the chart (`name`): the
 * title, else the accessible name. It also tells whether the box around the
 * chart takes the buttons (`hosted`), and whether the chart is in such a box
 * (`inBox`). A box that takes the buttons draws them in its header row, or
 * shows none. It is `null` where the chart has no menu: under
 * `contextMenu={false}`, in the fullscreen copy, or outside a chart. The map of
 * a choropleth lets a touch hold open the menu only where it is not `null`.
 *
 * @internal
 */
export const [PlotMenuContext, usePlotMenu] = createContext<
	(PlotMenu & { hosted: boolean; inBox: boolean }) | null
>('PlotMenu', { default: null })
