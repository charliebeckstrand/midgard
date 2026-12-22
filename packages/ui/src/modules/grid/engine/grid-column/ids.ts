import { sameElements } from '../../../../utilities/same-elements'
import { sameColumn } from '../grid-sort/state'

/**
 * Gives each id of a list as its column declares it. An id compares by its
 * text, as in `sameColumn`, because a list that a URL restores holds a number id
 * as text. Each reader of the list then finds the column by its own id. An id
 * that names no column stays, and a second id of one column drops.
 *
 * @returns `ids` itself when it holds each id in that form, else a new list.
 * @internal
 */
export function declaredColumnIds(
	ids: (string | number)[],
	columns: readonly { id: string | number }[],
): (string | number)[] {
	const byText = new Map(columns.map((column) => [String(column.id), column.id]))

	const declared = [...new Set(ids.map((id) => byText.get(String(id)) ?? id))]

	return sameElements(declared, ids) ? ids : declared
}

/**
 * Gives a cell the id of its column as the column declares it, by the rule of
 * {@link declaredColumnIds}. An absent cell stays absent.
 *
 * @returns `cell` itself when it holds the id in that form, else a new cell.
 * @internal
 */
export function declaredCell<C extends { columnId: string | number } | null | undefined>(
	cell: C,
	columns: readonly { id: string | number }[],
): C {
	if (!cell) return cell

	const column = columns.find(({ id }) => sameColumn(id, cell.columnId))

	return column && column.id !== cell.columnId ? { ...cell, columnId: column.id } : cell
}
