import type { ReactNode } from 'react'
import { sameColumn } from '../grid-sort/state'

/**
 * A titled item's display label: its `title` when a plain string with text,
 * else its `id` stringified. An empty title is no title. Columns and column
 * groups share the shape, so one helper covers header titles, filter and export
 * labels, group-band and manager labels, and `aria-label`s. The fallback stays
 * uniform everywhere.
 *
 * @internal
 */
export function columnLabel(column: { id: string | number; title?: ReactNode }): string {
	return typeof column.title === 'string' && column.title !== '' ? column.title : String(column.id)
}

/**
 * The label of the column of `columns` whose id is `id` (see
 * {@link columnLabel}). A column that `columns` does not hold gives its id,
 * so a column that is gone still has a name. @internal
 */
export function findColumnLabel(
	columns: readonly { id: string | number; title?: ReactNode }[],
	id: string | number,
): string {
	return columnLabel(columns.find((column) => sameColumn(column.id, id)) ?? { id })
}

/**
 * A group value rendered for display: `—` for an empty value, else its string
 * form. The label fallback the group-header rows and the row manager share.
 *
 * @internal
 */
export function groupValueLabel(value: unknown): string {
	return value == null || value === '' ? '—' : String(value)
}
