'use client'

import { useMemo, useState } from 'react'
import { useIntl } from '../../primitives/intl/context'
import { DEFAULT_EXPORTABLE } from './engine/grid-export/registry'
import { exportRowsContext, resolveExportActions, trackPending } from './engine/grid-export/resolve'
import type { GridExportAction, GridExportRows, GridExportable } from './engine/grid-export/types'
import type { GridColumn } from './types'

/**
 * The export actions for a grid whose export control lives *outside* it. A page
 * header's own actions menu is the example, which must be server-rendered where
 * a grid toolbar can't reach. Resolves the same
 * {@link GridDataProps.exportable} shape the grid resolves internally. The
 * labels, the built-in exporters, and the async pending state therefore match
 * the grid's own Export items.
 *
 * @remarks `rows` is required. Without the grid there is no filtered
 * and sorted view (and no selection) to infer rows from, so the caller
 * supplies them. It is the same escape hatch a server-paginated grid uses.
 * Return an array for an in-memory list, or a promise for a round-trip. While
 * one is in flight `pending` is true, for a spinner on whatever control hosts
 * the actions.
 *
 * The `exportable` surfaces and `rows` are ignored here: the caller *is* the
 * surface, and the `rows` argument gives the rows. Pair
 * with `exportable={false}` on the grid so its own Export items stay out and the
 * page's control is the only one.
 *
 * @typeParam T - Shape of a single row.
 * @returns `{ actions, pending }`: one action per configured export type, and
 * whether an async export is in flight.
 */
export function useGridExportActions<T>(args: {
	/** Which export types to offer; same shape as {@link GridDataProps.exportable}. @defaultValue `['csv', 'excel']` */
	exportable?: GridExportable<T>
	/** The columns each row is read through, as the grid would. */
	columns: GridColumn<T>[]
	/** The rows to export: the full filtered/sorted set the page is showing. */
	rows: GridExportRows<T>
}): { actions: GridExportAction[]; pending: boolean } {
	// The same CSV + Excel pair an omitted `exportable` gives the grid, so an
	// out-of-grid menu never quietly gains a Print item the grid wouldn't show.
	const { exportable = DEFAULT_EXPORTABLE, columns, rows } = args

	const [pendingCount, setPendingCount] = useState(0)

	const intl = useIntl()

	const actions = useMemo(
		() =>
			resolveExportActions(intl, exportable, () => exportRowsContext(rows, columns)).map(
				(action) => ({ ...action, run: trackPending(action.run, setPendingCount) }),
			),
		[intl, exportable, columns, rows],
	)

	return { actions, pending: pendingCount > 0 }
}
