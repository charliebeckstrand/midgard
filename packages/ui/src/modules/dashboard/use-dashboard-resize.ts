'use client'

import type { RefObject } from 'react'
import { useCallback, useRef } from 'react'
import { useStableEvent } from '../../hooks/use-stable-event'
import type { AxisPoint } from '../../primitives/touch/touch-axis-intent'
import type { DashboardCommit } from './dashboard-gesture'
import { endGesture, measureGesture, startGesture } from './dashboard-gesture'
import type { DashboardCell, DashboardTileDemands } from './engine/dashboard-layout'
import { ROW_SUBDIVISION } from './engine/dashboard-layout'
import type { DashboardResizeEdge } from './engine/dashboard-resize'
import {
	drivesHeight,
	drivesWidth,
	resizeFloor,
	resizeLimits,
	resizePreview,
	samePreview,
} from './engine/dashboard-resize'
import { legibleColumns } from './engine/dashboard-responsive'
import type { DashboardStore } from './engine/dashboard-store'
import type { DashboardLimits } from './engine/dashboard-tiling'
import type {
	DashboardGestureEnd,
	DashboardGestureStart,
	DashboardResize,
	DashboardResizeHandlers,
} from './types'

/** Options for {@link useDashboardResize}. @internal */
export type DashboardResizeOptions = {
	/** The store of the dashboard. */
	store: DashboardStore
	/** The canvas element, which gives the column pitch. */
	canvasRef: RefObject<HTMLElement | null>
	/** Commits the cells of a preview, and returns what the commit leaves. */
	commit: (cells: readonly DashboardCell[]) => DashboardCommit
	/** Receives the start of each pointer resize. */
	onResizeStart?: (event: DashboardGestureStart) => void
	/** Receives the end of each pointer resize. */
	onResizeEnd?: (event: DashboardGestureEnd) => void
}

/** The narrowest column span that a reorder in the re-pack gives a tile with no `minSize`. */
const LEAST_WIDTH = 5

/** The lowest row span that a move gives a tile with no `minSize`, which holds a small widget. */
const LEAST_HEIGHT = 14

/** The lowest row span that a resize gives a tile with no `minSize`, which holds its header row. */
const LEAST_RESIZE_HEIGHT = 4

/**
 * The limits of each tile, for a change of the board that another tile makes. In
 * the re-pack, the widths read the narrowest canvas that shows the saved layout.
 * So a reorder there never makes the board need a wider canvas.
 *
 * @param stack - The layout that a reorder in the re-pack starts from. The default
 * is the saved layout when the board paints the re-pack.
 *
 * @internal
 */
export function tilingLimits(
	store: DashboardStore,
	pitch: number,
	leastHeight = LEAST_HEIGHT,
	stack: readonly DashboardCell[] | null = null,
): DashboardLimits {
	const { columns, gap, demands } = store.getState()

	const { projected, canonical } = store.getView()

	const from = stack ?? (projected ? canonical : null)

	const floor = (demand: DashboardTileDemands) => {
		if (from === null) return resizeFloor(demand, { columns, gap, pitch })

		const { minWidth = 0, minSize } = demand

		return Math.max(
			minSize?.w ?? LEAST_WIDTH,
			legibleColumns(minWidth, from, { gap, columns, demands }),
		)
	}

	return new Map(
		[...demands].map(([id, demand]) => [
			id,
			{
				minW: floor(demand),
				minH: demand.minSize?.h ?? leastHeight,
				maxW: demand.maxSize?.w,
				maxH: demand.maxSize?.h,
				ratio: demand.ratio,
			},
		]),
	)
}

/**
 * The pitch and the limits of one resize of the tile `id`, or `null` when the tile cannot resize.
 *
 * @internal
 */
export function resizeContext(store: DashboardStore, canvas: HTMLElement | null, id: string) {
	const measure = measureGesture(store, 'resize', canvas)

	const origin = measure?.view.cells.get(id)

	if (measure === null || origin === undefined || origin.static) return null

	const { pitch, inline, snapshot } = measure

	const { columns, gap, demands } = store.getState()

	const demand = demands.get(id)

	const limits = resizeLimits(demand, columns, resizeFloor(demand, { columns, gap, pitch }))

	return {
		origin,
		pitch,
		inline,
		snapshot,
		limits,
		tiles: tilingLimits(store, pitch, LEAST_RESIZE_HEIGHT),
	}
}

/**
 * The resize gestures of the dashboard: `startResize` for the press of a
 * splitter, and one arrow-key step on a focused splitter. The pure
 * {@link resizePreview} decides each preview, so the tiles around the edge give or
 * take the difference. A pointer drag counts its travel in the canvas, so a scroll during the drag keeps the
 * edge under the pointer. The canvas does not get shorter during the drag, so a
 * shrink never clamps a scroll into more travel.
 *
 * @internal
 */
export function useDashboardResize({
	store,
	canvasRef,
	commit,
	onResizeStart,
	onResizeEnd,
}: DashboardResizeOptions): DashboardResizeHandlers {
	// The handlers read the newest callbacks, and they keep their identity.
	const commitCells = useStableEvent(commit)

	const reportResizeStart = useStableEvent((event: DashboardGestureStart) => onResizeStart?.(event))

	const reportResizeEnd = useStableEvent((event: DashboardGestureEnd) => onResizeEnd?.(event))

	// The end of the live pointer resize. One resize runs at a time, so a palm that
	// lands on a second splitter mid-resize starts nothing.
	const live = useRef<DashboardResize | null>(null)

	const startResize = useStableEvent(
		(id: string, edge: DashboardResizeEdge, point: AxisPoint): DashboardResize | null => {
			const canvas = canvasRef.current

			const context = live.current === null ? resizeContext(store, canvas, id) : null

			if (canvas === null || context === null) return null

			const { origin, pitch, inline, snapshot, limits, tiles } = context

			// The travel counts in the canvas and not in the viewport. A scroll during the
			// gesture moves the content under the pointer, so the edge moves with the content.
			const inCanvas = ({ x, y }: AxisPoint) => {
				const box = canvas.getBoundingClientRect()

				return { x: x - box.left, y: y - box.top }
			}

			const from = inCanvas(point)

			// The canvas does not get shorter during the gesture. At the end of a scroll box, a
			// shorter canvas makes the browser clamp the scroll. The scroll listener then reads
			// the clamp as travel, and a still pointer shrinks the tile again on each frame.
			const restMinHeight = canvas.style.minHeight

			let held = 0

			// The hold only rises: each read takes the height that the last preview painted. The
			// read is in layout px, as the min-height is. A client rect has the zoom and the
			// transforms of the ancestors, so a hold from it grows the canvas on each read.
			const holdHeight = () => {
				const height = Number.parseFloat(getComputedStyle(canvas).height)

				if (height <= held) return

				held = height

				canvas.style.minHeight = `${height}px`
			}

			// The last pointer point in the viewport. A scroll reads it again against the canvas.
			let pointer = point

			const update = () => {
				const gesture = store.getState().gesture

				if (gesture?.kind !== 'resize') return

				holdHeight()

				const { x, y } = inCanvas(pointer)

				// The end edge of a right-to-left tile is its left edge, so a travel to the left grows it.
				const dw = drivesWidth(edge) ? (inline * (x - from.x)) / pitch : 0

				const dh = drivesHeight(edge, limits.ratio) ? ((y - from.y) * ROW_SUBDIVISION) / pitch : 0

				const preview = resizePreview(snapshot, id, origin.w + dw, origin.h + dh, limits, tiles)

				if (samePreview(preview, gesture.preview)) return

				store.setState({ gesture: { ...gesture, preview } })
			}

			const listening = new AbortController()

			// A scroll event does not bubble, so the capture phase on the window reads each scroll box.
			window.addEventListener('scroll', update, {
				capture: true,
				passive: true,
				signal: listening.signal,
			})

			// Each resize holds its own steps, so the end of a refused press on another
			// splitter, such as a palm, does not end this resize.
			const finish = (keep: boolean) => {
				if (live.current !== resize) return

				listening.abort()

				live.current = null

				// No listener is left, so a clamp that the release causes moves no edge.
				canvas.style.minHeight = restMinHeight

				endGesture(store, id, keep, { commit: commitCells, onEnd: reportResizeEnd })
			}

			const resize: DashboardResize = {
				move: (next) => {
					if (live.current !== resize) return

					pointer = next

					update()
				},
				end: () => finish(true),
				cancel: () => finish(false),
			}

			live.current = resize

			holdHeight()

			startGesture(store, 'resize', id, context, reportResizeStart)

			return resize
		},
	)

	const resizeTo = useCallback(
		(id: string, edge: DashboardResizeEdge, span: number) => {
			const context = resizeContext(store, canvasRef.current, id)

			if (context === null) return

			const { origin, snapshot, limits, tiles } = context

			const w = drivesWidth(edge) ? span : origin.w

			const h = drivesHeight(edge, limits.ratio) ? span : origin.h

			const preview = resizePreview(snapshot, id, w, h, limits, tiles)

			if (preview === null) return

			const { failure } = commitCells(preview)

			if (failure !== undefined) throw failure.error
		},
		[store, canvasRef, commitCells],
	)

	return { startResize, resizeTo }
}
