'use client'

import { useCallback, useRef, useState } from 'react'
import type { MapOverlayEntry } from './engine/map-overlay/entry'

/**
 * The plat's overlay ledger: children register their legend entries on mount
 * and unregister on unmount. The ledger keeps the order of the children of the
 * plat (`MapOverlayEntry.index`), so a mark that registers late, such as a
 * route whose roads load after the mount, takes its place and not the end.
 *
 * Marks under one child share its index. They keep the position that each
 * first registered at, so a re-registration (a relabeled overlay's effect
 * re-running, or StrictMode's doubled mount) lands back in place. React runs
 * the old effect's cleanup first, and the position survives it.
 *
 * @internal
 */
export function useMapLegendRegistry(): {
	entries: MapOverlayEntry[]
	register: (entry: MapOverlayEntry) => () => void
} {
	const [entries, setEntries] = useState<MapOverlayEntry[]>([])

	const orderRef = useRef(new Map<string, number>())

	const register = useCallback((entry: MapOverlayEntry) => {
		const order = orderRef.current

		if (!order.has(entry.id)) order.set(entry.id, order.size)

		setEntries((prev) => {
			const next = [...prev.filter((existing) => existing.id !== entry.id), entry]

			return next.sort(
				(a, b) => a.index - b.index || (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0),
			)
		})

		return () => {
			setEntries((prev) => prev.filter((existing) => existing.id !== entry.id))
		}
	}, [])

	return { entries, register }
}
