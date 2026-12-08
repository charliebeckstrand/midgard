import type { GridColumn } from '../../types'

/**
 * The frozen columns of a grid, as id lists. The `start` section shows at the
 * inline start of the grid, and the `end` section at the inline end. Each
 * section keeps the order of its list.
 *
 * @internal
 */
export type ColumnPinningState = {
	start: string[]
	end: string[]
}

/**
 * The column state that sets which columns show, and in which order.
 *
 * @internal
 */
export type ColumnModel<T> = {
	/** Every column of the grid, in definition order. */
	columns: readonly GridColumn<T>[]
	/** The display order, as column ids. A column that the list does not name follows the named columns, in definition order. */
	order: readonly string[]
	/** The hidden columns (`{ id: false }`). A column that the map does not name shows. */
	visibility: Readonly<Record<string, boolean>>
	pinning: ColumnPinningState
}

/**
 * The visible columns of a {@link ColumnModel}, in display order.
 *
 * @internal
 */
export type ColumnLayout<T> = {
	/** The visible columns of the `start` section. */
	start: GridColumn<T>[]
	/** The visible columns that scroll. */
	center: GridColumn<T>[]
	/** The visible columns of the `end` section. */
	end: GridColumn<T>[]
	/** Each visible column: the `start` section, then the center, then the `end` section. */
	columns: GridColumn<T>[]
}

/** The columns of `model` in display order (see {@link ColumnModel.order}). */
function orderedColumns<T>(model: ColumnModel<T>): readonly GridColumn<T>[] {
	if (model.order.length === 0) return model.columns

	const rest = new Map(model.columns.map((col) => [String(col.id), col]))

	const ordered: GridColumn<T>[] = []

	for (const id of model.order) {
		const col = rest.get(id)

		if (col) {
			ordered.push(col)

			rest.delete(id)
		}
	}

	return [...ordered, ...rest.values()]
}

/**
 * The visible columns of a column model, in sections.
 *
 * @remarks
 * A frozen section keeps the order of its pin list, and the center keeps the
 * display order. A hidden column is in no section. These are the rules of the
 * column state of TanStack Table, which `grid-column-layout.test.ts` uses as
 * its reference.
 *
 * @internal
 */
export function columnLayout<T>(model: ColumnModel<T>): ColumnLayout<T> {
	const visible = (col: GridColumn<T>) => model.visibility[String(col.id)] !== false

	const byId = new Map(model.columns.map((col) => [String(col.id), col]))

	const section = (ids: readonly string[]) =>
		ids.flatMap((id) => byId.get(id) ?? []).filter(visible)

	const start = section(model.pinning.start)

	const end = section(model.pinning.end)

	const pinned = new Set([...model.pinning.start, ...model.pinning.end])

	const center = orderedColumns(model).filter((col) => !pinned.has(String(col.id)) && visible(col))

	return { start, center, end, columns: [...start, ...center, ...end] }
}
