'use client'

import type { RefObject } from 'react'
import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { rewatchResize } from '../../utilities/rewatch-resize'
import type { ColumnPinningState } from './engine/grid-column/layout'
import { pinSide } from './engine/grid-pin/layout'
import type { FrozenCell, FrozenOffsets } from './engine/grid-pin/measure'
import { frozenHeaderCells, frozenOffsets, sameFrozenOffsets } from './engine/grid-pin/measure'
import type { GridColumn } from './types'

/** Options for {@link useGridPinnedOffsets}. @internal */
type GridPinnedOffsetsOptions<T> = {
	/** Whether any column is frozen at all; nothing else has an offset to measure. */
	frozen: boolean
	/**
	 * Whether the sizing state sets the rendered column widths: a resizable grid
	 * outside a fit pass, which lays out fixed from a `<colgroup>` of those
	 * widths. Its own offset sums are then already exact, so the measurement stands
	 * down. A fit pass lays out `auto` (see `GridColumnResize.fit`), so it measures.
	 */
	sized: boolean
	/** The pin state of the column layout, which names the columns frozen to each edge. */
	pinning: ColumnPinningState
	/** Visible columns in render order: one rendered header cell each. */
	columns: GridColumn<T>[]
	/** Grid wrapper holding the rendered header. */
	containerRef: RefObject<HTMLElement | null> | undefined
	/**
	 * Writes a new measurement to the frozen cells, before the browser paints. The
	 * observer calls it before it updates the state, which commits in a later task.
	 */
	write: (offsets: FrozenOffsets) => void
}

/**
 * Measures the frozen columns' sticky offsets from the rendered header, so a
 * stack of pinned and/or locked columns sits flush.
 *
 * A frozen column sticks at the summed width of the frozen columns ahead of it.
 * The sizing state can supply that sum only while it also sets the widths. It does
 * that through the fixed-layout `<colgroup>` of a resizable grid, and not at all
 * under the auto layout of a non-resizable grid or of a fit pass. There each
 * column takes its content's width. Summing the sized widths there spreads
 * the frozen columns apart by the difference, and the scrolling columns show
 * through the gaps. This reads the rendered widths instead.
 *
 * Measures before paint on mount, and again whenever a frozen header cell
 * changes width. A container resize, new content, a density change, or web
 * fonts settling all reach the offsets only through that width. Observing the
 * cells therefore covers each of them without a trigger apiece. The result holds its
 * reference while the pixels are unchanged, so a re-measure that moved nothing
 * re-renders neither the header nor a row. `null` until the first measurement
 * (and whenever disabled), which leaves the sums of the sized widths in place.
 *
 * @internal
 */
export function useGridPinnedOffsets<T>({
	frozen,
	sized,
	pinning,
	columns,
	containerRef,
	write,
}: GridPinnedOffsetsOptions<T>): FrozenOffsets | null {
	const enabled = frozen && !sized

	const [offsets, setOffsets] = useState<FrozenOffsets | null>(null)

	// The published measurement, so the observer can compare against it without
	// re-arming on every offsets change.
	const publishedRef = useRef<FrozenOffsets | null>(null)

	const cells = useCallback(() => {
		const container = containerRef?.current

		if (!enabled || !container) return []

		return frozenHeaderCells(container, columns, (id) => pinSide(pinning, id))
	}, [enabled, pinning, columns, containerRef])

	// Returns the measurement when it moved an offset, and `null` otherwise.
	const publish = useCallback((scan: FrozenCell[]) => {
		// No frozen cell resolved: the header hasn't rendered, or its row is mid column
		// change. Hold the last measurement rather than dropping back to the sums of
		// the sized widths, which would jump the frozen columns for a frame.
		if (scan.length === 0) return null

		const next = frozenOffsets(scan)

		if (sameFrozenOffsets(publishedRef.current, next)) return null

		publishedRef.current = next

		setOffsets(next)

		return next
	}, [])

	useLayoutEffect(() => {
		if (!enabled) return

		// One scan serves both the measurement and the observer: measure synchronously,
		// before paint, so the first frame carries the rendered offsets rather than the
		// sized sums, then observe the very cells it just read.
		const scan = cells()

		publish(scan)

		if (typeof ResizeObserver === 'undefined') return

		// A frozen column's width is the only input to the offsets, so observing the
		// frozen header cells is the whole trigger set. Each tick re-scans, since a
		// column change can have replaced the cells since this ran.
		//
		// The callback writes the new offsets to the cells, so the followers move in
		// the frame of the width change and not one painted frame late. The state
		// update renders plainly, in a later task, and that render reads the same
		// offsets. A commit in the callback (`flushSync`) also rendered each update
		// that waits, because React renders the sync and default lanes together. Rows
		// that land in the frame of the tick then grew the scroll region of the table
		// in the same delivery. Its observer watches it above the header cells, so the
		// browser fired "ResizeObserver loop completed with undelivered notifications".
		//
		// The table mounts again inside the dnd context of a reorder, so each tick
		// also moves the observation to the cells that it scans (see `rewatchResize`).
		let watched: readonly HTMLElement[] = scan.map(({ cell }) => cell)

		const observer = new ResizeObserver(() => {
			const rescan = cells()

			watched = rewatchResize(
				observer,
				watched,
				rescan.map(({ cell }) => cell),
			)

			const next = publish(rescan)

			if (next) write(next)
		})

		for (const cell of watched) observer.observe(cell)

		return () => observer.disconnect()
	}, [enabled, publish, cells, write])

	// Gated on the way out rather than cleared in the effect above, so a grid that
	// releases its last frozen column (or turns resizable) falls back to the sized
	// widths in the same render, not a frame later.
	return enabled ? offsets : null
}
