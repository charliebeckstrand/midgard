'use client'

import type {
	KeyboardCodes,
	KeyboardCoordinateGetter,
	KeyboardSensorOptions,
	KeyboardSensorProps,
	PointerSensorOptions,
	PointerSensorProps,
	SensorProps,
} from '@dnd-kit/core'
import { KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors } from '@dnd-kit/core'
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { useMemo } from 'react'
import { holdTextSelection } from '../../utilities/hold-text-selection'
import { isHeldActivation } from '../../utilities/keyboard-navigation'
import { claimEscape } from '../../utilities/layer-stack'
import { REDUCED_MOTION_QUERY, matchesMediaQuery } from '../../utilities/media-query'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import { isPrimaryPress } from '../../utilities/primary-press'
import { useReducedMotionSetting } from '../motion/context'
import { TOUCH_TAP_THRESHOLD } from '../touch/use-touch-tap'
import { guardDragKeys } from './sortable-drag-keys'

/**
 * Changes the props of a sensor so that the sensor claims Escape while its
 * drag runs ({@link claimEscape}). The claim only holds the top of the dismiss
 * stack, because the sensor reads the key itself.
 *
 * Each sensor cancels its drag on Escape. Its key listener goes on the
 * document when the press or the drag starts. It thus comes after the listener
 * of a dialog or a sheet around the list. Without a layer of its own, the surface sees the
 * press first, as the top layer, and closes with the drag. With the layer, the
 * surface lets the press go, and the next Escape closes it.
 *
 * The layer goes when the drag ends or cancels. If the list unmounts during a
 * drag, the sensor still listens, and its next Escape or drop releases the
 * layer.
 *
 * @param hold - Runs at the start of the drag. The end of the drag calls the
 * release that it returns.
 * @internal
 */
function layered<T extends SensorProps<unknown>>(props: T, hold?: () => () => void): T {
	let release: (() => void) | undefined

	const settle = (then: () => void) => () => {
		release?.()

		release = undefined

		then()
	}

	return {
		...props,
		onStart: (coordinates) => {
			const releases = [claimEscape(), hold?.()]

			release = () => {
				for (const end of releases) end?.()
			}

			props.onStart(coordinates)
		},
		onEnd: settle(props.onEnd),
		onCancel: settle(props.onCancel),
	}
}

/**
 * How a finger starts a drag. `'move'` starts it past the slop of a tap, for a
 * grip, whose `touch-none` keeps the page still. `'hold'` starts it after a
 * short hold, for a surface that keeps the scroll of the page.
 *
 * @internal
 */
export type SortableTouch = 'move' | 'hold'

/** The options of {@link PrimaryPointerSensor}: the options of dnd-kit, and how a finger starts a drag. */
type PrimaryPointerOptions = PointerSensorOptions & { touch?: SortableTouch }

/** The activation of a finger or a pen: past the slop of a tap. */
const TOUCH_ACTIVATION = { activationConstraint: { distance: TOUCH_TAP_THRESHOLD } }

/**
 * Keeps the page still until a pen leaves a surface that has no `touch-none`. A
 * pen drags at once, as a mouse does. A browser that pans the page with a pen
 * sends touch events for it, and else takes the press and cancels the pointer.
 */
function holdPenScroll({ target, pointerId }: PointerEvent) {
	const ends = new AbortController()

	const { signal } = ends

	target?.addEventListener(
		'touchmove',
		(event) => {
			if (event.cancelable) event.preventDefault()
		},
		{ passive: false, signal },
	)

	const end = (event: PointerEvent) => {
		if (event.pointerId === pointerId) ends.abort()
	}

	window.addEventListener('pointerup', end, { capture: true, signal })

	window.addEventListener('pointercancel', end, { capture: true, signal })
}

/**
 * Pointer sensor that activates a drag only on a genuine primary press.
 *
 * dnd-kit's stock {@link PointerSensor} filters the secondary button
 * (`button !== 0`) but not a Ctrl-click, which on macOS *is* the secondary
 * click and fires `contextmenu`. Left unfiltered, that press starts a drag
 * whose `pointerup` the opening context menu swallows, stranding the item
 * mid-drag as if it were still held. Rejecting `ctrlKey` (alongside the
 * non-primary buttons the stock sensor already drops) keeps any context-menu
 * gesture from ever beginning a drag. While its drag runs, the sensor holds
 * the top of the layer stack (see {@link layered}).
 *
 * A finger or a pen slips more than a mouse in a tap, and a tap on a grip opens
 * its move menu. Thus their drag starts only past the slop of a tap
 * ({@link TOUCH_TAP_THRESHOLD}).
 *
 * @internal
 */
class PrimaryPointerSensor extends PointerSensor {
	static activators: typeof PointerSensor.activators = [
		{
			eventName: 'onPointerDown',
			handler: (
				{ nativeEvent: event }: ReactPointerEvent,
				{ onActivation, touch }: PrimaryPointerOptions,
			) => {
				if (!isPrimaryPress(event)) return false

				holdTextSelection(event)

				if (touch === 'hold') {
					// The hold sensor takes the finger, from its `touchstart`.
					if (event.pointerType === 'touch') return false

					if (event.pointerType === 'pen') holdPenScroll(event)
				}

				onActivation?.({ event })

				return true
			},
		},
	]

	constructor(props: PointerSensorProps) {
		const { event, options } = props

		const { pointerType } = event as PointerEvent

		const slips = pointerType === 'touch' || pointerType === 'pen'

		super(layered(slips ? { ...props, options: { ...options, ...TOUCH_ACTIVATION } } : props))
	}
}

/** Time, in ms, that a finger rests on a surface before it holds the item. */
const TOUCH_HOLD_DELAY = 250

/** The activation of {@link HoldTouchSensor}. A finger that moves first scrolls the page. */
const TOUCH_HOLD = {
	activationConstraint: { delay: TOUCH_HOLD_DELAY, tolerance: TOUCH_TAP_THRESHOLD },
}

/**
 * Touch sensor for a surface that keeps the scroll of the page. A finger that
 * rests for {@link TOUCH_HOLD_DELAY} holds the item, and a finger that moves
 * sooner scrolls. The sensor reads touch events, because it can cancel a
 * `touchmove` and so keep the page still during the drag. A browser that pans
 * sends no more pointer events.
 *
 * @internal
 */
class HoldTouchSensor extends TouchSensor {
	constructor(props: PointerSensorProps) {
		super(layered(props))
	}
}

/**
 * The options of {@link LayeredKeyboardSensor}: the options of dnd-kit, and
 * whether the Motion setting of the app asks for reduced motion.
 *
 * @internal
 */
type LayeredKeyboardOptions = KeyboardSensorOptions & { reducedMotion: boolean }

/** The keys of a keyboard drag. Enter lifts nothing, because it opens the move menu of a grip. */
const DRAG_KEYS: KeyboardCodes = {
	start: ['Space'],
	cancel: ['Escape'],
	end: ['Space', 'Enter', 'Tab'],
}

/**
 * Keyboard sensor of dnd-kit that holds the top of the layer stack while its
 * drag runs (see {@link layered}).
 *
 * dnd-kit makes the sensor when a drag starts. The sensor then reads the
 * platform preference for reduced motion. A keyboard move scrolls the item
 * into view at once when the reader asks for reduced motion.
 *
 * Space lifts the item, and Space, Enter, or Tab drops it, as in the keyboard
 * lift of a list. One press lifts or drops once. The sensor starts no drag on a
 * repeat of a held key, and a repeat does not end its drag. A chord with Ctrl,
 * Meta, or Alt goes to the browser, before the lift and during it
 * ({@link guardDragKeys}).
 *
 * @internal
 */
class LayeredKeyboardSensor extends KeyboardSensor {
	static activators: typeof KeyboardSensor.activators = KeyboardSensor.activators.map(
		({ eventName, handler }) => ({
			eventName,
			handler: (event, options, context) => {
				if (hasBrowserModifier(event)) return false

				if (!isHeldActivation(event)) return handler(event, options, context)

				// A key from a control inside the activator belongs to that control.
				if (event.target === event.currentTarget) event.preventDefault()

				return false
			},
		}),
	)

	constructor(props: KeyboardSensorProps) {
		const { reducedMotion, ...options } = props.options as LayeredKeyboardOptions

		const still = reducedMotion || matchesMediaQuery(REDUCED_MOTION_QUERY)

		const { target } = props.event

		super(
			layered(
				{ ...props, options: { ...options, scrollBehavior: still ? 'auto' : 'smooth' } },
				target ? () => guardDragKeys(target) : undefined,
			),
		)
	}
}

/**
 * Pointer travel (px) before a drag activates: far enough to survive a click's
 * jitter, near enough to feel immediate. Held as whole options objects, at
 * module scope, because `useSensor` memoizes on option identity. A fresh literal
 * per render misses that memo, and hands `<DndContext>` a new sensor array every
 * time.
 */
const POINTER_ACTIVATION: Record<SortableTouch, PrimaryPointerOptions> = {
	move: { activationConstraint: { distance: 3 }, touch: 'move' },
	hold: { activationConstraint: { distance: 3 }, touch: 'hold' },
}

/**
 * Options for {@link useSortableSensors}: which input sensors the list arms.
 *
 * @internal
 */
export type SortableSensorsOptions = {
	/** Include dnd-kit's keyboard sensor. Disable when the caller handles keyboard reordering itself. @defaultValue true */
	keyboard?: boolean
	/**
	 * Coordinate getter driving the keyboard sensor's arrow-key reordering.
	 * Override to scope arrow steps when a single `DndContext` hosts more than one
	 * sortable. The group manager is one, with its group and column droppables
	 * sharing a context. The default weighs every droppable in the context.
	 *
	 * @defaultValue `sortableKeyboardCoordinates`
	 */
	keyboardCoordinateGetter?: KeyboardCoordinateGetter
	/** How a finger starts a drag. @defaultValue 'move' */
	touch?: SortableTouch
}

/**
 * Standard sensor configuration for dnd-kit powered sortable UIs.
 * Pairs a low-threshold {@link PrimaryPointerSensor} (which ignores
 * context-menu presses, including the macOS Ctrl-click) with a keyboard sensor
 * using `sortableKeyboardCoordinates` for arrow-key reordering. The Escape that
 * cancels a drag does not also close a dialog or a sheet around the list. A
 * keyboard move scrolls the item into view smoothly, and at once when the
 * reader asks for reduced motion. With `touch: 'hold'`, a {@link HoldTouchSensor}
 * takes the finger, and the pointer sensor takes the mouse and the pen.
 *
 * @returns dnd-kit's `SensorDescriptor[]` to pass to `<DndContext sensors>`;
 * the keyboard sensor is omitted when `keyboard` is false.
 *
 * @remarks The array keeps its identity across renders until `keyboard`,
 * `keyboardCoordinateGetter`, `touch`, or the Motion setting of the app changes. The
 * keyboard sensor reads the platform preference when its drag starts, and not
 * in a render. The server and the hydration render read no reduced motion from
 * the platform, so a read in the render gives a new array after hydration for a
 * reader who asks for reduced motion. That array renders `DndContext` again, and each Suspense
 * boundary under it that did not hydrate yet then hydrates at once, in one long
 * task.
 *
 * @internal
 */
export function useSortableSensors({
	keyboard = true,
	keyboardCoordinateGetter = sortableKeyboardCoordinates,
	touch = 'move',
}: SortableSensorsOptions = {}) {
	const pointer = useSensor(PrimaryPointerSensor, POINTER_ACTIVATION[touch])

	const hold = useSensor(HoldTouchSensor, TOUCH_HOLD)

	const reducedMotion = useReducedMotionSetting()

	// Memoized for the same reason as `POINTER_ACTIVATION`: a fresh literal misses the `useSensor` memo.
	const keyboardOptions = useMemo<LayeredKeyboardOptions>(
		() => ({
			coordinateGetter: keyboardCoordinateGetter,
			keyboardCodes: DRAG_KEYS,
			reducedMotion,
		}),
		[keyboardCoordinateGetter, reducedMotion],
	)

	const keyboardSensor = useSensor(LayeredKeyboardSensor, keyboardOptions)

	return useSensors(pointer, touch === 'hold' ? hold : null, keyboard ? keyboardSensor : null)
}
