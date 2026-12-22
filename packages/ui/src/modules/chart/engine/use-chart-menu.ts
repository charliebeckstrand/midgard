'use client'

import { resolveOption } from '../../../utilities/resolve-option'
import type { ChartContextMenuOptions } from './chart-context-menu'
import { useChartFullscreen } from './context'

/** The options of a chart menu that sets none. */
const MENU_DEFAULTS: ChartContextMenuOptions = {}

/**
 * Reads the `contextMenu` prop of a chart. The menu is on by default, so an
 * absent prop gives the defaults.
 *
 * @returns The options of the menu, or `null` for `false`.
 * @internal
 */
export function resolveChartContextMenu(
	contextMenu: boolean | ChartContextMenuOptions | undefined,
): ChartContextMenuOptions | null {
	return resolveOption(contextMenu ?? true, MENU_DEFAULTS)
}

/**
 * Whether `ChartContextMenu` renders a menu for `contextMenu`. It does
 * not for `false`. It does not inside the fullscreen dialog either: a chart
 * there is the re-mounted copy of the menu, which renders bare, so the
 * enlarged chart never nests a second menu or recurses. The rule lives here
 * beside the menu that provides `ChartFullscreenContext`, so a host that
 * reports a menu target (the choropleth) reads the same answer.
 *
 * @internal
 */
export function useChartMenuShown(
	contextMenu: boolean | ChartContextMenuOptions | undefined,
): boolean {
	const isFullscreen = useChartFullscreen()

	return resolveChartContextMenu(contextMenu) !== null && !isFullscreen
}

/**
 * Whether the context menu of a chart reads the mark that it opens on: a menu
 * that shows, with `items` as a function. The pointer and the keyboard cursor
 * then name that mark, with the tooltip off too.
 *
 * @internal
 */
export function useChartMenuReadsMark(
	contextMenu: boolean | ChartContextMenuOptions | undefined,
): boolean {
	const shown = useChartMenuShown(contextMenu)

	return shown && typeof resolveChartContextMenu(contextMenu)?.items === 'function'
}
