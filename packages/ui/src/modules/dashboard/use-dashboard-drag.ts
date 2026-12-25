'use client'

import type { Announcements, DndContextProps, DragMoveEvent, DragStartEvent } from '@dnd-kit/core'
import { getClientRect } from '@dnd-kit/core'
import type { RefObject } from 'react'
import { useCallback, useMemo, useRef, useSyncExternalStore } from 'react'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useIntl } from '../../primitives/intl/context'
import type { IntlShape } from '../../primitives/intl/types'
import { useSortableContext } from '../../primitives/sortable/use-sortable-context'
import { clamp } from '../../utilities/clamp'
import type { DashboardCommit } from './dashboard-gesture'
import { endGesture, measureGesture, startGesture } from './dashboard-gesture'
import type { DashboardStackPlace } from './engine/dashboard-announcements'
import {
	describeDragAtStart,
	describeDragCancel,
	describeDragEnd,
	describeDragMove,
	describeDragStart,
	describeOthers,
	describeStackAtStart,
	describeStackCancel,
	describeStackEnd,
	describeStackMove,
	describeStackStart,
} from './engine/dashboard-announcements'
import type { DashboardDragPlan, DashboardOffset } from './engine/dashboard-drag'
import { planDrag, stackPreview, travelOffset } from './engine/dashboard-drag'
import type { DashboardCell } from './engine/dashboard-layout'
import { ROW_SUBDIVISION, readingOrder } from './engine/dashboard-layout'
import type { DashboardStore } from './engine/dashboard-store'
import type { DashboardGestureEnd, DashboardGestureStart } from './types'
import { tilingLimits } from './use-dashboard-resize'

/** Options for {@link useDashboardDrag}. @internal */
export type DashboardDragOptions = {
	/** The store of the dashboard. */
	store: DashboardStore
	/** The canvas element, which gives the column pitch at the start of a drag. */
	canvasRef: RefObject<HTMLElement | null>
	/** Commits the cells of a preview, and returns what the commit leaves. */
	commit: (cells: readonly DashboardCell[]) => DashboardCommit
	/** Receives the start of each drag. */
	onDragStart?: (event: DashboardGestureStart) => void
	/** Receives the end of each drag. */
	onDragEnd?: (event: DashboardGestureEnd) => void
	/** Ends a live keyboard lift. A pointer drag calls it before it starts. */
	endLift: () => void
}

/** What {@link useDashboardDrag} returns. @internal */
export type DashboardDragHandlers = {
	/** The props for `DndContext`. */
	context: DndContextProps
	/**
	 * Ends the live drag as canceled, and ends the dnd-kit drag with it. It does
	 * nothing when no drag is live.
	 */
	cancelDrag: () => void
}

/** The last drag that dnd-kit started. */
type SensedDrag = {
	/** The id of the dragged tile. */
	id: string
	/** Whether the store gesture owns the drag. A drag that the board refused or canceled does not. */
	owned: boolean
	/** Whether dnd-kit still runs the drag. */
	live: boolean
	/** The window of the canvas, where the dnd-kit sensor listens. */
	view: Window | null
}

/**
 * A drag in the re-pack, which reorders the tiles as a list. The centers come
 * from the layout box of each tile at the start, so a running glide does not
 * move them.
 */
type StackDrag = {
	/** The ids of the tiles in reading order at the start. */
	order: readonly string[]
	/** The center of each tile at the start, in px from the canvas. */
	centers: ReadonlyMap<string, DashboardOffset>
	/** The place in `order` that the preview shows. */
	index: number
	/** The place in `order` at the start. */
	start: number
}

/** The center of each tile on the canvas, from its layout box. */
function tileCenters(canvas: HTMLElement): Map<string, DashboardOffset> {
	const centers = new Map<string, DashboardOffset>()

	for (const tile of canvas.querySelectorAll<HTMLElement>(':scope > [data-tile-id]')) {
		const id = tile.dataset.tileId

		if (id === undefined) continue

		centers.set(id, {
			x: tile.offsetLeft + tile.offsetWidth / 2,
			y: tile.offsetTop + tile.offsetHeight / 2,
		})
	}

	return centers
}

/**
 * The place in `order` of the tile whose start center is nearest to `point`. The
 * dragged tile counts at its own start center, so a short travel keeps its place.
 */
function nearestPlace(stack: StackDrag, point: DashboardOffset): number {
	let best = stack.start

	let distance = Number.POSITIVE_INFINITY

	stack.order.forEach((id, index) => {
		const center = stack.centers.get(id)

		if (center === undefined) return

		const d = (center.x - point.x) ** 2 + (center.y - point.y) ** 2

		if (d < distance) {
			best = index

			distance = d
		}
	})

	return best
}

/**
 * Previews the target cell that the pointer travel `delta` reaches on the saved
 * layout. `target` holds the last target, so a move inside one unit does nothing.
 * `plan` holds the previews of the drag, which the first move makes.
 */
function moveOnGrid(
	store: DashboardStore,
	delta: DashboardOffset,
	target: { current: { x: number; y: number } | null },
	plan: { current: DashboardDragPlan | null },
): void {
	const { gesture, columns } = store.getState()

	if (gesture?.kind !== 'drag') return

	// The view paints the dragged tile at its start cell, and it holds the travel range.
	const { cells, travel } = store.getView()

	const origin = cells.get(gesture.id)

	if (origin === undefined || travel === null) return

	const { pitch, inline } = gesture

	const offset = travelOffset(origin, delta, travel, pitch, inline)

	// In a right-to-left board a travel to the right moves toward column 0. The center
	// of the tile can reach each column, so a tile as wide as the board can join a row.
	const x = Math.round(
		clamp(origin.x + (inline * delta.x) / pitch, -origin.w / 2, columns - origin.w / 2),
	)

	const y = Math.round(origin.y + (offset.y * ROW_SUBDIVISION) / pitch)

	const prev = target.current

	if (prev !== null && prev.x === x && prev.y === y) return

	target.current = { x, y }

	plan.current ??= planDrag(gesture.snapshot, gesture.id, columns, tilingLimits(store, pitch))

	const preview = plan.current(x, y)

	// A step from no change to no change changes nothing that a reader sees.
	if (preview === null && gesture.preview === null) return

	store.setState({
		gesture: {
			...gesture,
			preview: preview?.cells ?? null,
			change: preview?.kind ?? null,
			partner: preview?.partner ?? null,
		},
	})
}

/** Starts a drag in the re-pack of the tile `id`. */
function startStack(
	snapshot: readonly DashboardCell[],
	id: string,
	canvas: HTMLElement,
): StackDrag {
	const order = readingOrder(snapshot)

	const start = order.indexOf(id)

	return { order, centers: tileCenters(canvas), index: start, start }
}

/** Previews the place in the re-pack that the pointer travel `delta` reaches. */
function moveInStack(store: DashboardStore, stack: StackDrag, delta: DashboardOffset): void {
	const { gesture, columns } = store.getState()

	const center = gesture === null ? undefined : stack.centers.get(gesture.id)

	if (gesture?.kind !== 'drag' || center === undefined) return

	const index = nearestPlace(stack, { x: center.x + delta.x, y: center.y + delta.y })

	if (index === stack.index) return

	stack.index = index

	const preview = stackPreview(
		gesture.snapshot,
		gesture.id,
		index,
		columns,
		tilingLimits(store, gesture.pitch),
	)

	// A step from no change to no change changes nothing that a reader sees.
	if (preview === null && gesture.preview === null) return

	store.setState({ gesture: { ...gesture, preview, change: preview && 'move', partner: null } })
}

/**
 * Ends the dnd-kit drag through its own cancel path. The library has no cancel for
 * a caller outside its sensors, but each sensor cancels on a resize of its window.
 * The sensor then lets go of the keys and the pointer of the page. Each other
 * resize listener of the window also receives the event.
 */
function cancelSensor(drag: SensedDrag): void {
	if (drag.live) drag.view?.dispatchEvent(new Event('resize'))
}

/** Whether the store gesture owns the last drag that dnd-kit started, of the tile `id`. */
function ownsDrag(drag: SensedDrag | null, id: string): boolean {
	return drag?.owned === true && drag.id === id
}

/** The name that the live region reads for a tile. */
function getLabel(store: DashboardStore, id: string): string {
	return store.getState().demands.get(id)?.label ?? id
}

/** The cell of `id` in the preview of the live drag, else in its snapshot. */
function currentCell(store: DashboardStore, id: string): DashboardCell | null {
	const gesture = store.getState().gesture

	const cells = gesture?.preview ?? gesture?.snapshot ?? []

	return cells.find((cell) => cell.id === id) ?? null
}

/**
 * The pointer drag orchestration of the dashboard. dnd-kit supplies the
 * pointer sensor and the live region. The keyboard lift of each tile is in
 * `useDashboardTileDrag`, and it commits steps. The policy is the pure
 * {@link planDrag}, and it reads only the snapshot from the start of the drag.
 *
 * The target is the start cell plus the pointer delta in grid units, rounded. Its
 * row stays in the travel range. Its column can go past the range by half of the
 * tile, so the center of a wide tile reaches each column. Nothing re-simulates
 * until the target changes by a whole unit.
 *
 * In the re-pack, a drag reorders the tiles as a list ({@link stackPreview}).
 * The target is the place of the tile whose start center is nearest to the
 * center of the traveling tile.
 *
 * @returns The props for `DndContext`, and the cancel of the live drag.
 * @internal
 */
export function useDashboardDrag({
	store,
	canvasRef,
	commit,
	onDragStart,
	onDragEnd,
	endLift,
}: DashboardDragOptions): DashboardDragHandlers {
	const intl = useIntl()

	/** The last target, so a move inside one unit does nothing. */
	const targetRef = useRef<{ x: number; y: number } | null>(null)

	/** The previews of the live drag, or `null` before its first move. */
	const planRef = useRef<DashboardDragPlan | null>(null)

	// The handlers read the newest callbacks, and they keep their identity.
	const commitCells = useStableEvent(commit)

	const reportDragStart = useStableEvent((event: DashboardGestureStart) => onDragStart?.(event))

	const reportDragEnd = useStableEvent((event: DashboardGestureEnd) => onDragEnd?.(event))

	// The announcements read it after the end of the drag, so it stays until the next start.
	const sensed = useRef<SensedDrag | null>(null)

	// The drag in the re-pack, or `null` for a drag on the saved layout. It stays until the next start.
	const stackRef = useRef<StackDrag | null>(null)

	/** The box of the dragged tile at its first measure, or `null` before it. */
	const boxRef = useRef<ReturnType<typeof getClientRect> | null>(null)

	// dnd-kit takes each move of the measured box out of the pointer offset. In the
	// re-pack, the tile takes its own move out (`useDashboardTileDrag`), so dnd-kit
	// keeps the box of the start and no move counts two times.
	const measuring = useMemo<DndContextProps['measuring']>(
		() => ({
			draggable: {
				measure: (node) => {
					const box = boxRef.current ?? getClientRect(node, { ignoreTransform: true })

					boxRef.current = box

					return box
				},
			},
		}),
		[],
	)

	const handleDragStart = useCallback(
		(event: DragStartEvent) => {
			const id = String(event.active.id)

			boxRef.current = null

			const canvas = canvasRef.current

			const measure = measureGesture(store, 'drag', canvas)

			const view = canvas?.ownerDocument.defaultView ?? null

			sensed.current = {
				id,
				owned: measure !== null,
				live: true,
				view,
			}

			stackRef.current = null

			if (measure === null || canvas === null) return

			targetRef.current = null

			planRef.current = null

			if (measure.view.projected) stackRef.current = startStack(measure.snapshot, id, canvas)

			// The lift ends first, so each start of a drag follows the end of the last.
			endLift()

			startGesture(store, 'drag', id, measure, reportDragStart)
		},
		[store, canvasRef, endLift, reportDragStart],
	)

	const handleDragMove = useCallback(
		(event: DragMoveEvent) => {
			const gesture = store.getState().gesture

			if (gesture?.kind !== 'drag' || gesture.pitch <= 0) return

			const stack = stackRef.current

			if (stack === null) moveOnGrid(store, event.delta, targetRef, planRef)
			else moveInStack(store, stack, event.delta)
		},
		[store],
	)

	/** Ends the live drag: `keep` commits its preview, else it returns to the snapshot. */
	const finishDrag = useCallback(
		(keep: boolean) => {
			const gesture = store.getState().gesture

			if (gesture?.kind !== 'drag') return

			targetRef.current = null

			endGesture(store, gesture.id, keep, {
				commit: commitCells,
				onEnd: reportDragEnd,
			})
		},
		[store, reportDragEnd, commitCells],
	)

	/** Receives the end of the dnd-kit drag: `keep` for a drop, else a cancel. */
	const handleSensorEnd = useCallback(
		(keep: boolean) => {
			if (sensed.current !== null) sensed.current.live = false

			finishDrag(keep)
		},
		[finishDrag],
	)

	const handleDragEnd = useCallback(() => handleSensorEnd(true), [handleSensorEnd])

	const handleDragCancel = useCallback(() => handleSensorEnd(false), [handleSensorEnd])

	const cancelDrag = useCallback(() => {
		const drag = sensed.current

		if (drag !== null) {
			cancelSensor(drag)

			// A dnd-kit drag that outlives the cancel belongs to no gesture.
			drag.owned = false
		}

		finishDrag(false)
	}, [finishDrag])

	// The live region of dnd-kit writes a text only when it changes, so a repeated
	// sentence is not spoken again.
	const gridAnnouncements = useMemo<Announcements>(() => {
		// A drag that the store does not own moves nothing, so it says nothing.
		const owns = (id: string) => ownsDrag(sensed.current, id)

		return {
			onDragStart: ({ active }) => {
				const id = String(active.id)

				if (!owns(id)) return undefined

				const cell = currentCell(store, id)

				return cell
					? describeDragStart(intl, getLabel(store, id), cell, store.getState().columns)
					: undefined
			},
			onDragMove: ({ active }) => {
				const id = String(active.id)

				if (!owns(id)) return undefined

				const { gesture, columns } = store.getState()

				const start = gesture?.snapshot.find((item) => item.id === id)

				const target = targetRef.current

				// A target at the start cell has no preview, as a blocked target has. But the tile can go there.
				if (start !== undefined && target?.x === start.x && target.y === start.y) {
					return describeDragAtStart(intl, getLabel(store, id), start, columns)
				}

				const cell = gesture?.preview?.find((item) => item.id === id) ?? null

				const partner = gesture?.partner ? getLabel(store, gesture.partner) : null

				return describeDragMove(
					intl,
					getLabel(store, id),
					cell,
					columns,
					gesture?.change ?? null,
					partner,
				)
			},
			onDragOver: () => undefined,
			onDragEnd: ({ active }) => {
				const id = String(active.id)

				if (!owns(id)) return undefined

				const settled = store.getState().gesture?.kind === 'settle'

				const cell = settled ? currentCell(store, id) : (store.getView().cells.get(id) ?? null)

				if (cell === null) return undefined

				const { gesture, columns } = store.getState()

				const text = describeDragEnd(intl, getLabel(store, id), cell, columns, settled)

				return settled && gesture?.preview
					? describeOthers(intl, text, id, gesture.snapshot, gesture.preview)
					: text
			},
			onDragCancel: ({ active }) => {
				const id = String(active.id)

				if (!owns(id)) return undefined

				const cell = store.getView().cells.get(id)

				return cell
					? describeDragCancel(intl, getLabel(store, id), cell, store.getState().columns)
					: undefined
			},
		}
	}, [store, intl])

	// A drag in the re-pack names the place of the tile in reading order.
	const stackAnnouncements = useMemo<Announcements>(() => {
		const say = (
			id: string,
			describe: (intl: IntlShape, label: string, place: DashboardStackPlace) => string,
			at: (stack: StackDrag) => number,
		) => {
			const stack = stackRef.current

			if (stack === null || !ownsDrag(sensed.current, id)) return undefined

			return describe(intl, getLabel(store, id), {
				position: at(stack) + 1,
				total: stack.order.length,
			})
		}

		return {
			onDragStart: ({ active }) => say(String(active.id), describeStackStart, (s) => s.start),
			// Over the start place, a drop changes nothing, as on the grid.
			onDragMove: ({ active }) => {
				const stack = stackRef.current

				const atStart = stack !== null && stack.index === stack.start

				return say(
					String(active.id),
					atStart ? describeStackAtStart : describeStackMove,
					(s) => s.index,
				)
			},
			onDragOver: () => undefined,
			// A drop that commits ends in the settle phase, at the place of the preview.
			onDragEnd: ({ active }) =>
				say(String(active.id), describeStackEnd, (s) =>
					store.getState().gesture?.kind === 'settle' ? s.index : s.start,
				),
			onDragCancel: ({ active }) => say(String(active.id), describeStackCancel, (s) => s.start),
		}
	}, [store, intl])

	const announcements = useMemo<Announcements>(() => {
		const pick = () => (stackRef.current === null ? gridAnnouncements : stackAnnouncements)

		return {
			onDragStart: (event) => pick().onDragStart(event),
			onDragMove: (event) => pick().onDragMove?.(event),
			onDragOver: (event) => pick().onDragOver(event),
			onDragEnd: (event) => pick().onDragEnd(event),
			onDragCancel: (event) => pick().onDragCancel(event),
		}
	}, [gridAnnouncements, stackAnnouncements])

	// The store gesture owns the drag. The dnd-kit drag of a tile can outlive the
	// gesture after an edit exit, and the tile can unmount before the drag ends.
	const readDragging = () => store.getState().gesture?.kind === 'drag'

	const dragging = useSyncExternalStore(store.subscribe, readDragging, readDragging)

	// The keyboard lift of each tile commits steps, so dnd-kit reads only the
	// pointer. The root ends the gesture itself at a lock or an edit exit, so a
	// later drop of the dnd-kit drag finds no gesture to commit.
	const { contextProps } = useSortableContext({ keyboard: 'lift', announcements, dragging })

	const context = useMemo<DndContextProps>(
		() => ({
			...contextProps,
			measuring,
			onDragStart: handleDragStart,
			onDragMove: handleDragMove,
			onDragEnd: handleDragEnd,
			onDragCancel: handleDragCancel,
		}),
		[contextProps, measuring, handleDragStart, handleDragMove, handleDragEnd, handleDragCancel],
	)

	return { context, cancelDrag }
}
