'use client'

import type { PointerEvent as ReactPointerEvent, RefObject } from 'react'
import { useCallback, useRef, useState } from 'react'
import type { DragCursor } from '../../hooks/use-drag-cursor'
import { holdDragCursor } from '../../hooks/use-drag-cursor'
import { useStableEvent } from '../../hooks/use-stable-event'
import { createAxisGate } from '../../primitives/touch/touch-axis-intent'
import { claimEscape } from '../../utilities/dismiss-layers'
import { holdTextSelection } from '../../utilities/hold-text-selection'
import { createPressOwner } from '../../utilities/primary-press'
import type { DashboardCommit } from './dashboard-gesture'
import { endGesture, measureGesture, startGesture } from './dashboard-gesture'
import type { DashboardCell } from './engine/dashboard-layout'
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
	 * Takes the `pointerdown` of a handle. A mouse press and a press on the corner
	 * start the resize at once. A finger or a pen on an edge starts it at the first
	 * move along the axis of the edge.
	 */
	beginResize: (
		id: string,
		edge: DashboardResizeEdge,
		event: ReactPointerEvent<HTMLElement>,
	) => void
	/**
	 * Resizes the span that `edge` drives toward `span`, in columns or rows, and
	 * commits it at once. A key on the splitter of the edge sets it.
	 */
	resizeTo: (id: string, edge: DashboardResizeEdge, span: number) => void
	/**
	 * Ends the live pointer resize as canceled, and detaches its listeners. With an
	 * `id`, it ends only a resize of that tile. It does nothing when no such resize
	 * is live.
	 */
	cancelResize: (id?: string) => void
}

/**
 * The cursor that one resize holds: the cursor of its splitter at rest. The corner
 * sits at the end edge, so a right-to-left tile slants the cursor the other way.
 */
function edgeCursor(edge: DashboardResizeEdge, inline: 1 | -1): DragCursor {
	if (edge === 'e') return 'ew-resize'

	if (edge === 's') return 'ns-resize'

	return inline === 1 ? 'nwse-resize' : 'nesw-resize'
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
 * The resize gestures of the dashboard: a pointer drag on a splitter, and one
 * arrow-key step on a focused splitter. The pure {@link resizePreview} decides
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

	// The tile and the end of the live pointer resize. A splitter that unmounts
	// takes its own listeners away, so the board ends the gesture through this ref.
	const live = useRef<{ id: string; finish: (keep: boolean) => void } | null>(null)

	// The pointer that drives the resize. A palm that lands on a splitter mid-resize starts
	// no second resize, and its events do not move or end this one.
	const [press] = useState(createPressOwner)

	const beginResize = useCallback(
		(id: string, edge: DashboardResizeEdge, event: ReactPointerEvent<HTMLElement>) => {
			// A context-menu press can lose its release, so only a primary press starts a resize.
			if (!press.claim(event)) return

			holdTextSelection(event)

			const canvas = canvasRef.current

			const context = resizeContext(store, canvas, id)

			if (canvas === null || context === null) {
				press.release()

				return
			}

			event.preventDefault()

			const { origin, pitch, inline, snapshot, limits } = context

			const handle = event.currentTarget

			const pointerId = event.pointerId

			// The travel counts in the canvas and not in the viewport. A scroll during the
			// gesture moves the content under the pointer, so the edge moves with the content.
			const inCanvas = (x: number, y: number) => {
				const box = canvas.getBoundingClientRect()

				return { x: x - box.left, y: y - box.top }
			}

			const start = inCanvas(event.clientX, event.clientY)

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
			let pointer = { x: event.clientX, y: event.clientY }

			// A finger or a pen drags an edge only when it moves along the axis of the
			// edge, so a swipe along the other axis scrolls the page. The corner drags
			// along both axes, and a mouse drags each handle, from the press.
			const gate =
				edge === 'se' ? null : createAxisGate(event, edge === 'e' ? 'horizontal' : 'vertical')

			// Releases the cursor of the edge once the resize starts.
			let releaseCursor: (() => void) | null = null

			const begin = () => {
				holdHeight()

				// The cursor of the edge stays on the page until `finish`, over the tiles
				// and the controls that the pointer crosses.
				releaseCursor = holdDragCursor(edgeCursor(edge, inline))

				startGesture(store, 'resize', id, context, reportResizeStart)
			}

			const update = () => {
				const gesture = store.getState().gesture

				if (gesture?.kind !== 'resize') return

				holdHeight()

				const { x, y } = inCanvas(pointer.x, pointer.y)

				// The end edge of a right-to-left tile is its left edge, so a travel to the left grows it.
				const dw = drivesWidth(edge) ? (inline * (x - start.x)) / pitch : 0

				const dh = drivesHeight(edge, limits.ratio) ? ((y - start.y) * ROW_SUBDIVISION) / pitch : 0

				const preview = resizePreview(snapshot, id, origin.w + dw, origin.h + dh, limits)

				if (samePreview(preview, gesture.preview)) return

				store.setState({ gesture: { ...gesture, preview } })
			}

			const move = (moveEvent: PointerEvent) => {
				if (!press.owns(moveEvent)) return

				// A press that is still a tap moves nothing, and a press that pans the
				// page is not a resize.
				if (gate !== null && releaseCursor === null) {
					const intent = gate.read({ x: moveEvent.clientX, y: moveEvent.clientY })

					if (intent === 'pan') finish(false)

					if (intent !== 'drag') return

					begin()
				}

				pointer = { x: moveEvent.clientX, y: moveEvent.clientY }

				update()
			}

			// One signal detaches each listener that the gesture added.
			const listening = new AbortController()

			const finish = (keep: boolean) => {
				if (listening.signal.aborted) return

				listening.abort()

				// No listener is left, so a clamp that the release causes moves no edge.
				canvas.style.minHeight = restMinHeight

				live.current = null

				press.release()

				if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId)

				// A press that did not start a resize has nothing else to end.
				if (releaseCursor === null) return

				releaseCursor()

				endGesture(store, id, keep, {
					commit: commitCells,
					onEnd: reportResizeEnd,
				})
			}

			const { signal } = listening

			handle.addEventListener('pointermove', move, { signal })

			// The release of another pointer does not end the resize.
			const end = (keep: boolean) => (endEvent: PointerEvent) => {
				if (press.owns(endEvent)) finish(keep)
			}

			handle.addEventListener('pointerup', end(true), { signal })

			handle.addEventListener('pointercancel', end(false), { signal })

			handle.addEventListener('lostpointercapture', end(false), { signal })

			// The end of the gesture releases its claim of Escape.
			signal.addEventListener('abort', claimEscape({ view: window, onEscape: () => finish(false) }))

			// A scroll event does not bubble, so the capture phase on the window reads each scroll box.
			window.addEventListener('scroll', update, { capture: true, passive: true, signal })

			live.current = { id, finish }

			// The handle captures the pointer at the press, also while the gate waits. A
			// pen has no implicit capture, so a pen that leaves the thin edge before the
			// gate decides would otherwise send its release to another element. The
			// capture does not change the pan of the page.
			handle.setPointerCapture(pointerId)

			if (gate === null || gate.read(gate.origin) === 'drag') begin()
		},
		[store, canvasRef, press, commitCells, reportResizeStart, reportResizeEnd],
	)

	const cancelResize = useCallback((id?: string) => {
		const resize = live.current

		if (resize !== null && (id === undefined || resize.id === id)) resize.finish(false)
	}, [])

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

	return { beginResize, resizeTo, cancelResize }
}
