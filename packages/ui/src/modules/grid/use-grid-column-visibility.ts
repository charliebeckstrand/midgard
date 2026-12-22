'use client'

import { useMemo } from 'react'
import { useControllable } from '../../hooks/use-controllable'
import { declaredColumnIds } from './engine/grid-column/ids'
import { EMPTY_SET } from './engine/grid-constants'
import { completeColumnOrder } from './engine/grid-reorder-compute'

type ColumnLike = { id: string | number }

/** Options for {@link useGridColumnVisibility}. @internal */
type GridColumnVisibilityOptions<T extends ColumnLike> = {
	columns: T[]
	/** Controlled column order, as a list of column ids. */
	order?: (string | number)[]
	/** Initial order when uncontrolled. Defaults to the columns' own order. */
	defaultOrder?: (string | number)[]
	onOrderChange?: (order: (string | number)[]) => void
	/** Controlled set of hidden column ids. */
	hidden?: Set<string | number>
	/** Initial hidden set when uncontrolled. */
	defaultHidden?: Set<string | number>
	onHiddenChange?: (hidden: Set<string | number>) => void
}

/**
 * Whether the reader's hidden set lets a column show. A `hideable: false`
 * column shows even when the hidden set names it.
 *
 * @internal
 */
export function isColumnShown(
	column: { id: string | number; hideable?: boolean },
	hidden: ReadonlySet<string | number>,
): boolean {
	return column.hideable === false || !hidden.has(column.id)
}

/**
 * Controllable column order + hidden-set state shared by the data table and
 * the standalone column manager. Owns the default-order derivation (the
 * columns' own order), the two `useControllable` bindings with their
 * undefined-coalescing, and the id → column lookup map. The two bindings read
 * with each id as its column declares it (see {@link declaredColumnIds}).
 *
 * @returns `order` (the resolved id list, completed with each column id it lacks), `setOrder`, `hidden` (resolved id set),
 * `setHidden`, and `byId` (id → column map). The setters are the raw
 * `useControllable` setters; they accept a value or an updater.
 * @internal
 */
export function useGridColumnVisibility<T extends ColumnLike>({
	columns,
	order,
	defaultOrder,
	onOrderChange,
	hidden,
	defaultHidden,
	onHiddenChange,
}: GridColumnVisibilityOptions<T>) {
	const fallbackOrder = useMemo(() => columns.map((column) => column.id), [columns])

	const [resolvedOrder = fallbackOrder, setOrder] = useControllable<(string | number)[]>({
		value: order,
		defaultValue: defaultOrder ?? fallbackOrder,
		onValueChange: (next) => onOrderChange?.(next ?? []),
	})

	const [resolvedHidden = defaultHidden ?? EMPTY_SET, setHidden] = useControllable<
		Set<string | number>
	>({
		value: hidden,
		defaultValue: defaultHidden ?? EMPTY_SET,
		onValueChange: (next) => onHiddenChange?.(next ?? new Set<string | number>()),
	})

	// Each walk of the order (a manager drop, a group-editor drop, a header drag)
	// keeps only the ids that it holds, so the order is completed once here.
	const completeOrder = useMemo(
		() => completeColumnOrder(declaredColumnIds(resolvedOrder, columns), columns),
		[resolvedOrder, columns],
	)

	const declaredHidden = useMemo(() => {
		const ids = [...resolvedHidden]

		const declared = declaredColumnIds(ids, columns)

		return declared === ids ? resolvedHidden : new Set(declared)
	}, [resolvedHidden, columns])

	const byId = useMemo(() => new Map(columns.map((col) => [col.id, col])), [columns])

	return { order: completeOrder, setOrder, hidden: declaredHidden, setHidden, byId }
}
