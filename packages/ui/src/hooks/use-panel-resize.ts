'use client'

import type { PointerEvent as ReactPointerEvent } from 'react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { dataAttr } from '../core/data-attr'
import type { SplitterGrowth } from '../primitives/splitter/splitter'
import type { AxisGate, AxisIntent } from '../primitives/touch/touch-axis-intent'
import { claimPressEnd, createAxisGate } from '../primitives/touch/touch-axis-intent'
import { TOUCH_TAP_THRESHOLD } from '../primitives/touch/use-touch-tap'
import { clamp } from '../utilities/clamp'
import { holdTextSelection } from '../utilities/hold-text-selection'
import { pct } from '../utilities/pct'
import { isPrimaryPress } from '../utilities/primary-press'
import type { DragCursor } from './use-drag-cursor'
import { useDragCursor } from './use-drag-cursor'

/** How far one arrow press moves the edge, in percent of the screen. */
const STEP = 10

/**
 * The edge a panel is docked to, which is what the gesture is really keyed on.
 *
 * The axis alone cannot say it. A panel grows when the pointer travels away from
 * the edge it is anchored to. A bottom drawer therefore grows as the pointer
 * goes up, and a top one grows as it goes down. That is the same axis with
 * opposite signs, and the same holds for a sheet on the left against one on the
 * right. Keyed on the axis, one side of each pair runs backwards. The drag
 * shrinks what it must grow, and the arrows swap.
 *
 * @internal
 */
export type PanelSide = 'top' | 'right' | 'bottom' | 'left'

/** Which dimension a side resizes. @internal */
export type PanelAxis = 'height' | 'width'

/** What one axis calls the things the gesture reads. */
const AXES = {
	height: {
		coordinate: (event: { clientX: number; clientY: number }) => event.clientY,
		viewport: (box: HTMLElement) => box.clientHeight,
		window: () => window.innerHeight,
	},
	width: {
		coordinate: (event: { clientX: number; clientY: number }) => event.clientX,
		viewport: (box: HTMLElement) => box.clientWidth,
		window: () => window.innerWidth,
	},
} as const satisfies Record<PanelAxis, unknown>

/**
 * The extent of the box that a panel docks in, along one axis, in pixels.
 *
 * The box is the positioned root that holds the panel. For an overlay on the
 * viewport, that is the viewport. For an overlay scoped to a container, it is
 * the container. A panel with no
 * such box measures against the window.
 *
 * @internal
 */
export function dockExtent(panel: HTMLElement, axis: PanelAxis): number {
	const box = panel.offsetParent

	return box instanceof HTMLElement ? AXES[axis].viewport(box) : AXES[axis].window()
}

/**
 * What each side is: the dimension it resizes, and the way it grows.
 *
 * `sign` is `1` where growing means a falling coordinate, and `-1` where it
 * means a rising one. A bottom drawer and a right-hand sheet are both anchored
 * to the far edge. `grows` is the same fact for the splitter, which steps the
 * panel with the arrow keys. A side is physical, so the way is too: a sheet on
 * the right grows to the left in a right-to-left layout as well.
 *
 * Everything else the gesture needs is a fact about the axis, and lives on
 * {@link AXES}. There a change to how a coordinate is read cannot reach one side
 * of a pair and miss the other.
 */
const SIDES = {
	bottom: { axis: 'height', sign: 1, grows: 'start' },
	top: { axis: 'height', sign: -1, grows: 'end' },
	right: { axis: 'width', sign: 1, grows: 'left' },
	left: { axis: 'width', sign: -1, grows: 'right' },
} as const satisfies Record<PanelSide, { axis: PanelAxis; sign: 1 | -1; grows: SplitterGrowth }>

/**
 * Which dimension a side resizes, for the panels that dress the gesture. A grip
 * standing across a sheet is a different bar from one standing beside it. A
 * sheet's cap is measured on the axis it is docked across.
 *
 * @internal
 */
export function panelAxis(side: PanelSide): PanelAxis {
	return SIDES[side].axis
}

/**
 * The tallest a panel is drawn at, given the panel and the screen along its axis.
 *
 * The caller's, because it is a fact about how the panel is laid out rather than
 * about the axis it moves on. It is shared, because the gesture and the fit have
 * to agree on where the panel stops.
 *
 * @internal
 */
export type PanelCeiling = (panel: HTMLElement, viewport: number) => number

/**
 * What the splitter reports: the share of the screen that the panel covers, and
 * the shares of the floor and the ceiling, in percent. The range widens to hold
 * a size outside the bounds, such as a `fit` panel narrower than the floor, so
 * the value never falls outside it.
 *
 * @internal
 */
type Share = { value: number; min: number; max: number }

/** The {@link Share} of a size between `floor` and `ceiling`, on a screen of `viewport`. @internal */
function toShare(size: number, floor: number, ceiling: number, viewport: number): Share {
	return {
		value: pct(size, 0, viewport),
		min: pct(Math.min(floor, size), 0, viewport),
		max: pct(Math.max(ceiling, size), 0, viewport),
	}
}

/** Everything a gesture measured once, at the start. @internal */
type Grab = {
	/**
	 * The pointer that pressed the bar. A second finger on the screen sends its own
	 * moves and its own release, and the gesture follows only the first.
	 */
	pointer?: number
	/** Where the pointer went down along the axis, and the size it went down on. */
	at: number
	size: number
	/**
	 * The committed size before the press, or `null` while the panel sat at its
	 * variant's size. A gesture that changes no size goes back to it.
	 */
	before?: number | null
	/** The bounds, held for the gesture: neither can move without an event that ends it. */
	floor: number
	ceiling: number
	viewport: number
	/** Whether the pointer moved along the axis, so the gesture reports it once. */
	moved?: boolean
	/**
	 * How far the pointer can travel along the axis and still not move the
	 * gesture, in CSS px. A finger that taps moves a few px before it lifts, so a
	 * touch press stays a tap until {@link TOUCH_TAP_THRESHOLD}, as each tap of
	 * `ui` does. A mouse or a pen press moves at the first px, except that with
	 * `pans` a pen press first waits for the `gate`.
	 */
	slop: number
	/** The intent of the press, for a handle that keeps a pan (see {@link PanelResizeOptions.pans}). */
	gate?: AxisGate
}

/**
 * What the pointer of `grab` means now. A press that is still a tap moves
 * nothing, and a press that pans the page is not a resize. Without a gate, each
 * press resizes.
 */
function readIntent(grab: Grab, event: globalThis.PointerEvent): AxisIntent {
	return grab.gate?.read({ x: event.clientX, y: event.clientY }) ?? 'drag'
}

/** Whether the pointer at `at` is still inside the slop of the press of `grab`. */
function still(grab: Grab, at: number): boolean {
	return Math.abs(at - grab.at) <= grab.slop
}

/** What {@link usePanelResize} hands back. @internal */
export type PanelResize = {
	/**
	 * Spread onto the grab bar. `data-dragging` marks the bar while a pointer
	 * holds it, so the grab cursors of `hannou.grab` close the hand.
	 */
	handleProps: {
		onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void
		'data-dragging': '' | undefined
	}
	/**
	 * Spread onto the splitter. The value is the share of the screen that the
	 * panel covers, between the shares of the floor and the ceiling. A key steps
	 * the panel by a tenth of the screen, and Home and End set the floor and the
	 * ceiling.
	 */
	splitterProps: {
		value: number
		min: number
		max: number
		step: number
		grows: SplitterGrowth
		onValueChange: (share: number) => void
	}
	/**
	 * Whether a gesture is in flight, or an arrow key set the size last. Either
	 * suspends the size transition. A key step lands at once. Thus the next step
	 * measures the size the reader sees, and not a box still easing toward the
	 * last one.
	 */
	resizing: boolean
	/**
	 * Whether the pointer of the gesture in flight moved along the axis. A press
	 * that does not move, such as a click or a tap, leaves it `false`. A touch
	 * moves past {@link TOUCH_TAP_THRESHOLD} only.
	 */
	moved: boolean
	/**
	 * The committed size, at most the ceiling of the screen now, or `null` while the
	 * panel sits at its variant's. A press gives the size that the panel has, also
	 * past the ceiling.
	 */
	size: number | null
	/**
	 * Whether the committed size stands at the ceiling. A panel that meets the
	 * screen edge there squares the corners it meets it with. `false` while the
	 * panel sits at its variant's size.
	 */
	atCeiling: boolean
	/**
	 * Puts the panel back at its variant's size, as a close does. A gesture in
	 * flight ends.
	 */
	reset: () => void
	/** Goes on the panel. The gesture writes to whatever it catches. */
	ref: (node: HTMLDivElement | null) => void
}

/** What {@link usePanelResize} needs. @internal */
export type PanelResizeOptions = {
	/** The edge the panel is docked to. See {@link PanelSide}. */
	side: PanelSide
	/** Whether the panel is up. A closed one forgets its size. */
	open: boolean
	/**
	 * The smallest this panel resizes to, given the panel and the size it measures
	 * now.
	 *
	 * The caller's, because the floor is a fact about what the panel holds rather
	 * than about the axis. A drawer measures its own chrome. A panel that falls
	 * short of it takes the next pixel out of the footer. The footer then slides
	 * off the screen with the buttons on it. A sheet, whose body scrolls the other
	 * way, wants a plain minimum instead.
	 *
	 * The drag stops at the floor, as a splitter stops at its minimum. Reaching
	 * the floor closes nothing, because the smallest size is a size.
	 */
	getFloor: (panel: HTMLElement, size: number) => number
	/**
	 * The largest this panel resizes to, given the panel and the screen along the
	 * axis.
	 *
	 * The caller's for the same reason the floor is. It is a fact about how the
	 * panel is laid out, rather than about the axis it moves on. A drawer's own
	 * variant caps it, and the screen bounds the rest. A sheet is instead inset
	 * from the edges it floats against, and has to keep that inset at its widest. A
	 * ceiling of the whole screen would push its far edge off the other side.
	 */
	getCeiling: PanelCeiling
	/**
	 * The part of the panel that gives as the panel shrinks, such as the body
	 * that scrolls, or `null` when the panel has none.
	 *
	 * The caller's, because the floor reads it. The floor is the panel less this
	 * part, so chrome that grows moves the floor. In a panel of a fixed size, the
	 * box of the panel stays the same, and only this part shrinks. The gesture
	 * thus observes it, as it observes the panel.
	 */
	getBody?: (panel: HTMLElement) => Element | null
	/**
	 * The cursor that the page holds while a pointer drags. The default is
	 * `grabbing`, the closed hand of a grab bar. A handle with a resize cursor at
	 * rest holds that cursor instead.
	 */
	cursor?: DragCursor
	/**
	 * Whether the handle keeps the pan of the other axis (`hannou.drag`), so a
	 * swipe along that axis scrolls the page from the handle. A finger or a pen
	 * then resizes the panel only when `createAxisGate` gives `drag`, and a
	 * `pan` puts the panel back. A handle that takes each pan (`touch-none`)
	 * leaves it off, and a press resizes from its first move.
	 */
	pans?: boolean
}

/**
 * Resizing an edge-docked panel by its far edge.
 *
 * Held by the component that owns the panel, not by the grab bar. The gesture
 * writes the panel's size, and a child reaching into its parent's node would
 * leave one property with two writers a boundary apart. The bar takes
 * `handleProps` and draws itself. It is the shape `ResizableGroup` and
 * `ResizableHandle` already keep.
 *
 * One gesture over four sides, because only the names and the direction differ.
 * Which coordinate to read and which viewport bounds it are facts about the axis
 * ({@link AXES}). Which way the panel grows is a fact about the side
 * ({@link SIDES}), and so is which arrow grows it.
 *
 * The gesture only resizes. No drag of the bar and no arrow key closes the
 * panel. `Escape`, the backdrop, the close controls of the panel, and the swipe
 * of a drawer (`usePanelSwipe`) do that. While a pointer
 * drags, Escape and the context menu of a mouse cancel the drag instead
 * ({@link claimPressEnd}). The panel then goes back to its size before the
 * press, and stays open.
 *
 * The size goes straight to the element for the length of the gesture, rather
 * than through state. A drag moves the edge every frame. A render per frame
 * would take the whole panel with it, a scrolling list of rows and all. State
 * takes the value once, on release.
 *
 * Nothing is measured mid-gesture. Every bound is read at the start, because a
 * read after a write forces the browser to lay the document out synchronously.
 * That is once per pointer move, for the panel, its body, the backdrop, and
 * whatever the panel covers. None of the bounds can change without an event
 * that ends the gesture anyway.
 *
 * @internal
 */
export function usePanelResize({
	side,
	open,
	getFloor,
	getCeiling,
	getBody,
	cursor = 'grabbing',
	pans = false,
}: PanelResizeOptions): PanelResize {
	const { axis, sign, grows } = SIDES[side]

	const { coordinate: getCoordinate } = AXES[axis]

	// The panel, as state rather than a ref, so its arrival is something an effect
	// can wait for. It is portaled and mounts on a later commit than the one that
	// opens the panel, so an effect keyed on `open` alone runs while there is
	// still nothing to measure, which is how the splitter came to report a panel
	// covering none of the screen. The setter is the ref callback.
	const [panel, setPanel] = useState<HTMLDivElement | null>(null)

	// The live gesture. A ref because a drag writes on every move and none of
	// that is a render.
	const grabRef = useRef<Grab | null>(null)

	const stop = useRef<AbortController | null>(null)

	// The size that the reader set. A screen that shrinks lowers the ceiling, and
	// the panel then stands at the ceiling. The size stays, so the panel gets it
	// back when the screen grows again, such as when a phone turns twice.
	const [chosen, setChosen] = useState<number | null>(null)

	const [ceiling, setCeiling] = useState(Number.POSITIVE_INFINITY)

	// The input that set the size last: a pointer while its gesture is in flight,
	// or an arrow key until the next press. A release or a close clears it.
	const [gesture, setGesture] = useState<'pointer' | 'key' | null>(null)

	const dragging = gesture === 'pointer'

	// A press takes the size that the panel has, also past the ceiling, so the
	// press moves nothing.
	const size = chosen === null || dragging ? chosen : Math.min(chosen, ceiling)

	const [moved, setMoved] = useState(false)

	// The gesture listens on the window and captures nothing, so the element under
	// the pointer would set the cursor. The rule holds the drag cursor instead.
	useDragCursor(dragging, cursor)

	// The share of the screen the panel covers, and its bounds. Measured rather
	// than derived: at rest the size is whatever the panel's variant works out to
	// on this screen, which only the layout knows.
	const [share, setShare] = useState<Share>({ value: 0, min: 0, max: 100 })

	/** Ends the gesture in flight, and releases its listeners and its claim. */
	function end() {
		grabRef.current = null

		stop.current?.abort()

		stop.current = null

		setGesture(null)

		setMoved(false)
	}

	// The panel goes back to the size that its variant states, and a gesture in
	// flight ends. Otherwise the late release settles a size on the panel again.
	function reset() {
		end()

		setChosen(null)
	}

	// A closed panel forgets its size: it reopens at the size its variant states,
	// which is what the consumer asked for and what a reader coming back expects.
	// The reset rides the close, so the panel slides out at the size it was left at.
	//
	// A close can come while a pointer still holds the bar, when the owner closes
	// the panel. The close ends that gesture too.
	const resetOnClose = useEffectEvent(reset)

	useEffect(() => {
		if (!open) resetOnClose()
	}, [open])

	// The share follows the box, because the box changes without a gesture: a
	// `fit` panel grows with content that loads after the open, and the screen
	// resizes. A stale share is a wrong `aria-valuenow`, and the splitter steps
	// and clamps from it. The observer reads after the layout, so a measure costs
	// no forced layout. A pointer drag commits the share on release, so the drag
	// frames render nothing.
	//
	// An effect event, so the observer reads the newest bounds of the caller, and
	// a new function on each render does not observe again.
	const measure = useEffectEvent(() => {
		if (panel === null || grabRef.current !== null) return

		const measured = panel.getBoundingClientRect()[axis]

		const viewport = dockExtent(panel, axis)

		const highest = getCeiling(panel, viewport)

		const next = toShare(measured, getFloor(panel, measured), highest, viewport)

		setCeiling(highest)

		// The observer reports each box change, and most leave the share as it was.
		setShare((prev) =>
			prev.value === next.value && prev.min === next.min && prev.max === next.max ? prev : next,
		)
	})

	// An effect event too, so a new function from the caller does not observe again.
	const findBody = useEffectEvent((node: HTMLElement) => getBody?.(node) ?? null)

	useEffect(() => {
		if (panel === null) return

		measure()

		const observer = new ResizeObserver(() => measure())

		observer.observe(panel)

		// The part that the floor reads. Chrome that grows, such as a density step
		// or a line of text, moves the floor and shrinks this part, but the box of
		// a panel of a fixed size stays the same.
		const body = findBody(panel)

		if (body !== null) observer.observe(body)

		// The box that the panel docks in. Without one, the panel measures against the window.
		const box = panel.offsetParent

		if (box instanceof HTMLElement) observer.observe(box)

		const onResize = () => measure()

		window.addEventListener('resize', onResize)

		return () => {
			observer.disconnect()

			window.removeEventListener('resize', onResize)
		}
	}, [panel])

	// A gesture still in flight when the panel unmounts (a panel closed from
	// elsewhere mid-drag) would leave its listeners on the window for the life of
	// the page.
	useEffect(() => {
		const held = stop

		return () => held.current?.abort()
	}, [])

	/** Draws the panel at a size, clamped to the bounds the gesture measured. */
	function resize(grab: Grab, size: number): number {
		const next = clamp(size, grab.floor, grab.ceiling)

		if (panel !== null) panel.style.setProperty(axis, `${next}px`)

		return next
	}

	/**
	 * Draws the panel at whatever size the pointer now means, and gives that size.
	 *
	 * A panel grows as the pointer travels away from the edge it is docked to. That
	 * is a falling coordinate on one side of each axis, and a rising one on the
	 * other (see {@link SIDES}).
	 */
	function draw(grab: Grab, coordinate: number): number {
		return resize(grab, grab.size + sign * (grab.at - coordinate))
	}

	/** Takes a settled size into state and reports the share it covers. */
	function commit(next: number, grab: Grab) {
		setChosen(next)

		setCeiling(grab.ceiling)

		setShare(toShare(next, grab.floor, grab.ceiling, grab.viewport))
	}

	/** The gesture in flight, when the event comes from the pointer that started it. */
	function held(event: globalThis.PointerEvent): Grab | null {
		const grab = grabRef.current

		return grab !== null && grab.pointer === event.pointerId ? grab : null
	}

	/**
	 * Ends the gesture in flight, and gives what it grabbed. Gives `null` when no
	 * gesture is in flight, or when the event comes from another pointer.
	 */
	function finish(event: globalThis.PointerEvent): Grab | null {
		const grab = held(event)

		if (grab !== null) end()

		return grab
	}

	/**
	 * Puts the panel back in the state that it had before the press. A press
	 * commits the size of the panel, so a press whose pointer does not move, such
	 * as a click, would otherwise hold the panel at that size in pixels. A panel
	 * at its variant's size then stops following its variant, as when the screen
	 * resizes.
	 *
	 * The press changes no other state, so only the size goes back. The state takes
	 * the size as it was. The panel takes it up to the ceiling, as the render does.
	 */
	function restore(grab: Grab) {
		const before = grab.before ?? null

		const drawn = before === null ? grab.size : Math.min(before, grab.ceiling)

		// The drag wrote its sizes to the panel, and the render of the press wrote
		// the size of the press. The panel goes back to the size that the next
		// render diffs from. With no size before the press, that is the size of the
		// press, and the render then takes it off or writes the size of the owner.
		panel?.style.setProperty(axis, `${drawn}px`)

		setChosen(before)
	}

	function release(event: globalThis.PointerEvent) {
		const grab = finish(event)

		if (grab === null) return

		const at = getCoordinate(event)

		// A press that left the slop is a drag, also when it ends back inside it.
		const pressed = !grab.moved && still(grab, at)

		if (pressed || readIntent(grab, event) !== 'drag') restore(grab)
		else commit(draw(grab, at), grab)
	}

	// A canceled pointer does not tell where it stopped: Chromium gives 0, 0. The
	// panel goes back to the state that it had before the press.
	function cancel(event: globalThis.PointerEvent) {
		const grab = finish(event)

		if (grab !== null) restore(grab)
	}

	function track(event: globalThis.PointerEvent) {
		const grab = held(event)

		if (grab === null) return

		const intent = readIntent(grab, event)

		if (intent === 'pan') cancel(event)

		if (intent !== 'drag') return

		const at = getCoordinate(event)

		draw(grab, at)

		if (grab.moved || still(grab, at)) return

		grab.moved = true

		setMoved(true)
	}

	function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
		if (!isPrimaryPress(event)) return

		if (panel === null || grabRef.current !== null) return

		// A finger that rests on the bar before it moves is a long press. On iOS, the
		// long press selects the nearest text, shows the loupe, and cancels the
		// pointer, so the panel goes back to its state before the press.
		holdTextSelection(event)

		const measured = panel.getBoundingClientRect()[axis]

		const viewport = dockExtent(panel, axis)

		const grab: Grab = {
			pointer: event.pointerId,
			slop: event.pointerType === 'touch' ? TOUCH_TAP_THRESHOLD : 0,
			at: getCoordinate(event),
			size: measured,
			before: chosen,
			floor: getFloor(panel, measured),
			ceiling: getCeiling(panel, viewport),
			viewport,
			gate: pans ? createAxisGate(event, axis === 'width' ? 'horizontal' : 'vertical') : undefined,
		}

		grabRef.current = grab

		// The size the panel already has, taken before the press changes anything.
		//
		// It looks like a no-op and it is the one thing standing between the press
		// and a flash of the whole screen. A consumer that clears a CSS cap for the
		// length of a gesture (which the width axis needs, or the drag would report
		// numbers past a panel clamped at its opening size) clears it on the render
		// this press causes. Without a size to go with it that render has a cleared
		// cap and no width, so the panel takes whatever its classes say, which for a
		// full-width-under-a-max-width sheet is the entire screen. It came back on
		// release, when the settled size finally landed.
		//
		// Stating it here puts the width and the cleared cap in the same render, so
		// there is never a frame that has one without the other.
		setChosen(measured)

		setGesture('pointer')

		// The rest of the gesture is the window's, not the bar's. Pointer capture
		// would be the shorter way to say it and it is not dependable enough: it can
		// be refused, and a browser can take it back mid-gesture. Either leaves the
		// release landing wherever the pointer happens to be (which, a moment into a
		// drag, is nowhere near a strip a couple of dozen pixels across) and the
		// panel then follows a pointer the reader has already let go of.
		//
		// One signal rather than three removals that have to mirror three adds.
		const controller = new AbortController()

		const { signal } = controller

		window.addEventListener('pointermove', track, { signal })

		window.addEventListener('pointerup', release, { signal })

		// A canceled pointer never fires `pointerup`, and without this the panel
		// would follow a pointer that is gone. The browser cancels the pointer when
		// it takes the touch for a scroll, which a bar with `touch-action: pan-y`
		// lets it do. An OS gesture or a pen that leaves its range also cancels it.
		window.addEventListener('pointercancel', cancel, { signal })

		// Escape and the context menu of a mouse cancel the drag, and the panel goes
		// back to the state that it had before the press. The claim keeps the Escape
		// press from the panel, which stays open, and the end of the gesture
		// releases the claim.
		signal.addEventListener(
			'abort',
			claimPressEnd({
				element: panel,
				mouse: event.pointerType === 'mouse',
				onEnd: () => {
					end()

					restore(grab)
				},
			}),
		)

		stop.current = controller
	}

	/** Sets the panel to the share of the screen that a key on the splitter sets. */
	function onValueChange(next: number) {
		// While a pointer drags, the pointer owns the size until it lets go.
		if (panel === null || grabRef.current !== null) return

		// The committed size when there is one, so a held arrow reads no layout for
		// the size after the first press. A key step suspends the size transition, so
		// the box the floor measures already stands at that size.
		const measured = size ?? panel.getBoundingClientRect()[axis]

		const viewport = dockExtent(panel, axis)

		const grab: Grab = {
			at: 0,
			slop: 0,
			size: measured,
			floor: getFloor(panel, measured),
			ceiling: getCeiling(panel, viewport),
			viewport,
		}

		// The size moves outright. The splitter clamps the share into the bounds,
		// and the bounds of the step clamp the size, so Home and End land on the
		// floor and the ceiling.
		setGesture('key')

		commit(resize(grab, (next / 100) * viewport), grab)
	}

	return {
		handleProps: { onPointerDown, 'data-dragging': dataAttr(dragging) },
		splitterProps: { ...share, step: STEP, grows, onValueChange },
		resizing: gesture !== null,
		moved,
		size,
		atCeiling: size !== null && size >= ceiling,
		reset,
		ref: setPanel,
	}
}
