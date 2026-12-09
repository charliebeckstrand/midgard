import { useLayoutEffect, useMemo, useRef } from 'react'
import { useDevWarning } from '../../hooks/use-dev-warning'
import { useGridNavContext } from './context'
import type { GridCursorRow } from './engine/grid-cursor/order'
import {
	detailCursorRows,
	groupedCursorRows,
	manualCursorRows,
	sameOrder,
} from './engine/grid-cursor/order'
import type { GridManualGroupSegment } from './engine/grid-group/segments'
import type { GridGroup } from './engine/grid-group/tree'
import { detailOpen } from './engine/grid-items/items'

/**
 * Gives the body's order to the cursor. The cursor then walks this order in
 * place of the data rows, and it forgets the order when the body unmounts.
 *
 * @remarks The cursor finds its row again by key each time it gets a new
 * order, so the store keeps the first reference of an equal order. Each body
 * gives a memoized order (see {@link useGroupedCursorOrder},
 * {@link useManualCursorOrder}, and {@link useDetailCursorOrder}), so a
 * scroll frame compares nothing.
 *
 * @internal
 */
export function useGridCursorOrder(order: readonly GridCursorRow[]): void {
	const store = useGridNavContext()

	// The order that the store holds. Only the effects read it and write it.
	const publishedRef = useRef<readonly GridCursorRow[] | null>(null)

	useLayoutEffect(() => {
		const published = publishedRef.current

		if (published !== null && (order === published || sameOrder(order, published))) return

		publishedRef.current = order

		store.publish(order)
	}, [store, order])

	// The cleanup runs before the publish of a new store, so that publish starts
	// from no order.
	useLayoutEffect(
		() => () => {
			publishedRef.current = null

			store.publish(null)
		},
		[store],
	)
}

/** Gives the cursor the memoized order of a client-grouped body (see `groupedCursorRows`). @internal */
export function useGroupedCursorOrder<T>(
	groups: GridGroup<T>[],
	totaled: boolean,
	toggle: (id: string) => void,
): void {
	const order = useMemo(() => groupedCursorRows(groups, totaled, toggle), [groups, totaled, toggle])

	useGridCursorOrder(order)
}

/**
 * The warning for a row of a manual grouping with no key. The row takes a key
 * from its place (see `toManualRowLeaf`). @internal
 */
const MANUAL_ROW_KEY_WARNING =
	'<Grid groupBy.manual>: `getKey` gave no key for a row, so the keyboard cursor follows it by its place, and loses it when the rows change. Give each header and each leaf a stable, unique key.'

/**
 * Gives the cursor the memoized order of a manually grouped body (see
 * `manualCursorRows`), and warns in development when a row has no key.
 * @internal
 */
export function useManualCursorOrder<T>(
	segments: readonly GridManualGroupSegment<T>[],
	expanded: ReadonlySet<string | number>,
	toggle: (key: string | number) => void,
): void {
	const { rows, keyless } = useMemo(
		() => manualCursorRows(segments, expanded, toggle),
		[segments, expanded, toggle],
	)

	useDevWarning(keyless > 0, MANUAL_ROW_KEY_WARNING)

	useGridCursorOrder(rows)
}

/** Gives the cursor the memoized order of a master-detail body (see `detailCursorRows`). @internal */
export function useDetailCursorOrder<T>(
	rows: readonly T[],
	rowKeys: (string | number)[],
	expanded: ReadonlySet<string | number>,
	rowExpandable: (row: T) => boolean,
): void {
	const order = useMemo(
		() =>
			detailCursorRows(rows, rowKeys, (row, key) =>
				detailOpen(row, key, { expanded, rowExpandable }),
			),
		[rows, rowKeys, expanded, rowExpandable],
	)

	useGridCursorOrder(order)
}
