import { useLayoutEffect, useMemo, useRef } from 'react'
import { useDevWarning } from '../../hooks/use-dev-warning'
import { useGridNavContext } from './context'
import type { GridCursorRow } from './engine/grid-cursor/order'
import { cursorRows, keylessCount, sameOrder } from './engine/grid-cursor/order'
import type { GridBodyItem } from './engine/grid-items/items'

/**
 * The warning for a row of a server grouping with no key. The row takes a key
 * from its place (see `toManualRowLeaf`). @internal
 */
const MANUAL_ROW_KEY_WARNING =
	'<Grid groupBy.manual>: `getKey` gave no key for a row, so the keyboard cursor follows it by its place, and loses it when the rows change. Give each header and each leaf a stable, unique key.'

/**
 * Gives the order of the body's items to the cursor (see `cursorRows`). The
 * cursor then walks this order in place of the data rows, and it forgets the
 * order when the body unmounts. A flat body gives `null`, so the cursor walks
 * the data rows. It warns in development when a row of a server grouping has
 * no key.
 *
 * @remarks The cursor finds its row again by key each time it gets a new
 * order, so the store keeps the first reference of an equal order. The order
 * builds only when the items or the toggle change, so a scroll frame of a
 * window, which keeps its items, builds none.
 *
 * @param toggle - Opens or closes a group (see `cursorRows`).
 * @internal
 */
export function useGridCursorOrder<T>(
	items: readonly GridBodyItem<T>[] | null,
	toggle: (key: string | number) => void,
): void {
	const store = useGridNavContext()

	const { order, keyless } = useMemo(
		() =>
			items
				? { order: cursorRows(items, toggle), keyless: keylessCount(items) }
				: { order: null, keyless: 0 },
		[items, toggle],
	)

	useDevWarning(keyless > 0, MANUAL_ROW_KEY_WARNING)

	// The order that the store holds. Only the effects read it and write it.
	const publishedRef = useRef<readonly GridCursorRow[] | null>(null)

	useLayoutEffect(() => {
		const published = publishedRef.current

		if (order === published) return

		if (order !== null && published !== null && sameOrder(order, published)) return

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
