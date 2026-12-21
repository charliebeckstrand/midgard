'use client'

import type { RefObject } from 'react'
import { useMemo, useState } from 'react'
import { isRtl } from '../../hooks/a11y/logical-arrow'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useIntl } from '../../primitives/intl/context'
import {
	exportRowsContext,
	resolveExportActions,
	resolveExportRows,
	resolveExportSurfaces,
	trackPending,
} from './engine/grid-export/resolve'
import type { GridExportAction, GridExportable } from './engine/grid-export/types'
import type { GridColumn, GridToolbarButtonOptions } from './types'

/** A surface offering no export actions. A fixed identity, so an off surface never re-renders its menu. @internal */
const NO_ACTIONS: GridExportAction[] = []

/**
 * The export actions each surface offers, empty where the surface is off.
 *
 * @internal
 */
export type GridExportSurfaceActions = {
	/** The toolbar's "Export" dropdown. */
	toolbar: GridExportAction[]
	/** The look of the dropdown's trigger. */
	button: Required<GridToolbarButtonOptions>
	/** The header and cell right-click menus, and the builder contexts they hand out. */
	contextMenu: GridExportAction[]
	/**
	 * Whether an async export is in flight, whichever surface started it. The
	 * grid's "Exporting" overlay and the toolbar trigger's spinner both read this
	 * one fact. The two therefore can't disagree about whether the grid is busy.
	 */
	pending: boolean
}

/**
 * Resolves the `exportable` prop (see {@link GridDataProps.exportable}) into
 * the export actions the toolbar dropdown and context menus render. There is one
 * per configured type, via {@link resolveExportActions}, split by the surfaces
 * the prop opens (see {@link resolveExportSurfaces}). A grid can therefore carry
 * the "Export" dropdown, the menu items, or both. Each action's context builds
 * at run time, from the newest props. It therefore always reflects the grid's
 * current state, also when an open menu holds the action from an older render.
 *
 * Without the `rows` of a {@link GridExportOptions}, the rows come from the
 * `rows` argument, which reads the view of the grid when the export runs
 * (`GridTableResult.rowsForExport`). Those are the full filtered and sorted set,
 * or only its selected rows when the selection holds a row of that set. With
 * the options `rows` set, its return value wins
 * outright. It is the escape hatch for server pagination, where the grid holds
 * only the current page. The awaited list is exported whole, and any selection is ignored.
 *
 * @typeParam T - Shape of a single row.
 * @internal
 */
export function useGridExport<T>(args: {
	exportable: GridExportable<T> | undefined
	columns: GridColumn<T>[]
	/** Reads the rows to export when an export runs. */
	rows: () => T[]
	/** The wrapper of the grid, whose direction a printed page takes. */
	wrapperRef: RefObject<HTMLElement | null>
}): GridExportSurfaceActions {
	const { exportable, columns, rows, wrapperRef } = args

	// Counted, not flagged: two exports fired from different surfaces must both
	// settle before the grid stops reading as busy.
	const [pendingCount, setPendingCount] = useState(0)

	const intl = useIntl()

	const getContext = useStableEvent(() => {
		const sourceRows = resolveExportRows(exportable)

		return sourceRows ? exportRowsContext(sourceRows, columns) : { columns, rows: rows() }
	})

	const isPageRtl = useStableEvent(() => isRtl(wrapperRef.current))

	const actions = useMemo(
		() =>
			resolveExportActions(intl, exportable, getContext, isPageRtl).map((action) => ({
				...action,
				run: trackPending(action.run, setPendingCount),
			})),
		[intl, exportable, getContext, isPageRtl],
	)

	const surfaces = resolveExportSurfaces(exportable)

	// Read field by field at the call site, so only the arrays' own identities
	// matter: both are already stable, and an off surface takes the fixed empty
	// set rather than a fresh one, contributing nothing to the menu resolvers'
	// dependencies.
	return {
		toolbar: surfaces.toolbar ? actions : NO_ACTIONS,
		button: surfaces.button,
		contextMenu: surfaces.contextMenu ? actions : NO_ACTIONS,
		pending: pendingCount > 0,
	}
}
