'use client'

import { type RefObject, useCallback, useMemo, useRef } from 'react'
import { useStableEvent } from '../../hooks/use-stable-event'
import type { AxisPoint } from '../../primitives/touch/touch-axis-intent'
import { type DashboardCommit, endGesture, measureGesture, startGesture } from './dashboard-gesture'
import { type DashboardCell, ROW_SUBDIVISION } from './engine/dashboard-layout'
import {
	type DashboardResizeEdge,
	drivesHeight,
	drivesWidth,
	resizeFloor,
	resizeLimits,
	resizePreview,
	samePreview,
} from './engine/dashboard-resize'
import type { DashboardStore } from './engine/dashboard-store'
import type { DashboardGestureEndEvent, DashboardGestureStartEvent } from './types'

/** Options for {@link useDashboardResize}. @internal */
export type DashboardResizeOptions = {
	/** The store of the dashboard. */
	store: DashboardStore
	/** The canvas element, which gives the column pitch. */
	canvasRef: RefObject<HTMLElement | null>
	/** Commits the cells of a preview, and returns what the commit leaves. */
	commit: (cells: readonly DashboardCell[]) => DashboardCommit
	/** Receives the start of each pointer resize. */
	onResizeStart?: (event: DashboardGestureStartEvent) => void
	/** Receives the end of each pointer resize. */
	onResizeEnd?: (event: DashboardGestureEndEvent) => void
}

/** What {@link useDashboardResize} returns. @internal */
export type DashboardResizeHandlers = {
	/**
	 * The steps of a pointer resize. The press of a splitter calls them
	 * (`useTouchAxis`), so the press holds the capture, the cursor, and Escape.
	 */
	resize: {
		/** Starts the resize of the tile `id` from `edge` at a point. Returns `false` when the tile cannot resize, or while another resize runs. */
		start: (id: string, edge: DashboardResizeEdge, point: AxisPoint) => boolean
		move: (point: AxisPoint) => void
		/** Ends the resize of the tile `id` from `edge`, and commits its preview. Another splitter ends nothing. */
		end: (id: string, edge: DashboardResizeEdge) => void
		/** Ends the resize of the tile `id` from `edge` as canceled, so the tile goes back to its start. */
		cancel: (id: string, edge: DashboardResizeEdge) => void
	}
	/**
	 * Resizes the span that `edge` drives toward `span`, in columns or rows, and
	 * commits it at once. A key on the splitter of the edge sets it.
	 */
	resizeTo: (id: string, edge: DashboardResizeEdge, span: number) => void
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

	return { origin, pitch, inline, snapshot, limits }
}

/**
 * The resize gestures of the dashboard: the steps of a pointer drag on a
 * splitter, whose press calls them, and one arrow-key step on a focused splitter. The pure {@link resizePreview} decides
 * each preview, so a tile grows until it meets a neighbor or an edge. A pointer
 * drag counts its travel in the canvas, so a scroll during the drag keeps the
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

	const reportResizeStart = useStableEvent((event: DashboardGestureStartEvent) =>
		onResizeStart?.(event),
	)

	const reportResizeEnd = useStableEvent((event: DashboardGestureEndEvent) => onResizeEnd?.(event))

	// The end of the live pointer resize. One resize runs at a time, so a palm that
	// lands on a second splitter mid-resize starts nothing.
	const live = useRef<{
		id: string
		edge: DashboardResizeEdge
		move: (point: AxisPoint) => void
		finish: (keep: boolean) => void
	} | null>(null)

	const start = useStableEvent((id: string, edge: DashboardResizeEdge, point: AxisPoint) => {
		const canvas = canvasRef.current

		const context = live.current === null ? resizeContext(store, canvas, id) : null

		if (canvas === null || context === null) return false

		const { origin, pitch, inline, snapshot, limits } = context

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

			const preview = resizePreview(snapshot, id, origin.w + dw, origin.h + dh, limits)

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

		const finish = (keep: boolean) => {
			listening.abort()

			live.current = null

			// No listener is left, so a clamp that the release causes moves no edge.
			canvas.style.minHeight = restMinHeight

			endGesture(store, id, keep, { commit: commitCells, onEnd: reportResizeEnd })
		}

		const move = (next: AxisPoint) => {
			pointer = next

			update()
		}

		live.current = { id, edge, move, finish }

		holdHeight()

		startGesture(store, 'resize', id, context, reportResizeStart)

		return true
	})

	// The end and the cancel of a press on another splitter, such as a palm that the
	// board refused, do not end the resize that runs.
	const resize = useMemo(() => {
		const finish = (id: string, edge: DashboardResizeEdge, keep: boolean) => {
			const resizing = live.current

			if (resizing?.id === id && resizing.edge === edge) resizing.finish(keep)
		}

		return {
			start,
			move: (point: AxisPoint) => live.current?.move(point),
			end: (id: string, edge: DashboardResizeEdge) => finish(id, edge, true),
			cancel: (id: string, edge: DashboardResizeEdge) => finish(id, edge, false),
		}
	}, [start])

	const resizeTo = useCallback(
		(id: string, edge: DashboardResizeEdge, span: number) => {
			const context = resizeContext(store, canvasRef.current, id)

			if (context === null) return

			const { origin, snapshot, limits } = context

			const w = drivesWidth(edge) ? span : origin.w

			const h = drivesHeight(edge, limits.ratio) ? span : origin.h

			const preview = resizePreview(snapshot, id, w, h, limits)

			if (preview === null) return

			const { failure } = commitCells(preview)

			if (failure !== undefined) throw failure.error
		},
		[store, canvasRef, commitCells],
	)

	return { resize, resizeTo }
}
