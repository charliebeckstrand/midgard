'use client'

import { useEffect, useRef } from 'react'
import { useStableEvent } from '../../hooks/use-stable-event'

/**
 * Fires the column-resize drag lifecycle. The drag state of the grid names the
 * column under an active pointer/touch drag (a keyboard nudge writes the width
 * straight through `columnSizing` instead). A transition off or onto a column
 * id therefore brackets the drag. The outgoing column ends first (a settle, or
 * a pointer that slid onto another handle), then the incoming one starts. An
 * unmount during a drag ends it. Fired from an effect, keeping the callbacks
 * out of the controlled-state write path. Kept out of {@link useGridTable} for
 * its cognitive-complexity budget.
 *
 * @param resizing - The column mid drag-resize, or `null`.
 *
 * @internal
 */
export function useColumnResizeLifecycle(
	resizing: string | null,
	onResizeStart: ((id: string) => void) | undefined,
	onResizeEnd: ((id: string) => void) | undefined,
): void {
	const prevResizingRef = useRef<string | null>(null)

	useEffect(() => {
		const prev = prevResizingRef.current

		if (prev === resizing) return

		prevResizingRef.current = resizing

		if (prev !== null) onResizeEnd?.(prev)

		if (resizing !== null) onResizeStart?.(resizing)
	}, [resizing, onResizeStart, onResizeEnd])

	// A grid that unmounts during a drag ends it, so each start has its end.
	const endOnUnmount = useStableEvent(() => {
		const prev = prevResizingRef.current

		if (prev !== null) onResizeEnd?.(prev)
	})

	useEffect(() => endOnUnmount, [endOnUnmount])
}
