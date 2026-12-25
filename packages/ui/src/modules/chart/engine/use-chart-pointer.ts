'use client'

import type { MouseEvent, PointerEvent, RefObject, TouchEvent } from 'react'
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react'
import { useHoverAcrossScroll } from '../../../hooks/use-hover-across-scroll'
import type { Vec } from '../../../plot/coords'
import { samePoint } from '../../../plot/coords'
import type { ChartPress } from '../../../plot/press'
import { clickPress, tapPress } from '../../../plot/press'
import { useTouchTap } from '../../../primitives/touch/use-touch-tap'
import type { PlotRect } from './chart-orientation'
import type { ChartTooltipTrigger } from './chart-tooltip'
import type { ChartMarkRef, ChartTarget } from './context'
import { markTarget, targetMark, useChartActions, useChartHoverStore } from './context'
import { useChartHoverWriter } from './use-chart-hover-writer'

/** The handlers {@link useChartPointer} spreads onto the hit layer. @internal */
export type ChartPointerHandlers = {
	onPointerOver?: (event: PointerEvent<SVGElement>) => void
	onPointerMove?: (event: PointerEvent<SVGElement>) => void
	onPointerLeave?: (event: PointerEvent<SVGElement>) => void
	onPointerDown?: (event: PointerEvent<SVGElement>) => void
	onPointerUp?: (event: PointerEvent<SVGElement>) => void
	onPointerCancel?: () => void
	onTouchEnd?: (event: TouchEvent<SVGElement>) => void
	onClick?: (event: MouseEvent<SVGElement>) => void
	onContextMenu?: (event: MouseEvent<SVGElement>) => void
}

/**
 * Maps a viewport point into frame coordinates through the hit element's live
 * box. A client rect carries any ancestor `zoom` or `transform: scale`, so the
 * point maps by its fraction of the box. A box with no size (jsdom) maps by
 * the offset alone.
 *
 * @internal
 */
export function toFrame(plot: PlotRect, box: DOMRect, clientX: number, clientY: number) {
	const dx = clientX - box.left

	const dy = clientY - box.top

	return {
		x: plot.x + (box.width > 0 ? (dx / box.width) * plot.width : dx),
		y: plot.y + (box.height > 0 ? (dy / box.height) * plot.height : dy),
	}
}

/** Whether a viewport point is outside `box`. @internal */
export function isOutside(box: DOMRect, clientX: number, clientY: number): boolean {
	return clientX < box.left || clientX > box.right || clientY < box.top || clientY > box.bottom
}

/** The mark under a frame point, fed the held mark and the resolved category. @internal */
export type ChartMarkAt = (
	x: number,
	y: number,
	held: ChartMarkRef | null,
	index: number | null,
) => ChartMarkRef | null

/**
 * The target under a frame point: the marks and the rules that the pointer
 * emphasizes ({@link ChartTarget}). It is fed the held target and the resolved
 * category. A chart with no rule passes a {@link ChartMarkAt} through
 * {@link markTargetAt}.
 *
 * @internal
 */
export type ChartTargetAt = (
	x: number,
	y: number,
	held: ChartTarget | null,
	index: number | null,
) => ChartTarget | null

/** A {@link ChartMarkAt} as a {@link ChartTargetAt}: the held target reaches it as a mark. @internal */
export function markTargetAt(markAt: ChartMarkAt): ChartTargetAt {
	return (x, y, held, index) => markTarget(markAt(x, y, targetMark(held), index))
}

/** What the hit layer reads under a viewport point. @internal */
export type ChartHit = {
	/** The point in frame coordinates, which the readout anchors to. */
	point: Vec
	/** The hover index under the point, or `null` for none. */
	index: number | null
	/**
	 * The marks and the rules that the pointer emphasizes, or `null` off them. A
	 * target that reads the data shows the readout. A target of value rules alone
	 * closes the readout and opens the tooltip of its rules.
	 */
	target: ChartTarget | null
}

/**
 * The hit test of a chart: what a viewport point reads, or `null` off the hit
 * layer. `node` is the element that the event landed on. It is `null` where no
 * event names one: a scroll or new data moved the layer under a resting
 * pointer, so the test must first find if the point is still on the layer.
 * `held` is the target that the pointer holds, so a bounded catch can stay
 * sticky.
 *
 * @internal
 */
export type ChartHitTest = (
	clientX: number,
	clientY: number,
	node: Element | null,
	held: ChartTarget | null,
) => ChartHit | null

/**
 * The identity and the place of each data point that a click can pin, both by
 * hover index. The pinned readout follows its key through new data, a legend
 * toggle, and a resize.
 *
 * @internal
 */
export type ChartPins = {
	/** What names the data at a hover index: a category, a slice label, or an x value. */
	keys: readonly string[]
	/** The frame points of the marks at a hover index; none where nothing draws. */
	points: readonly (readonly Vec[])[]
	/**
	 * The frame point of a mark, or `null` where it does not draw. A chart whose
	 * items are marks gives it, so the readout stays with the mark that it reads.
	 */
	markPoint?: (mark: ChartMarkRef) => Vec | null
}

/** The data point that a click pinned: its key, and where it stood. @internal */
type ChartPin = {
	key: string
	index: number
	points: readonly Vec[]
}

/** Options for {@link useChartPointer}. @internal */
export type ChartPointerOptions = {
	/** The hit layer, which marks itself with `data-hit` where a click reads. */
	ref: RefObject<SVGElement | null>
	/** The hit test of the chart. Memoize it: a new one reads a resting pointer again. */
	hitTest: ChartHitTest
	/** @defaultValue 'hover' */
	trigger?: ChartTooltipTrigger
	/** Whether the readout snaps, so it reads off the marks too. @defaultValue false */
	snaps?: boolean
	/** Reports a click that resolves to a category, by data index, with the press that made it. */
	onIndexClick?: (index: number, press: ChartPress) => void
	/**
	 * Reports a click on a mark, for a chart whose items are marks rather than
	 * categories, such as a scatter point. It rides the same hit test as the
	 * isolation, so the mark it reports is the one the isolation lit.
	 */
	onMarkClick?: (mark: ChartMarkRef, press: ChartPress) => void
	/** Gives the data points that a click can pin. It runs only for a click and for a held pin. */
	pins: () => ChartPins
}

/** The element that an event landed on. @internal */
function eventNode(event: PointerEvent<SVGElement> | MouseEvent<SVGElement>): Element {
	return event.target instanceof Element ? event.target : event.currentTarget
}

/** Whether two lists hold the same points in the same order. @internal */
function samePoints(a: readonly Vec[], b: readonly Vec[]): boolean {
	return a.length === b.length && a.every((point, i) => samePoint(point, b[i] ?? null))
}

/** The one of `points` that is nearest to `at`, or `null` with none. @internal */
function nearestPoint(points: readonly Vec[], at: Vec): Vec | null {
	const distance = (point: Vec) => Math.hypot(point.x - at.x, point.y - at.y)

	return points.reduce<Vec | null>(
		(best, point) => (best === null || distance(point) < distance(best) ? point : best),
		null,
	)
}

/**
 * The pin `from` in the current data: `from` itself where its point did not
 * move, and `null` where the point has no mark. The key of the point finds its
 * new hover index. Where two points share a key, the one that keeps its index
 * wins.
 *
 * @internal
 */
function movePin(from: ChartPin, { keys, points }: ChartPins): ChartPin | null {
	const index = keys[from.index] === from.key ? from.index : keys.indexOf(from.key)

	const next = points[index] ?? []

	if (index === from.index && samePoints(next, from.points)) return from

	return next.length > 0 ? { key: from.key, index, points: next } : null
}

/**
 * The one pointer model of the charts: the handlers of the layer that takes the
 * pointer. Each chart gives its own hit test: the transparent rect of
 * {@link ChartHitArea} maps the point through its box, and a pie reads the slice
 * under the pointer off the DOM. Movement moves the shared hover index, and
 * records the exact frame point the tooltip tracks. The index is a band for the
 * cartesian charts, the nearest unique-x column for a scatter, or a slice.
 * Entry resolves the same way as movement. Leaving the layer clears both, and
 * so does an unmount under the pointer. A readout that the keyboard took stays
 * ({@link useChartHoverWriter}). The target of the hit gates the
 * tooltip to the marks while the index keeps the crosshair tracking everywhere.
 *
 * A scroll slides the plot under a stationary pointer without firing a pointer
 * event. That is why {@link useHoverAcrossScroll} hides the readout while the
 * surface moves. Once it settles, the hook re-runs the same resolve at the
 * pointer's last viewport position. The crosshair and tooltip return over
 * whatever band now sits under it, with no cursor move required.
 *
 * Under the `'click'` trigger the readout is pinned instead of tracked. A click
 * snaps the hover to the band under it, and a second click of that same band
 * clears it. Pointer movement leaves the readout be, so the tooltip (and any
 * crosshair) stay put until dismissed. Movement only points the cursor, marking
 * the marks a click can read (a snapping chart reads anywhere, so its whole plot
 * stays a pointer). The scroll rescue stands down there. The pinned readout
 * keeps its document position, so it scrolls with the plot. New data, a legend
 * toggle, or a resize can move the pinned data point. The readout then follows
 * the point to its new place ({@link ChartPins}), and closes when the point has
 * no mark.
 *
 * An `onIndexClick` rides either trigger. A click that resolves to a category
 * reports its index. The report comes after the `'click'` trigger's own
 * pin/dismiss toggle, so the two read one gesture. It also carries a pointer
 * cursor across the plot, so the marks read as clickable. It is the activation
 * channel behind the public `onCategoryClick` of the charts.
 *
 * A touch reads nothing from the chart on either trigger. It opens no readout,
 * isolates no mark, and pins nothing. The data stays available through the
 * "View data" item of the chart menu. A tap only activates: it reports from the
 * tap that {@link useTouchTap} finds, and not from the click. The click of
 * a touch press is canceled, so the browser cannot send it to a control near
 * the finger, such as a legend switch.
 *
 * @returns The handlers to spread onto the hit layer.
 * @internal
 */
export function useChartPointer({
	ref,
	hitTest,
	trigger = 'hover',
	snaps = false,
	onIndexClick,
	onMarkClick,
	pins,
}: ChartPointerOptions): ChartPointerHandlers {
	// The store, not a subscription: the hit layer writes the hover and reads the
	// shown index only in a click, so a pointer move does not render it.
	const hoverStore = useChartHoverStore()

	const { write, isTaken, release } = useChartHoverWriter()

	// The setters alone, which keep their identity: a crossing from mark to mark
	// renders the marks, not this hit layer.
	const { point: setPointed, targetMenu, takePointer, keyHolds, range } = useChartActions()

	// The target the pointer currently holds, fed back into the resolver so a
	// bounded catch can stay sticky: a held mark keeps the emphasis across the edge
	// of its catch until the pointer commits elsewhere. A ref, not state: it
	// shadows what `point` last published.
	const held = useRef<ChartTarget | null>(null)

	// The hit under a viewport point, or `null` off the layer. A target that reads
	// the data (a mark or a category rule) shows the readout. On value rules alone
	// (`onRules`), their tooltip shows, and the readout shows nothing. Off every
	// target, it shows nothing either. Each handler reads this one hit, so the hit
	// test and the emphasis never disagree.
	const hitAt = useCallback(
		(clientX: number, clientY: number, node: Element | null) => {
			const hit = hitTest(clientX, clientY, node, held.current)

			if (hit === null) return null

			const onData = hit.target?.data === true

			return {
				...hit,
				mark: targetMark(hit.target),
				onRules: hit.target !== null && !onData,
				onData,
			}
		},
		[hitTest],
	)

	// Every write of the pointer to the pointed target goes through here, so the
	// held ref is the target that the pointer took last. A key can clear the
	// emphasis of the pointer, and the ref stays.
	const point = useCallback(
		(target: ChartTarget | null) => {
			held.current = target

			setPointed(target)
		},
		[setPointed],
	)

	// Whether the pointer is currently over the hit layer.
	const pointerInside = useRef(false)

	// The last viewport point the pointer tracked. A data change or a resize under
	// a resting pointer re-resolves from it, where no pointer event fires.
	const lastPointer = useRef<{ x: number; y: number } | null>(null)

	// The layer can unmount under the pointer: the data goes empty, the tier
	// drops to spark, or nothing reads the pointer any more. No pointer event
	// fires then, so the unmount clears what the pointer holds. A readout that the
	// keyboard holds stays.
	useEffect(
		() => () => {
			release()

			point(null)
		},
		[release, point],
	)

	// The data point that a click pinned, or `null` for no pin.
	const pin = useRef<ChartPin | null>(null)

	// Resolve hover from a viewport point, so a live pointer move and a post-scroll
	// settle share one hit path. A settle names no node, and it can land off the
	// layer after the plot slid out from under the pointer, which clears. A settle
	// also leaves a readout and an emphasis that the keyboard took.
	const track = useCallback(
		(clientX: number, clientY: number, node: Element | null) => {
			// A range that runs keeps the readout shut.
			if (range.running() || (node === null && keyHolds())) return

			const hit = hitAt(clientX, clientY, node)

			// On value rules alone, the category readout and the crosshair stand down.
			if (hit === null || hit.onRules) write(null, null)
			else write(hit.index, hit.point, hit.onData, hit.mark)

			point(hit?.target ?? null)
		},
		[hitAt, keyHolds, range, write, point],
	)

	// A click pins the band under it; clicking the shown band again clears it, so
	// the same gesture toggles the readout. No guard: a click always lands inside.
	// A resolved index also reports through `onIndexClick`, after the toggle, so
	// one gesture both pins the readout and drives the consumer's activation.
	const toggle = useCallback(
		(clientX: number, clientY: number, node: Element | null, press: ChartPress) => {
			// The tap of a palm during a drag.
			if (range.running()) return

			const hit = hitAt(clientX, clientY, node)

			// A click on value rules alone reads no data, so it pins nothing and reports
			// nothing.
			if (hit === null || hit.onRules) return

			const { index, mark, onData } = hit

			// Toggle the shown category off; and a click that would read nothing (off
			// the marks on a chart that doesn't snap) dismisses rather than pinning a
			// hidden one, so the next click of a real mark still opens it.
			if (index === null || index === hoverStore.get().index || !(snaps || onData)) {
				pin.current = null

				write(null, null)
			} else {
				const { keys, points } = pins()

				pin.current = { key: keys[index] ?? '', index, points: points[index] ?? [] }

				write(index, hit.point, onData, mark)
			}

			if (index !== null) onIndexClick?.(index, press)

			if (mark !== null) onMarkClick?.(mark, press)
		},
		[hitAt, range, snaps, hoverStore, write, pins, onIndexClick, onMarkClick],
	)

	// The hover trigger's activation click: resolve the band under the click and
	// report it, leaving the tracked readout alone (hover keeps owning it).
	const activate = useCallback(
		(clientX: number, clientY: number, node: Element | null, press: ChartPress) => {
			if (onIndexClick === undefined && onMarkClick === undefined) return

			// The tap of a palm during a drag.
			if (range.running()) return

			const hit = hitAt(clientX, clientY, node)

			// A press on value rules alone reads no data, so it activates nothing.
			if (hit === null || hit.onRules) return

			if (hit.index !== null) onIndexClick?.(hit.index, press)

			if (hit.mark !== null) onMarkClick?.(hit.mark, press)
		},
		[hitAt, range, onIndexClick, onMarkClick],
	)

	// The click trigger's pointer move: isolation stays a hover affordance even with
	// the readout click-pinned, so movement isolates the mark under the pointer here
	// too. Under a non-snap chart it also marks the node with `data-hit` only where a
	// click reads (on a mark, not the bare plot above or between them) and the kata
	// gives that attribute the pointer cursor. The write goes straight to the node, so
	// tracking the marks never re-renders the plot. A snapping chart reads a click
	// anywhere, so a static class carries its cursor and this leaves it be.
	// A band click reads anywhere, as a snap does, so the class keeps the cursor.
	const readsAnywhere = snaps || onIndexClick !== undefined

	const pointCursor = useCallback(
		(clientX: number, clientY: number, node: Element | null) => {
			if (range.running()) return

			const hit = hitAt(clientX, clientY, node)

			// With no event, the keyboard cursor keeps the emphasis that it took.
			if (node !== null || !keyHolds()) point(hit?.target ?? null)

			if (!readsAnywhere) ref.current?.toggleAttribute('data-hit', hit?.onData === true)
		},
		[ref, hitAt, keyHolds, range, readsAnywhere, point],
	)

	// Carries the pinned readout to its data point after a commit that moved the
	// point. A readout that the keyboard took is not the pin, so the pin ends.
	const followPin = useEffectEvent(() => {
		const from = pin.current

		if (from === null) return

		const { point: at, mark } = hoverStore.get()

		if (at === null || isTaken()) {
			pin.current = null

			return
		}

		const data = pins()

		const next = movePin(from, data)

		if (next === from) return

		pin.current = next

		if (next === null) {
			write(null, null)

			return
		}

		// The mark can stand in another category in new data, so it counts only among
		// the points of the pin.
		const place = mark && (data.markPoint?.(mark) ?? null)

		const own = next.points.find((point) => samePoint(point, place))

		write(next.index, own ?? nearestPoint(next.points, at), true, mark)
	})

	// The points are new on each render, so the pin compares them itself. It is a
	// no-op with nothing pinned. It runs before the paint, so the readout never
	// shows beside its old place.
	useLayoutEffect(() => followPin())

	// A new hit path (the data, the plot, or the marks changed) re-resolves a
	// resting pointer. Otherwise the readout and the pointed mark keep an index the
	// new data does not have. A pinned click readout has no pointer to re-read, so
	// there only the pointed mark resolves again.
	useEffect(() => {
		const at = lastPointer.current

		if (!pointerInside.current || at === null) return

		if (trigger === 'click') pointCursor(at.x, at.y, null)
		else track(at.x, at.y, null)
	}, [trigger, track, pointCursor])

	// The scroll rescue only re-resolves while the pointer is engaged; a
	// keyboard-owned readout has no pointer to re-read and must survive the scroll.
	const resolveAt = useCallback(
		(clientX: number, clientY: number) => {
			if (!pointerInside.current) return

			lastPointer.current = { x: clientX, y: clientY }

			track(clientX, clientY, null)
		},
		[track],
	)

	const clear = useCallback(() => {
		if (!pointerInside.current) return

		release()

		point(null)
	}, [release, point])

	// The scroll rescue is a hover affordance. A pinned click readout keeps its
	// document position and scrolls with the plot, so the rescue stands down
	// under `'click'`.
	useHoverAcrossScroll(trigger === 'hover', clear, resolveAt)

	// A touch activates from its tap, and a mouse or a pen from its click.
	// The tap reads the node that its press landed on.
	const pressed = useRef<Element | null>(null)

	const touch = useTouchTap((x, y, count) => activate(x, y, pressed.current, tapPress(count)))

	const press = (event: PointerEvent<SVGElement>) => {
		pressed.current = eventNode(event)

		touch.onPointerDown(event)
	}

	// The pointer is over the hit layer, at the point of `event`.
	const rest = (event: PointerEvent<SVGElement> | MouseEvent<SVGElement>) => {
		pointerInside.current = true

		takePointer()

		lastPointer.current = { x: event.clientX, y: event.clientY }
	}

	// The menu targets the index under its own point, where a readout would show. A
	// touch hold opens the menu too, and it leaves no hover to read. It comes after
	// the capture of the frame, which drops the target of the last menu.
	const onContextMenu = (event: MouseEvent<SVGElement>) => {
		const hit = hitAt(event.clientX, event.clientY, eventNode(event))

		if (hit === null || hit.onRules) return

		if (hit.onData || snaps) targetMenu(hit.index, hit.mark)
	}

	if (trigger === 'click') {
		// Isolation follows a mouse or a pen under a pinned readout; the cursor
		// rides along on a non-snap chart (see pointCursor). A touch isolates nothing.
		const isolate = (event: PointerEvent<SVGElement> | MouseEvent<SVGElement>) => {
			rest(event)

			pointCursor(event.clientX, event.clientY, eventNode(event))
		}

		const follow = (event: PointerEvent<SVGElement>) => {
			if (event.pointerType !== 'touch') isolate(event)
		}

		return {
			onContextMenu,
			// A touch reads nothing from the chart. A tap only activates, and its
			// click is canceled, so it does not pin the readout.
			onPointerDown: press,
			onPointerUp: touch.onPointerUp,
			onPointerCancel: touch.onPointerCancel,
			onTouchEnd: touch.onTouchEnd,
			onClick: (event) => {
				if (touch.fromTouch(event)) return

				// A key can take the emphasis from a pointer at rest, and a click with no
				// move takes it back.
				isolate(event)

				toggle(event.clientX, event.clientY, eventNode(event), clickPress(event))
			},
			onPointerOver: follow,
			onPointerMove: (event) => {
				touch.onPointerMove(event)

				follow(event)
			},
			onPointerLeave: () => {
				pointerInside.current = false

				ref.current?.removeAttribute('data-hit')

				point(null)
			},
		}
	}

	// Entry tracks as movement does. It is an `over`, which each slice of a pie
	// gives, so a scroll that puts another slice under a pointer at rest reads it. A touch reads nothing from the chart, so it
	// opens no readout and isolates no mark.
	const follow = (event: PointerEvent<SVGElement>) => {
		if (event.pointerType === 'touch') return

		rest(event)

		track(event.clientX, event.clientY, eventNode(event))
	}

	return {
		onContextMenu,
		// Activation only: the tracked readout stays hover-owned. A touch
		// activates from its tap, and its click is canceled.
		...(onIndexClick || onMarkClick
			? {
					onPointerDown: press,
					onPointerUp: touch.onPointerUp,
					onPointerCancel: touch.onPointerCancel,
					onClick: (event: MouseEvent<SVGElement>) => {
						if (!touch.fromTouch(event))
							activate(event.clientX, event.clientY, eventNode(event), clickPress(event))
					},
					onTouchEnd: touch.onTouchEnd,
				}
			: {}),
		onPointerOver: follow,
		onPointerMove: (event) => {
			touch.onPointerMove(event)

			follow(event)
		},
		onPointerLeave: (event) => {
			if (event.pointerType === 'touch') return

			pointerInside.current = false

			release()

			point(null)
		},
	}
}
