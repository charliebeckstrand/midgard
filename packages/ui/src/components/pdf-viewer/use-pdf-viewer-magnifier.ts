'use client'

import { useClientPoint, useHover, useInteractions } from '@floating-ui/react'
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { SCROLL_SETTLE_MS } from '../../hooks/use-hover-across-scroll'
import { useLayer } from '../../hooks/use-layer'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useTimeout } from '../../hooks/use-timeout'
import { useFloatingPanel } from '../../primitives/floating/use-floating-panel'
import type { IntlShape } from '../../primitives/intl/types'
import { useTouchHold } from '../../primitives/touch/use-touch-hold'
import { observeResizeBeforePaint } from '../../utilities/observe-resize-before-paint'
import type { Size } from '../../utilities/size'
import { pdfViewerMessages } from './pdf-viewer-messages'
import type { PdfViewerMagnifierOptions } from './types'

/**
 * The loupe's three settings, in the named steps the prop and the config dialog both speak.
 * @internal
 */
export type MagnifierChoice = Required<
	Omit<PdfViewerMagnifierOptions, 'mode' | 'enabled' | 'onValueChange'>
>

/**
 * The same three settings, in the numbers the lens draws with.
 *
 * @remarks The seam the named steps exist for. The dwell handed to `useHover` and the
 * magnification {@link lensOffset} solves against are arithmetic, and arithmetic has no use for
 * a token. So those steps are resolved once, here, and the rest of the loupe never learns that
 * they exist.
 *
 * The size stays a step. The lens takes it as a Tailwind size class, and the stage finds the
 * center of the lens in CSS, so no code reads the diameter as a number.
 * @internal
 */
export type ResolvedMagnifier = { zoom: number; size: MagnifierChoice['size']; delay: number }

/**
 * One option in the config dialog: the step it sets, and what that step is to the reader, in the
 * language of the intl that the dialog gives.
 *
 * @internal
 */
export type MagnifierOption<T extends string> = { value: T; label: (intl: IntlShape) => string }

/** The loupe at the middle of each scale: 2.5× through a 192px lens, after a 300ms dwell. */
const DEFAULT_CHOICE: MagnifierChoice = { zoom: 'md', size: 'md', delay: 'default' }

/*
 * Each scale twice over: the number the lens draws with, and the option the dialog offers.
 *
 * The two halves sit together because they drift apart in silence. A retune of
 * `zoomSteps.lg` leaves a label three files away claiming 4×, with no type error and no
 * failing test to say so. Same arrangement, for the same reason, as `densityLevels` beside
 * `levelToStep` in `providers/density/context.ts`.
 */

/** Magnification for each step. */
const zoomSteps = { sm: 2, md: 2.5, lg: 4 } as const

/** The magnification steps, each named by the power it is. @internal */
export const zoomOptions: readonly MagnifierOption<MagnifierChoice['zoom']>[] = [
	{
		value: 'sm',
		label: (intl) => intl.formatMessage(pdfViewerMessages.times, { zoom: zoomSteps.sm }),
	},
	{
		value: 'md',
		label: (intl) => intl.formatMessage(pdfViewerMessages.times, { zoom: zoomSteps.md }),
	},
	{
		value: 'lg',
		label: (intl) => intl.formatMessage(pdfViewerMessages.times, { zoom: zoomSteps.lg }),
	},
]

/** The lens diameters, 144, 192 and 240 pixels. The lens kata holds the size classes. @internal */
export const sizeOptions: readonly MagnifierOption<MagnifierChoice['size']>[] = [
	{ value: 'sm', label: (intl) => intl.formatMessage(pdfViewerMessages.small) },
	{ value: 'md', label: (intl) => intl.formatMessage(pdfViewerMessages.medium) },
	{ value: 'lg', label: (intl) => intl.formatMessage(pdfViewerMessages.large) },
]

/** Dwell in milliseconds for each step. */
const delaySteps = { none: 0, default: 300 } as const

/** @internal */
export const delayOptions: readonly MagnifierOption<MagnifierChoice['delay']>[] = [
	{ value: 'none', label: (intl) => intl.formatMessage(pdfViewerMessages.noDelay) },
	{ value: 'default', label: (intl) => intl.formatMessage(pdfViewerMessages.defaultDelay) },
]

/** The dwell a loupe runs on when its settings are withheld, which is while it is switched off. */
const DEFAULT_DELAY = delaySteps[DEFAULT_CHOICE.delay]

/**
 * The shortest hold that opens the lens under a finger, in milliseconds.
 *
 * A floor under the dwell, because the `'none'` step is zero. A mouse can rest with no
 * delay, but a finger that lands to start a scroll must not open a lens first.
 */
const TOUCH_HOLD_MIN = 300

/** The gap between the lens and a held finger. It is larger than the cursor gap, because a fingertip covers more of the page. */
const TOUCH_OFFSET = 48

/**
 * The settings the loupe runs on: the choice of the reader over the offer of the consumer.
 *
 * @param offered - The resolved prop, or `null` where the consumer offers no loupe.
 * @param chosen - The choice of the reader, or `null` before they make one.
 * @returns `null` without an offer, also after the reader made a choice. A withdrawn prop
 * removes the control that switches the loupe off, so it must remove the lens too.
 * @internal
 */
export function currentMagnifierChoice(
	offered: MagnifierChoice | null,
	chosen: MagnifierChoice | null,
): MagnifierChoice | null {
	if (!offered) return null

	return chosen ?? offered
}

/**
 * Fill in the steps the consumer left out.
 *
 * @param options - The consumer's {@link PdfViewerProps.magnifier} settings.
 * @returns The same three settings, with every one of them named.
 * @remarks Field by field rather than a spread over the defaults: an explicitly `undefined`
 * setting then takes its default, and does not erase it.
 * @internal
 */
export function resolveMagnifierChoice(options: PdfViewerMagnifierOptions): MagnifierChoice {
	return {
		zoom: options.zoom ?? DEFAULT_CHOICE.zoom,
		size: options.size ?? DEFAULT_CHOICE.size,
		delay: options.delay ?? DEFAULT_CHOICE.delay,
	}
}

/**
 * Read the named steps off as the numbers the lens draws with.
 *
 * @param choice - The settings, as the consumer or the reader left them.
 * @returns The dwell in milliseconds, the zoom as a bare multiplier, and the size step.
 * @internal
 */
export function resolveMagnifier(choice: MagnifierChoice): ResolvedMagnifier {
	return {
		zoom: zoomSteps[choice.zoom],
		size: choice.size,
		delay: delaySteps[choice.delay],
	}
}

/** Where the pointer is inside the page frame, in CSS pixels from its top-left. @internal */
export type MagnifierPoint = { x: number; y: number }

/**
 * Where the lens's copy of the page must sit for `point` to land under the crosshair.
 *
 * @param point - The pointer, in the page frame's own coordinates.
 * @param zoom - Magnification.
 * @returns The copy's translation, for a transform whose origin is its top-left corner.
 * @remarks The stage hangs its top-left corner at the center of the lens, so the rendered
 * size of the lens sets the center and no code measures it. With the origin pinned there, a
 * point `p` maps to `offset + zoom * p` from the center. The offset that puts `p` at the
 * center is therefore `-zoom * p`.
 *
 * Pure, and exported for the same reason {@link toFractionRect} is. It is the one seam where
 * this arithmetic is provable without a measured DOM and a real floating engine, neither of
 * which jsdom has.
 *
 * @internal
 */
export function lensOffset(point: MagnifierPoint, zoom: number): MagnifierPoint {
	return { x: -zoom * point.x, y: -zoom * point.y }
}

/**
 * The pointer, in the space of the frame and of the client, and the size of the frame that the
 * frame-local point reads. See `track` in {@link usePdfViewerMagnifier}.
 * @internal
 */
type Tracking = {
	local: MagnifierPoint
	client: MagnifierPoint
	frame: Size
}

/** The tracking of `client` against the rect of the frame. @internal */
function toTracking(client: MagnifierPoint, rect: DOMRect): Tracking {
	return {
		local: { x: client.x - rect.left, y: client.y - rect.top },
		client,
		frame: { width: rect.width, height: rect.height },
	}
}

/** @internal */
export type PdfViewerMagnifierResult = {
	open: boolean
	point: MagnifierPoint | null
	/**
	 * The size of the page frame, in CSS pixels, from the read that gave {@link point}. The copy
	 * of the page in the lens takes it. `null` while nothing is tracked.
	 */
	frame: Size | null
	/** Spread onto the page frame: the surface the loupe reads and the hover reference. */
	referenceProps: Record<string, unknown>
	/** Spread onto the lens. */
	floatingProps: Record<string, unknown>
	/** The ref callback of the page frame. It gives back the cleanup that detaches the frame. */
	setReference: (node: HTMLElement | null) => (() => void) | undefined
	setFloating: (node: HTMLElement | null) => void
	floatingStyles: React.CSSProperties
}

/**
 * Drives the loupe over the page: a hover for a mouse, and a hold for a finger.
 *
 * @param settings - Resolved settings, or `null` when the consumer did not ask for a loupe or
 * the reader turned it off. In that case every interaction hook is disabled and the reference
 * props are empty. A viewer without one therefore pays nothing but a disabled hook.
 * @returns The hover loupe's state:
 *
 * - Whether it is open.
 * - Where on the page the pointer is.
 * - The floating-ui plumbing that puts the lens beside the cursor.
 *
 * @remarks Hovering comes from floating-ui rather than from timers and listeners written
 * here. `useHover`'s open delay is the dwell, and `useClientPoint` is what makes the cursor
 * the positioning reference. The lens therefore follows the pointer with the same collision
 * handling (`shift`, `flip`) every other floating surface in the package gets. It stays on
 * screen at the edges of the page, instead of hanging off them.
 *
 * The one thing floating-ui does not supply is where the pointer is *within the page*. That
 * is what decides which part of the scan the lens shows. It is tracked here, in the frame's
 * own coordinate space, so it composes with the page transform without knowing the rotation.
 *
 * The pan is handled here for the same reason, and floating-ui cannot handle it (see
 * {@link handlePan}). Floating-ui reasons about pointers, and a pan moves the page with no
 * pointer movement.
 *
 * The hold is handled here too (see {@link hold}), because `useHover` is mouse only. A dwell
 * under a finger would fight the scroll. The hold opens the lens with the same state that the
 * hover sets, and places it above the finger. From there, the positioning is the same.
 * @internal
 */
export function usePdfViewerMagnifier(
	settings: ResolvedMagnifier | null,
): PdfViewerMagnifierResult {
	const enabled = settings !== null

	const [open, setOpen] = useState(false)

	/*
	 * Whether a held finger opened the lens. It moves the lens from beside the cursor to above
	 * the finger, where the hand does not cover it.
	 */
	const [touch, setTouch] = useState(false)

	/*
	 * The pointer, in both spaces, in one piece of state.
	 *
	 * Frame-local coordinates decide which part of the scan the lens shows; client coordinates
	 * are what positions the lens itself. One object rather than two states, because they are
	 * read from the same event and must never disagree. A lens positioned from one move and
	 * filled from another would show the wrong ink for exactly one frame.
	 *
	 * **The ref holds the client point until the lens is open. Only then does state carry
	 * both.** This hook lives in `PdfViewerMagnifierProvider`, so a state write here re-renders
	 * that provider, the page frame, and the lens. A pointer that crosses the scan does that
	 * 60-120 times a second. Usually the lens never opens, because the dwell stops most
	 * crossings. The open edge needs only the client point: {@link locate} gets the frame-local
	 * point from it against a fresh rect. Thus a closed lens does no `getBoundingClientRect` for
	 * each move.
	 */
	const trackingRef = useRef<MagnifierPoint | null>(null)

	const [tracking, setTracking] = useState<Tracking | null>(null)

	/**
	 * The frame, kept from the events that already carry it (see {@link track}).
	 *
	 * Not floating-ui's `domReference`, though it holds the same node. `useClientPoint` makes
	 * the *cursor* the positioning reference. Which of that hook's refs still points at the
	 * page is therefore its business, and not a thing to depend on. The pointer events are
	 * already delivered by the frame; `currentTarget` is the frame by construction.
	 */
	const frameRef = useRef<HTMLElement | null>(null)

	/**
	 * Where the pointer sits in the frame, measured against where the frame is **now**.
	 *
	 * The tracked point is two facts with different shelf lives. Client coordinates stay true
	 * until the pointer moves, and the pointer reports every move. Frame-local coordinates stop
	 * being true the moment anything moves the frame: a pan, a zoom step, a rotation. None of
	 * those is a pointer event, so nothing tells the lens its ink went stale. Re-deriving one
	 * from the other at each moment the lens is about to paint costs a `getBoundingClientRect`.
	 * Those moments are the open, the end of a pan, and a resize of the frame. One read makes
	 * every one of those cases the same case.
	 */
	const locate = useStableEvent((): Tracking | null => {
		const client = trackingRef.current

		const frame = frameRef.current

		if (!client || !frame) return null

		return toTracking(client, frame.getBoundingClientRect())
	})

	/** Pending re-open after a pan. One at a time: each scroll event replaces the last. */
	const settle = useTimeout()

	/*
	 * Opening re-locates whatever the ref last saw, so the lens has true coordinates on the
	 * frame it first paints. Closing drops them and the point in the ref. Escape closes the lens
	 * over a still pointer, and a scroll must not find a point there and open the lens again.
	 *
	 * A move of the pointer in a pan does not open the lens. The pending re-open does, when the
	 * page is at rest.
	 */
	const handleOpenChange = useStableEvent((next: boolean) => {
		if (next && settle.pending()) return

		setOpen(next)
		setTracking(next ? locate() : null)

		if (!next) trackingRef.current = null
	})

	const { refs, floatingStyles, context } = useFloatingPanel({
		open: enabled && open,
		onOpenChange: handleOpenChange,
		// Beside the cursor rather than under it: a lens centered on the pointer would cover the
		// very ink the reader is pointing at. Above a finger, because the hand covers everything
		// below it and to one side of it.
		placement: touch ? 'top' : 'right-start',
		// Fixed, unlike the package's anchored surfaces, because the reference here is the
		// cursor: `useClientPoint` reports it in viewport coordinates. Under the default
		// `absolute` strategy those get resolved against the portal's offset parent, so the lens
		// lands short by however far the page or any scroll container between them has scrolled;
		// the viewer's own viewport is a scroll container, and it is routinely inside another.
		strategy: 'fixed',
		// Clears the lens of the cursor. The rest of the chain (flip, then shift with the
		// standard padding) is the package's own, so the loupe follows it wherever it moves.
		offset: touch ? TOUCH_OFFSET : 24,
	})

	const hover = useHover(context, {
		enabled,
		// The dwell. Closing is immediate: a lens that lingered after the pointer left the page
		// would sit over the toolbar it was moving towards.
		delay: { open: settings?.delay ?? DEFAULT_DELAY, close: 0 },
		// A dwell under a fingertip would fight the scroll gesture for the same pointer. A finger
		// opens the lens by a hold instead (see {@link hold}).
		mouseOnly: true,
	})

	/*
	 * The cursor is the positioning reference, and its coordinates are supplied rather than
	 * left for the hook to observe.
	 *
	 * Gating this on `open` was the bug behind the lens appearing far to the right and then
	 * snapping. On the tick the dwell fired, the hook had just been enabled and had recorded
	 * nothing. The engine then positioned against the reference *element*. That put the lens
	 * 24px past the whole page frame's right edge, until the next pointer move gave it a real
	 * point. Handing it the coordinates already tracked above means the reference is the cursor
	 * from the first frame the lens exists.
	 */
	const clientPoint = useClientPoint(context, {
		enabled,
		x: tracking?.client.x ?? null,
		y: tracking?.client.y ?? null,
	})

	const { getReferenceProps, getFloatingProps } = useInteractions([hover, clientPoint])

	/*
	 * Record the pointer. Also on enter, not only on move. A pointer that arrives and stops
	 * fires no further move, and the dwell would then elapse with nothing tracked.
	 *
	 * Writes state only while the lens is open (see {@link trackingRef}).
	 */
	const track = useStableEvent((event: ReactPointerEvent<HTMLElement>) => {
		if (event.pointerType !== 'mouse') return

		frameRef.current = event.currentTarget

		const client = { x: event.clientX, y: event.clientY }

		trackingRef.current = client

		// Only the open lens needs frame-local coordinates, and only it pays the layout read.
		if (!open) return

		setTracking(toTracking(client, event.currentTarget.getBoundingClientRect()))
	})

	/** Whether the hold has opened the lens. Read by the native `touchmove` listener below. */
	const holdingRef = useRef(false)

	/** True after a hold ends on a lift. The click that the lift can fire then presses no region. */
	const swallowClickRef = useRef(false)

	/** The pen that left the page with the lens open. Its lift can still come here, when it returns. */
	const leftRef = useRef<number | null>(null)

	/** The finger that is holding, and the timer that opens the lens under it. */
	const touchHold = useTouchHold(() => {
		const located = locate()

		if (!located) return

		holdingRef.current = true

		setTouch(true)

		setTracking(located)

		setOpen(true)
	})

	/**
	 * Ends the hold, and closes the lens if the hold opened it.
	 *
	 * @param lifted - The finger lifted with the lens open. The click that follows the lift is
	 * then swallowed, because the reader was reading, not pressing.
	 */
	const endHold = useStableEvent((lifted: boolean = false) => {
		if (!touchHold.active()) return

		touchHold.cancel()

		trackingRef.current = null

		if (!holdingRef.current) return

		holdingRef.current = false

		swallowClickRef.current = lifted

		setOpen(false)

		setTracking(null)

		setTouch(false)
	})

	/**
	 * Starts a hold: a finger that rests on the page for the dwell opens the lens above it.
	 *
	 * @remarks The touch counterpart of the dwell. It is the gesture of the iOS text loupe. A
	 * finger that drifts past the tap threshold before the lens opens is a scroll, and the hold ends
	 * (see {@link drag} and {@link useTouchHold}). Once the lens is open, the finger moves it, and a lift closes it.
	 *
	 * The hold leaves the browser's own long-press menu alone. Nothing here cancels a
	 * `contextmenu` event or sets `-webkit-touch-callout`. A finger that stays still until the
	 * menu opens gets the menu, and the lens gives way to it (see {@link yieldToMenu}). A finger
	 * that moves after the lens opens is magnifying, and that movement cancels the long press
	 * in the browser.
	 */
	const hold = useStableEvent((event: ReactPointerEvent<HTMLElement>) => {
		if (event.pointerType === 'mouse') return

		if (!touchHold.start(event, Math.max(settings?.delay ?? DEFAULT_DELAY, TOUCH_HOLD_MIN))) return

		swallowClickRef.current = false

		leftRef.current = null

		frameRef.current = event.currentTarget

		trackingRef.current = { x: event.clientX, y: event.clientY }
	})

	/** Moves the held lens, or ends a hold that has become a scroll. */
	const drag = useStableEvent((event: ReactPointerEvent<HTMLElement>) => {
		if (!touchHold.active(event.pointerId)) return

		if (!holdingRef.current) {
			// A finger that drifts before the lens opens is a scroll, and has nothing to magnify.
			if (touchHold.move(event)) trackingRef.current = null

			return
		}

		const client = { x: event.clientX, y: event.clientY }

		trackingRef.current = client

		setTracking(toTracking(client, event.currentTarget.getBoundingClientRect()))
	})

	/** One move handler for both pointers: the mouse is tracked, and a finger drags. */
	const move = useStableEvent((event: ReactPointerEvent<HTMLElement>) => {
		if (event.pointerType === 'mouse') track(event)
		else drag(event)
	})

	/** A lift, a cancel from the browser, or a leave ends the hold of that pointer. */
	const release = useStableEvent((event: ReactPointerEvent<HTMLElement>) => {
		const lifted = event.type === 'pointerup'

		if (touchHold.active(event.pointerId)) endHold(lifted)
		else if (lifted && leftRef.current === event.pointerId) swallowClickRef.current = true
	})

	/**
	 * Drops the point of a mouse that left the scan, and ends the hold of a pen that left it.
	 *
	 * A finger has an implicit capture, so it leaves only after its lift. A pen has none, and
	 * its lift outside the page does not come here. The hold does not capture the pen, because
	 * the click of a captured pen goes to the frame, and a tap then presses no region. A pen
	 * that comes back before its lift was reading, so its click presses nothing.
	 */
	const leave = useStableEvent((event: ReactPointerEvent<HTMLElement>) => {
		if (event.pointerType !== 'mouse') {
			if (holdingRef.current && touchHold.active(event.pointerId)) leftRef.current = event.pointerId

			release(event)

			return
		}

		trackingRef.current = null

		if (open) setTracking(null)
	})

	/**
	 * The browser's long-press menu is opening, so the lens closes and does not cover it.
	 *
	 * @remarks It does not cancel the event: the menu is the browser's, and it opens as it
	 * would on a viewer with no loupe. A right click has no hold, so a mouse gets no change.
	 */
	const yieldToMenu = useStableEvent(() => {
		endHold()
	})

	/*
	 * Escape closes the lens wherever the focus is (WCAG 1.4.13), as it closes a `TooltipPointer`.
	 * A transient layer, so the layer below, such as a Dialog, still gets the press. A hold
	 * ends as a lift ends it, and the lift that follows presses nothing. A mouse lens closes
	 * through floating-ui, so its next move starts a new dwell, and the lens comes back the way it
	 * first arrived.
	 */
	useLayer({
		open: enabled && open,
		transient: true,
		onEscape: (event) => {
			if (holdingRef.current) endHold(true)
			else context.onOpenChange(false, event, 'escape-key')
		},
	})

	/** Swallows the click that the lift at the end of a hold can fire. */
	const swallowClick = useStableEvent((event: ReactMouseEvent<HTMLElement>) => {
		if (!swallowClickRef.current) return

		swallowClickRef.current = false

		event.preventDefault()

		event.stopPropagation()
	})

	/** Gives the update that locates the tracked point again, when the frame has a new size. */
	const relocate = useStableEvent(() => {
		if (!tracking) return

		const located = locate()

		if (!located) return

		const { width, height } = tracking.frame

		if (located.frame.width === width && located.frame.height === height) return

		return () => setTracking(located)
	})

	/*
	 * Holds the page still while the finger moves the lens.
	 *
	 * Native and non-passive, because React attaches its touch listeners as passive, and a
	 * passive listener cannot cancel. It cancels only while a hold has the lens open. Before
	 * that, a finger still scrolls the page as it did. The same technique as the map's pinch.
	 * The `touchend` listener cancels the lift that ends a hold, for the same reason.
	 *
	 * The ref callback adds the listeners, so they are on the node before the finger lands. A
	 * browser decides at the touch start whether a listener can cancel the scroll, and one added
	 * later cannot. The callback lists `enabled`, so a toggle of the loupe detaches the frame and
	 * attaches it again, and a page with no loupe has no non-passive listener.
	 *
	 * The callback lists the `setReference` of floating-ui, which is stable, and not `refs`. The
	 * `refs` object is new on each render, and a callback that listed it detached the frame and
	 * attached it again on each render. The frame also gives the cache the width of the page,
	 * and each detach withdrew that width.
	 *
	 * The callback also observes the size of the frame. A zoom step, a rotation, or a page turn
	 * from the keyboard resizes the page under a pointer that does not move.
	 */
	const { setReference: setFloatingReference } = refs

	const setReference = useCallback(
		(node: HTMLElement | null) => {
			setFloatingReference(node)

			if (!node || !enabled) return

			function handleTouchMove(event: TouchEvent) {
				if (holdingRef.current && event.cancelable) event.preventDefault()
			}

			// The lift at the end of a hold fires no compatibility mouse events. Its click would
			// otherwise press a region or put the selection down. A canceled `touchend` fires no
			// click, so the click guard has no more work.
			function handleTouchEnd(event: TouchEvent) {
				if (!swallowClickRef.current || !event.cancelable) return

				event.preventDefault()

				swallowClickRef.current = false
			}

			node.addEventListener('touchmove', handleTouchMove, { passive: false })

			node.addEventListener('touchend', handleTouchEnd, { passive: false })

			const stopResize = observeResizeBeforePaint(node, relocate)

			return () => {
				stopResize()

				node.removeEventListener('touchmove', handleTouchMove)

				node.removeEventListener('touchend', handleTouchEnd)

				setFloatingReference(null)
			}
		},
		[setFloatingReference, enabled, relocate],
	)

	/*
	 * A hold, an open lens, and a tracked point do not outlive the loupe being switched off, or
	 * the viewer. While the loupe is off, the page gets no pointer events, so no leave drops the
	 * point. A keyboard toggle does not move the pointer, and the pointer can then move away. If
	 * the point stays, turning the loupe on again paints the lens at once at a point that the
	 * pointer has left, or a scroll re-opens it there. The scroll effect below clears the
	 * pending re-open.
	 */
	useEffect(() => {
		if (!enabled) return

		return () => {
			touchHold.cancel()

			holdingRef.current = false

			trackingRef.current = null

			setOpen(false)

			setTracking(null)

			setTouch(false)
		}
	}, [enabled, touchHold])

	/*
	 * Both bags are memoized, and the handlers are stable events rather than literals, because they are
	 * dependencies of the result below. An inline handler (or a bare `getReferenceProps()` call)
	 * allocates on every render, which would defeat that memo and, through it, the value
	 * of `PdfViewerMagnifierContext`. The floating-ui getters are stable until an interaction's own
	 * inputs move, so these hold across every render that leaves the lens alone.
	 */
	const referenceProps = useMemo(
		() =>
			enabled
				? getReferenceProps({
						onPointerEnter: track,
						onPointerMove: move,
						onPointerLeave: leave,
						onPointerDown: hold,
						onPointerUp: release,
						onPointerCancel: release,
						onContextMenu: yieldToMenu,
						onClickCapture: swallowClick,
					})
				: EMPTY_PROPS,
		[enabled, getReferenceProps, track, move, leave, hold, release, yieldToMenu, swallowClick],
	)

	const floatingProps = useMemo(
		() => (enabled ? getFloatingProps() : EMPTY_PROPS),
		[enabled, getFloatingProps],
	)

	/**
	 * A pan withdraws the lens, and the page has to come to rest before it returns.
	 *
	 * A pan is the one gesture that moves the page under a pointer that has not moved. That
	 * makes it the one the loupe cannot see. No pointer event fires. The lens therefore keeps
	 * holding the ink it was filled with several hundred pixels ago, and reads as pinned to the
	 * wrong place. Following the scroll instead would be worse. A lens that repaints every
	 * frame of a pan is a smear over the very page the reader is trying to move.
	 *
	 * So it leaves, and comes back the way it first arrived: after the same dwell. The pause is
	 * doing the same work at the end of a pan that it does at the start of a hover. It reads
	 * the reader's stillness as the moment they have chosen somewhere to look. Reusing the
	 * setting, rather than inventing a second one, means a consumer that tuned the dwell has
	 * tuned this too. The `'none'` step is zero, which ends between two scroll events of one pan,
	 * so {@link SCROLL_SETTLE_MS} is the floor.
	 */
	const handlePan = useStableEvent(() => {
		// Guarded because this is a scroll handler: with the lens closed both of these are
		// already at their next value, and React would still re-render the whole viewer to find
		// that out, once per frame of the pan.
		if (open) {
			setOpen(false)

			setTracking(null)
		}

		const rest = Math.max(settings?.delay ?? DEFAULT_DELAY, SCROLL_SETTLE_MS)

		settle.set(() => {
			const located = locate()

			// Nothing to come back to. The pointer left the page during the pan (either off it,
			// or the page out from under it) and `onPointerLeave` dropped what it was over.
			if (!located) return

			setTracking(located)

			setOpen(true)
		}, rest)
	})

	/*
	 * Every scroller, through one listener.
	 *
	 * A scroll event does not bubble, so a handler on the viewer's own viewport hears only the
	 * pans the reader makes inside it. The page moves under the lens just as far when the
	 * scroller is a drawer around the viewer, or the document itself. Neither of those reaches
	 * a prop on the viewport. Caught on the way down instead, where every scroll in the
	 * document passes through: {@link handlePan} answers for the cost of that.
	 *
	 * A pending re-open does not outlive the loupe being switched off. A reader who turns it
	 * off and back on inside one dwell does not get a lens they never hovered for.
	 */
	const handleScroll = useStableEvent((event: Event) => {
		// Every scroll in the document reaches this, so a reader working anywhere else on the
		// page must pay one boolean for it. A closed lens with nothing tracked has no ink to
		// go stale and nowhere to come back to, and answering that here, before the walk
		// below, is what keeps the cost to the boolean.
		if (!open && trackingRef.current === null) return

		const frame = frameRef.current

		// Only a scroller the page hangs inside can move the page. A list somewhere else on
		// the screen cannot, and a lens that withdrew for one would be flinching at nothing.
		if (frame && !(event.target as Node).contains(frame)) return

		// A finger that scrolls the page was never holding it. The hold ends, and the lens
		// does not come back when the scroll stops: the finger is gone.
		if (touchHold.active()) {
			endHold()

			return
		}

		handlePan()
	})

	useEffect(() => {
		if (!enabled) return

		document.addEventListener('scroll', handleScroll, true)

		return () => {
			document.removeEventListener('scroll', handleScroll, true)

			settle.clear()
		}
	}, [enabled, handleScroll, settle])

	/*
	 * Memoized because this object is the value of `PdfViewerMagnifierContext`. A fresh literal
	 * here would re-render the page frame and the lens on each render of the provider.
	 */
	return useMemo(
		() => ({
			open: enabled && open,
			point: tracking?.local ?? null,
			frame: tracking?.frame ?? null,
			referenceProps,
			floatingProps,
			setReference,
			setFloating: refs.setFloating,
			floatingStyles,
		}),
		[enabled, open, tracking, referenceProps, floatingProps, setReference, refs, floatingStyles],
	)
}

/** One identity for "this hook contributes nothing", so a disabled loupe is memo-stable too. */
const EMPTY_PROPS: Record<string, unknown> = {}
