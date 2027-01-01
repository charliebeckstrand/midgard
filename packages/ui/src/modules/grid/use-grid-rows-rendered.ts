'use client'

import { useLayoutEffect } from 'react'

/**
 * Tells the grid that a window's rows rendered. The column autosizer then runs
 * the fit that had no rows to measure, and the row height hook reads a row (see
 * `useGridRowHeight`).
 *
 * @remarks A windowed body renders its rows a commit or two after the rows
 * arrive. The virtualizer re-attaches to its scroll element only once the refs
 * are in place (see `useVirtualWindow`). A grid whose rows arrive after mount
 * therefore fits against an empty body first. The call runs from a layout
 * effect, before the window paints. Thus the first frame of the rows carries
 * the widths of their content, not the widths of the headers alone, and no
 * scroll comes before the read of the row height. A new count of rendered rows
 * calls it again. A window with no rows has nothing to measure, so it does not run.
 *
 * @param renderedCount - The count of rows that the window renders.
 * @param onRowsRendered - Called after a commit that renders a new count of rows.
 * @internal
 */
export function useGridRowsRendered(renderedCount: number, onRowsRendered: () => void): void {
	useLayoutEffect(() => {
		if (renderedCount > 0) onRowsRendered()
	}, [renderedCount, onRowsRendered])
}
