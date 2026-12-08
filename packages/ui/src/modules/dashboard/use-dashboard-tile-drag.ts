'use client'

import type { DraggableAttributes, DraggableSyntheticListeners } from '@dnd-kit/core'
import { useDraggable } from '@dnd-kit/core'
import type { FocusEvent, KeyboardEvent, RefObject } from 'react'
import { useCallback, useLayoutEffect, useMemo, useState } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { useKeyboardLifted } from '../../hooks/use-keyboard-lifted'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useControlLock } from '../../primitives/control/context'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useIntl } from '../../primitives/intl/context'
import { sortableMessages } from '../../primitives/sortable/sortable-messages'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import { useDashboardActions, useDashboardStoreContext } from './context'
import type { DashboardDragTravel, DashboardOffset } from './engine/dashboard-drag'
import { travelOffset } from './engine/dashboard-drag'
import type { DashboardCell } from './engine/dashboard-layout'
import type { DashboardState, DashboardView } from './engine/dashboard-store'
import type { DashboardTileStep } from './use-dashboard-steps'
import { useDashboardStore } from './use-dashboard-store'

/** What {@link useDashboardTileDrag} returns. @internal */
export type DashboardTileDrag = {
	/** Whether the store gesture drags this tile, or the keyboard lifts it. */
	dragging: boolean
	/**
	 * Whether the keyboard lifts this tile. Each step of a lift snaps the tile to
	 * its new cell, so the step can scroll the grip into view at once.
	 */
	lifted: boolean
	/** The clamped pointer offset while the tile is dragged, else `null`. */
	carried: DashboardOffset | null
	/** The ref for the tile shell. */
	setNodeRef: (element: HTMLElement | null) => void
	/** The tile shell, which `setNodeRef` holds. */
	node: RefObject<HTMLElement | null>
	/** The props for the drag grip: the pointer activator of dnd-kit, and the keyboard lift. */
	grip: {
		attributes: DraggableAttributes
		listeners: DraggableSyntheticListeners
		setActivatorNodeRef: (element: HTMLElement | null) => void
		onKeyDown: (event: KeyboardEvent<HTMLElement>) => void
		onBlur: (event: FocusEvent<HTMLElement>) => void
	}
}

/** The grip of a tile. */
const GRIP_SELECTOR = '[data-slot="dashboard-handle"]'

/** The step of each arrow key. The steps name the side of the screen, as the keys do. */
const ARROW_STEPS: Partial<Record<string, DashboardTileStep>> = {
	ArrowLeft: 'left',
	ArrowRight: 'right',
	ArrowUp: 'up',
	ArrowDown: 'down',
}

/** What a key does to the lift of a tile: a lift, a drop, a cancel, or a step. */
type LiftAction = 'lift' | 'drop' | 'cancel' | DashboardTileStep

/**
 * What the key `key` does to the lift of a tile: Space lifts the tile or drops
 * it, Enter drops it, Escape cancels the lift, and an arrow steps the tile.
 * With no lift, only Space acts.
 */
function liftAction(key: string, lifted: boolean): LiftAction | null {
	if (key === ' ') return lifted ? 'drop' : 'lift'

	if (!lifted) return null

	if (key === 'Enter') return 'drop'

	if (key === 'Escape') return 'cancel'

	return ARROW_STEPS[key] ?? null
}

/**
 * The keyboard lift of the tile `id` (APG grabbed-element pattern). Space
 * lifts the tile from its grip or drops it, and Enter drops it. While the tile
 * is lifted, an arrow key runs the step of the tile menu in that direction
 * ({@link useDashboardSteps}), so each step commits at once. Escape commits the
 * saved cells from the start of the lift, and a blur keeps the steps.
 *
 * The lift drops when the tile cannot move, for example after an edit exit or
 * under a lock. The grip can move in the DOM after a step, so the lift then
 * gives the focus back to the grip and scrolls it into view. The tile snaps to
 * each step, so the scroll reads the new cell and not a glide from the old one.
 */
function useTileLift(
	id: string,
	cell: DashboardCell | undefined,
	node: RefObject<HTMLElement | null>,
	movable: boolean,
) {
	const store = useDashboardStoreContext()

	const { stepTile, returnTile } = useDashboardActions()

	const locked = useControlLock()

	const focusGrip = () => {
		const grip = node.current?.querySelector<HTMLElement>(GRIP_SELECTOR) ?? null

		focusFromInput(grip)

		grip?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
	}

	// The cell keeps its object while its geometry holds, so it changes only with a move.
	const lift = useKeyboardLifted<readonly DashboardCell[]>(focusGrip, movable && !locked, cell)

	const { readLifted, toggleLift, drop, markMoved, takeOrigin, refocus, endRefocus } = lift

	const describe = () => store.getState().demands.get(id)?.label ?? id

	// Escape after a step commits the cells from the start. A lift with no step only drops.
	const cancel = () => {
		const origin = takeOrigin()

		if (origin === null) {
			drop(describe)

			return
		}

		returnTile(id, origin)

		// The tile snaps back, and a step can have left the start cell out of view.
		refocus(id)
	}

	const run = (action: LiftAction) => {
		if (action === 'lift') {
			if (movable && !locked) toggleLift(id, describe, [...store.getView().canonical])
		} else if (action === 'drop') {
			drop(describe)
		} else if (action === 'cancel') {
			cancel()
		} else if (stepTile(id, action)) {
			markMoved()

			refocus(id)
		}
	}

	const onKeyDown = useStableEvent((event: KeyboardEvent<HTMLElement>) => {
		// A key from a control inside the grip is not for the lift.
		if (event.target !== event.currentTarget) return

		endRefocus()

		// A chord is for the browser.
		if (hasBrowserModifier(event) || event.shiftKey) return

		const action = liftAction(event.key, readLifted() === id)

		if (action === null) return

		event.preventDefault()

		run(action)
	})

	return { lifted: lift.liftedId === id, onKeyDown, onBlur: lift.onBlur }
}

/** No offset. */
const ORIGIN: DashboardOffset = { x: 0, y: 0 }

/**
 * The pointer offset of a dragged tile, clamped so that the tile stays on the
 * canvas and inside its travel range. It returns `null` at rest.
 */
function carriedOffset(
	cell: DashboardCell | undefined,
	transform: DashboardOffset | null,
	travel: DashboardDragTravel | null,
	pitch: number,
	inline: 1 | -1,
): DashboardOffset | null {
	if (cell === undefined || transform === null || travel === null || pitch <= 0) return null

	return travelOffset(cell, transform, travel, pitch, inline)
}

/**
 * The drag state of one tile. A pointer drag (dnd-kit) and the keyboard lift
 * start only from the grip, so the rest of the card keeps touch scrolling. During a
 * drag, the tile reads the travel range and the pitch of the gesture from the
 * store. It clamps the pointer offset with them. The tile lifts only while the
 * store gesture drags it, and not for each drag that dnd-kit runs.
 *
 * In the re-pack, the dragged tile takes its landing shelf, so the tile moves
 * in the flow. The tile then measures its layout box after each move, and it
 * takes the move out of the pointer offset. It therefore stays under the pointer.
 *
 * @remarks
 * The `Dashboard` holds the grabbing cursor of a drag, and the sensor claims
 * Escape. Both stay until the drag ends, also when the tile unmounts first.
 *
 * @internal
 */
export function useDashboardTileDrag(
	id: string,
	cell: DashboardCell | undefined,
	movable: boolean,
): DashboardTileDrag {
	const intl = useIntl()

	const { attributes, listeners, setNodeRef, node, setActivatorNodeRef, transform, isDragging } =
		useDraggable({
			id,
			disabled: !movable,
			attributes: { roleDescription: intl.formatMessage(sortableMessages.draggableRole) },
		})

	const owned = useDashboardStore(
		useCallback(
			(_: DashboardView, state: DashboardState) =>
				state.gesture?.kind === 'drag' && state.gesture.id === id,
			[id],
		),
	)

	// The store gesture owns the drag. A dnd-kit drag that the board refused or
	// canceled lifts nothing.
	const dragging = isDragging && owned

	const { lifted, onKeyDown, onBlur } = useTileLift(id, cell, node, movable)

	const travel = useDashboardStore(
		useCallback((view: DashboardView) => (dragging ? view.travel : null), [dragging]),
	)

	const pitch = useDashboardStore(
		useCallback(
			(_: DashboardView, state: DashboardState) => (dragging ? (state.gesture?.pitch ?? 0) : 0),
			[dragging],
		),
	)

	const inline = useDashboardStore(
		useCallback(
			(_: DashboardView, state: DashboardState) => (dragging ? (state.gesture?.inline ?? 1) : 1),
			[dragging],
		),
	)

	const stacked = useDashboardStore(
		useCallback((view: DashboardView) => dragging && view.projected, [dragging]),
	)

	// The move of the layout box of the tile since the start of a drag in the re-pack.
	const [moved, setMoved] = useState<{ start: DashboardOffset; by: DashboardOffset } | null>(null)

	useLayoutEffect(() => {
		const el = node.current

		if (!stacked || el === null || cell === undefined) {
			setMoved(null)

			return
		}

		const at = { x: el.offsetLeft, y: el.offsetTop }

		setMoved((prev) => {
			const start = prev?.start ?? at

			const by = { x: at.x - start.x, y: at.y - start.y }

			return prev?.by.x === by.x && prev.by.y === by.y ? prev : { start, by }
		})
	}, [stacked, cell, node])

	const carried = useMemo(() => {
		if (!dragging) return null

		if (!stacked) return carriedOffset(cell, transform, travel, pitch, inline)

		const by = moved?.by ?? ORIGIN

		return transform === null ? null : { x: transform.x - by.x, y: transform.y - by.y }
	}, [dragging, stacked, moved, cell, transform, travel, pitch, inline])

	// dnd-kit presses the grip for each of its drags, so the pressed state
	// follows the gesture and the lift.
	const grip = useMemo(
		() => ({
			attributes: { ...attributes, 'aria-pressed': ariaAttr(dragging || lifted) },
			listeners,
			setActivatorNodeRef,
			onKeyDown,
			onBlur,
		}),
		[attributes, dragging, lifted, listeners, setActivatorNodeRef, onKeyDown, onBlur],
	)

	return { dragging: dragging || lifted, lifted, carried, setNodeRef, node, grip }
}
