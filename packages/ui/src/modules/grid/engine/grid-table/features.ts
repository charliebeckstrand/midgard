import type { ColumnDef, RowData, Table, TableOptions } from '@tanstack/react-table'
import { columnResizingFeature, columnSizingFeature, tableFeatures } from '@tanstack/react-table'

/**
 * The engine features of the grid.
 *
 * @remarks
 * The engine holds the sizing of the columns and the drag of a resize, and it
 * runs the pointer gesture of a resize. The grid resolves the visible columns
 * itself (see `columnLayout`), and it filters, sorts, groups, and pages its
 * rows itself, with its own state (see `useGridClientView` and
 * `useGroupTree`). The engine therefore has no row feature and no row-model
 * factory. The reference table of the parity tests adds them (see
 * `helpers/grid-engine.ts`).
 *
 * @internal
 */
export const gridFeatures = tableFeatures({
	columnSizingFeature,
	columnResizingFeature,
})

/** The feature set of the grid engine. @internal */
export type GridFeatures = typeof gridFeatures

/**
 * A grid row type as the engine sees it. The engine limits row data to a
 * record or an array, and the grid takes any row type, so the engine types
 * use this intersection.
 *
 * @internal
 */
export type EngineData<T> = T & RowData

/** The engine table of a grid. @internal */
export type EngineTable<T> = Table<GridFeatures, EngineData<T>>

/** An engine column definition of a grid. @internal */
export type EngineColumnDef<T> = ColumnDef<GridFeatures, EngineData<T>>

/** The engine options of a grid. @internal */
export type EngineOptions<T> = TableOptions<GridFeatures, EngineData<T>>
