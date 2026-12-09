'use client'

import { useCallback, useLayoutEffect, useMemo } from 'react'
import { useDashboardStoreContext, useDashboardTileRank } from './context'
import type { DashboardCell, DashboardTileDemands } from './engine/dashboard-layout'
import { resolveCell, spanLimit } from './engine/dashboard-layout'
import type { DashboardState, DashboardView } from './engine/dashboard-store'
import { useDashboardStore } from './use-dashboard-store'

/**
 * The geometry of a cell as one string, or `''` for no cell. A selector compares
 * the string by value, so an equal cell from a new source renders nothing.
 */
function cellKey(cell: DashboardCell | undefined): string {
	return cell === undefined ? '' : `${cell.x} ${cell.y} ${cell.w} ${cell.h} ${cell.static}`
}

/** The cell of the tile `id` that `key` writes, or `undefined` for the empty key. */
function keyCell(id: string, key: string): DashboardCell | undefined {
	if (key === '') return undefined

	const [x, y, w, h, fixed] = key.split(' ')

	return { id, x: Number(x), y: Number(y), w: Number(w), h: Number(h), static: fixed === 'true' }
}

/**
 * Registers the demands of the tile `id`, and returns its painted cell.
 *
 * Mount registers and unmount unregisters. The demands hold the rank of the tile
 * in the markup, from {@link useDashboardTileRank}. A tile with no entry thus
 * takes its row in markup order, at its `defaultSize`. A change of the demands
 * or of the rank updates them in place, so a tie keeps the mount order. In
 * development, a mount logs an error when another tile already holds the id.
 *
 * A tile registers in a layout effect, so the server never sees it register. Until
 * then, the board paints the demands that its children declare, and each
 * declared tile registers the same demands. The server markup therefore matches
 * the first client render, also for a tile with no entry.
 *
 * A component that renders a tile hides it from the board, so the tile has no
 * cell until it registers. Until then, it resolves its cell from its own layout
 * entry and its own demands, and a tile with no entry has no cell. In
 * development, the mount of such a tile logs an error.
 *
 * The cell keeps its object while its geometry holds. Thus a registration that
 * gives the cell of the entry does not render the tile again.
 *
 * @internal
 */
export function useDashboardTileCell(
	id: string,
	demands: DashboardTileDemands,
): DashboardCell | undefined {
	const store = useDashboardStoreContext()

	// Three numbers, so a fresh rank from a render of the board is no change.
	const [slot, group, index] = useDashboardTileRank()

	const { ratio, minWidth, label, defaultSize, minSize, maxSize } = demands

	// Each span registers as numbers, so a fresh size object from the app is no change.
	const defaultW = defaultSize?.w

	const defaultH = defaultSize?.h

	const minW = minSize?.w

	const minH = minSize?.h

	const maxW = maxSize?.w

	const maxH = maxSize?.h

	// The effect below registers the tile, and this cleanup unregisters it on an unmount
	// or a new id. So a change of the demands keeps the registration in its place.
	useLayoutEffect(() => {
		// The store keys a registration by id alone, so two tiles with one id share one registration.
		// Each cleanup runs before the next effect, so StrictMode and a swap in one commit stay silent.
		if (process.env.NODE_ENV !== 'production' && store.getState().demands.has(id)) {
			console.error(
				`Dashboard: two tiles share the id "${id}". The unmount of one also unregisters the other. Give each tile a unique id.`,
			)
		}

		return () => store.unregister(id)
	}, [store, id])

	// A tile under a component takes a group of its own (`useDashboardTileRank`).
	useLayoutEffect(() => {
		if (process.env.NODE_ENV !== 'production' && group !== 0) {
			console.error(
				`Dashboard: a component renders the tile "${id}", so the board cannot paint it before hydration. Put each DashboardTile and DashboardTiles in the children of the Dashboard, also inside a Fragment.`,
			)
		}
	}, [id, group])

	useLayoutEffect(() => {
		store.register(id, {
			ratio,
			minWidth,
			label,
			defaultSize: defaultW === undefined ? undefined : { w: defaultW, h: defaultH },
			minSize: spanLimit(minW, minH),
			maxSize: spanLimit(maxW, maxH),
			rank: [slot, group, index],
		})
	}, [
		store,
		id,
		ratio,
		minWidth,
		label,
		defaultW,
		defaultH,
		minW,
		minH,
		maxW,
		maxH,
		slot,
		group,
		index,
	])

	// The entry matters only until the tile registers. A registered tile stops
	// reading it, so a new layout array from the app never renders it again.
	const key = useDashboardStore(
		useCallback(
			(view: DashboardView, state: DashboardState) => {
				const registered = view.cells.get(id)

				if (registered !== undefined) return cellKey(registered)

				const entry = view.entries.get(id)

				// The cell reads only the ratio of the demands.
				return entry === undefined ? '' : cellKey(resolveCell(entry, { ratio }, state.columns))
			},
			[id, ratio],
		),
	)

	return useMemo(() => keyCell(id, key), [id, key])
}
