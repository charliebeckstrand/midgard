import type { ReactNode } from 'react'
import type { GridColumn, GridToolSurfaces } from '../../types'

/**
 * An export format's identifier: one of the built-ins shipped in this folder
 * (`csv.ts` / `excel.ts` / `print.ts`) or a consumer-defined string naming a
 * custom exporter (see {@link GridExportTypeOptions.onExport}).
 *
 * @see {@link GridDataProps.exportable}
 */
export type GridExportType = 'csv' | 'excel' | 'print' | (string & {})

/**
 * The data an export type serializes: the visible data columns and the rows to
 * export. The non-data columns (selection, actions, drag handle, expander) are
 * not in `columns`. The rows come from the grid's filtered/sorted set (all
 * pages), in display order. When a {@link GridDataProps.selection} holds a
 * row of that set, only the selected rows export. When the selection holds no
 * row of that set, every row of the set exports. When {@link GridExportOptions.rows} supplies its own set,
 * that set wins outright (see there for the server-pagination case).
 *
 * @typeParam T - Shape of a single row.
 */
export type GridExportContext<T> = {
	columns: GridColumn<T>[]
	rows: T[]
}

/**
 * A consumer-supplied source for the rows to export, overriding the grid's own
 * filtered/sorted set. Returns the full list synchronously, or a promise of it
 * for a server round-trip. It is the sole hook the export pipeline awaits
 * before handing the rows to any exporter.
 *
 * @typeParam T - Shape of a single row.
 * @see {@link GridExportOptions.rows}
 */
export type GridExportRows<T> = () => T[] | Promise<T[]>

/**
 * Per-type override for an entry in {@link GridExportEntry}. `onExport`
 * replaces the built-in exporter for a shipped type (`csv` / `excel` /
 * `print`). It is required for any other type, which has no built-in to fall
 * back to.
 *
 * @typeParam T - Shape of a single row.
 */
export type GridExportTypeOptions<T> = {
	onExport?: (context: GridExportContext<T>) => void
	/**
	 * The name of the file that the built-in `csv` or `excel` exporter downloads,
	 * with its extension, such as `'top-lanes.xlsx'`. Print downloads no file,
	 * and an `onExport` writes its own file, so neither reads it.
	 * @defaultValue `'grid.csv'` for CSV and `'grid.xlsx'` for Excel.
	 */
	filename?: string
}

/**
 * One entry in the {@link GridDataProps.exportable} array. A bare
 * {@link GridExportType} runs its built-in exporter, or a single-key object
 * overrides (or, for a custom type, supplies) that type's `onExport`.
 *
 * @typeParam T - Shape of a single row.
 */
export type GridExportEntry<T> =
	GridExportType | Partial<Record<GridExportType, GridExportTypeOptions<T>>>

/**
 * The object form of {@link GridDataProps.exportable}: the types to offer, plus
 * the surfaces that offer them. Reach for it to split the two apart: an
 * "Export" toolbar dropdown with no menu items, or the reverse. The array and
 * boolean forms take the {@link GridToolSurfaces} defaults.
 *
 * @typeParam T - Shape of a single row.
 */
export type GridExportOptions<T> = GridToolSurfaces & {
	/**
	 * The export types to offer, in order: the same entry list the array form
	 * takes.
	 * @defaultValue `['csv', 'excel']`
	 */
	types?: GridExportEntry<T>[]
	/**
	 * Overrides the rows every export type serializes with a consumer-supplied
	 * list, sidestepping the grid's own filtered/sorted set. Meant for
	 * server-side {@link GridDataProps.pagination | pagination}, where the grid
	 * holds only the current page. Return the full dataset synchronously if it is
	 * already in memory, or a promise for a server round-trip. CSV, Excel, and
	 * print all export the awaited list whole.
	 *
	 * When set it wins outright: any active {@link GridDataProps.selection} is
	 * ignored, since off-page selections can't be reconciled with a server fetch.
	 * A rejected promise is swallowed with a dev-only warning rather than
	 * downloading a partial file.
	 *
	 * A promise is also what puts the grid's "Exporting" overlay up. The wait is
	 * covered whichever surface the export ran from, and the overlay lifts when the
	 * promise settles either way. Return the rows synchronously, and a CSV or a
	 * print export has no wait to cover, so nothing appears. The built-in Excel
	 * export always shows the overlay, because it writes the workbook over many
	 * tasks.
	 *
	 * @see {@link GridExportRows}
	 */
	rows?: GridExportRows<T>
}

/**
 * Every form {@link GridDataProps.exportable} takes:
 *
 * - `false` to disable export.
 * - `true` for the full built-in set.
 * - An entry array to pick the types.
 * - A {@link GridExportOptions} to pick the types *and* the surfaces they appear
 *   on.
 *
 * @typeParam T - Shape of a single row.
 */
export type GridExportable<T> = boolean | GridExportEntry<T>[] | GridExportOptions<T>

/**
 * A resolved, ready-to-run export action: one per configured
 * {@link GridExportEntry}, in order. Backs the export items the toolbar and
 * context-menu builders render, and is handed to a `contextMenu.column` /
 * `contextMenu.cell` builder as {@link GridColumnMenuContext.exportActions} /
 * {@link GridCellMenuContext.exportActions}.
 *
 * `run` returns nothing for a synchronous export. It returns the in-flight
 * promise when the rows come from an async {@link GridExportOptions.rows}
 * round-trip. The built-in Excel export always returns it, because it writes
 * the workbook over many tasks. The promise settles once the export has fired
 * (or its fetch failed), so a caller can reflect the pending state.
 *
 * Inside a grid it already is reflected. The grid counts its own in-flight
 * exports around every action, whichever surface ran it, and shows an
 * "Exporting" overlay for the wait. The toolbar trigger, when there is one,
 * swaps its download icon for a spinner from the same count. A builder handed
 * these actions can call `run` and leave the feedback to the grid. Only an
 * out-of-grid caller has to render its own: see
 * {@link useGridExportActions}, which reports the same state as `pending`.
 */
export type GridExportAction = {
	type: GridExportType
	label: ReactNode
	run: () => void | Promise<void>
}
