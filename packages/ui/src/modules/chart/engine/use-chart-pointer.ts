'use client'

import type { MouseEvent, PointerEvent, RefObject, TouchEvent } from 'react'
import { useCallback, useEffect, useRef } from 'react'
import { useHoverAcrossScroll } from '../../../hooks/use-hover-across-scroll'
import type { ChartPress } from '../../../plot/press'
import { clickPress, tapPress } from '../../../plot/press'
import { useTouchTap } from '../../../primitives/touch/use-touch-tap'
import type { PlotRect } from './chart-orientation'
import type { ChartTooltipTrigger } from './chart-tooltip'
import type { ChartMarkRef, ChartTarget } from './context'
import { markTarget, targetMark, useChartActions, useChartHoverStore } from './context'
import { useChartHoverWriter } from './use-chart-hover-writer'

/** The handlers {@link useChartPointer} spreads onto the hit layer's rect. @internal */
export type ChartPointerHandlers = {
	ref: RefObject<SVGRectElement | null>
	onPointerEnter?: (event: PointerEvent<SVGRectElement>) => void
	onPointerMove?: (event: PointerEvent<SVGRectElement>) => void
	onPointerLeave?: (event: PointerEvent<SVGRectElement>) => void
	onPointerDown?: (event: PointerEvent<SVGRectElement>) => void
	onPointerUp?: (event: PointerEvent<SVGRectElement>) => void
	onPointerCancel?: () => void
	onTouchEnd?: (event: TouchEvent<SVGRectElement>) => void
	onClick?: (event: MouseEvent<SVGRectElement>) => void
	onContextMenu?: (event: MouseEvent<SVGRectElement>) => void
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
function isOutside(box: DOMRect, clientX: number, clientY: number): boolean {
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

/** Options for {@link useChartPointer}. @internal */
export type ChartPointerOptions = {
	plot: PlotRect
	/**
	 * Maps a frame point to the hover category index, or `null` when the point
	 * resolves to none; memoize it so the handlers stay stable.
	 */
	resolveIndex: (x: number, y: number) => number | null
	/**
	 * The target under a frame point: the marks and the rules that the pointer
	 * emphasizes. It gates the readout and feeds the emphasis. A target that reads
	 * the data (a mark or a category rule) shows the readout. A target of value
	 * rules alone closes the readout and opens the tooltip of its rules. `held` carries
	 * the target the pointer holds, so a bounded catch can stay sticky. The
	 * resolved category `index` rides along, so a snapping chart can hand the
	 * emphasis to the stop the tooltip anchors in that column.
	 */
	markAt: ChartTargetAt
	/**
	 * The hover index of a mark, for a chart where a mark under the pointer can
	 * belong to another index than the one `resolveIndex` gives. A wide bubble
	 * reaches over the columns beside its own. The mark then names the index, so
	 * the readout reads the mark that the emphasis lights. Memoize it.
	 */
	markIndex?: (mark: ChartMarkRef) => number | null
	/** @defaultValue 'hover' */
	trigger?: ChartTooltipTrigger
	/** Whether the readout snaps, so it reads off the marks too. @defaultValue false */
	snaps?: boolean
	/** Reports a click that resolves to a category, by data index, with the press that made it. */
	onIndexClick?: (index: number, press: ChartPress) => void
	/**
	 * Reports a click on a mark, for a chart whose items are marks rather than
	 * categories, such as a scatter point. It rides the same hit test as
	 * {@link ChartPointerOptions.markAt}, so the mark it reports is the one the
	 * isolation lit.
	 */
	onMarkClick?: (mark: ChartMarkRef, press: ChartPress) => void
}

/**
 * Pointer handlers for a chart's transparent hit layer. Movement snaps the
 * shared hover index, and records the exact frame point the tooltip tracks. The
 * index is the category `resolveIndex` returns for the frame point. That is a
 * band for the cartesian charts, or the nearest unique-x column for a scatter.
 * Entry resolves the same way as movement. Leaving the layer clears both, and
 * so does an unmount under the pointer. A readout that the keyboard took stays
 * ({@link useChartHoverWriter}). The chart's `markAt` hit test rides along, gating the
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
 * keeps its document position, so it scrolls with the plot.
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
 * @remarks The hit element's own bounding box anchors the coordinate math,
 * so the handlers stay correct however the frame scrolls, transforms, or scales.
 * @returns The handlers plus the `ref` to attach to the hit element, which the
 * scroll resolve reads to map the settled pointer back into frame coordinates.
 * @internal
 */
export function useChartPointer({
	plot,
	resolveIndex,
	markAt,
	markIndex,
	trigger = 'hover',
	snaps = false,
	onIndexClick,
	onMarkClick,
}: ChartPointerOptions): ChartPointerHandlers {
	// The store, not a subscription: the hit layer writes the hover and reads the
	// shown index only in a click, so a pointer move does not render it.
	const hoverStore = useChartHoverStore()

	const { write, isTaken, release } = useChartHoverWriter()

	// The setters alone, which keep their identity: a crossing from mark to mark
	// renders the marks, not this hit layer.
	const { point: setPointed, targetMenu } = useChartActions()

	const ref = useRef<SVGRectElement>(null)

	// The target the pointer currently holds, fed back into the resolver so a
	// bounded catch can stay sticky: a held mark keeps the emphasis across the edge
	// of its catch until the pointer commits elsewhere. A ref, not state: it
	// shadows what `point` last published.
	const held = useRef<ChartTarget | null>(null)

	// The hit under a viewport point, against the live box of the hit element, or
	// `null` before the element mounts. The box anchors the frame point, the
	// category index, and the target, which also says whether a readout shows
	// there. A target that reads the data (a mark or a category rule) shows the
	// readout. On value rules alone (`onRules`), their tooltip shows, and the
	// readout shows nothing. Off every target, it shows nothing either. Each
	// handler reads this one hit, so the hit test and the emphasis never disagree.
	// The category index goes to the resolver, so a snapping chart can hand the
	// emphasis to the stop the tooltip anchors in the column of that category.
	const hitAt = useCallback(
		(clientX: number, clientY: number) => {
			const box = ref.current?.getBoundingClientRect()

			if (box === undefined) return null

			const { x, y } = toFrame(plot, box, clientX, clientY)

			const column = resolveIndex(x, y)

			const target = markAt(x, y, held.current, column)

			const mark = targetMark(target)

			const index = (mark && markIndex?.(mark)) ?? column

			const onData = target?.data === true

			const onRules = target !== null && !onData

			return { box, x, y, index, target, mark, onRules, onData }
		},
		[plot, resolveIndex, markAt, markIndex],
	)

	// Every write to the pointed target goes through here, so the held ref never
	// drifts from what the emphasis shows.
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

	// Resolve hover from a viewport point against the hit element's live box, so
	// a live pointer move and a post-scroll settle share one hit path. A live move
	// only fires within the box; a settle can land off it after the plot slid out
	// from under the pointer, so `settled` clears rather than snapping to an edge
	// band. A settle also leaves a readout that the keyboard took.
	const track = useCallback(
		(clientX: number, clientY: number, settled: boolean) => {
			if (settled && isTaken()) {
				point(null)

				return
			}

			const hit = hitAt(clientX, clientY)

			if (hit === null) return

			const { box, x, y, index } = hit

			if (settled && isOutside(box, clientX, clientY)) {
				write(null, null)

				point(null)

				return
			}

			// On value rules alone, the category readout and the crosshair stand down.
			if (hit.onRules) write(null, null)
			else write(index, { x, y }, hit.onData)

			point(hit.target)
		},
		[hitAt, isTaken, write, point],
	)

	// A click pins the band under it; clicking the shown band again clears it, so
	// the same gesture toggles the readout. No guard: a click always lands inside.
	// A resolved index also reports through `onIndexClick`, after the toggle, so
	// one gesture both pins the readout and drives the consumer's activation.
	const toggle = useCallback(
		(clientX: number, clientY: number, press: ChartPress) => {
			const hit = hitAt(clientX, clientY)

			// A click on value rules alone reads no data, so it pins nothing and reports
			// nothing.
			if (hit === null || hit.onRules) return

			const { x, y, index, mark, onData } = hit

			// Toggle the shown category off; and a click that would read nothing (off
			// the marks on a chart that doesn't snap) dismisses rather than pinning a
			// hidden one, so the next click of a real mark still opens it.
			if (index === hoverStore.get().index || !(snaps || onData)) write(null, null)
			else write(index, { x, y }, onData)

			if (index !== null) onIndexClick?.(index, press)

			if (mark !== null) onMarkClick?.(mark, press)
		},
		[hitAt, snaps, hoverStore, write, onIndexClick, onMarkClick],
	)

	// The hover trigger's activation click: resolve the band under the click and
	// report it, leaving the tracked readout alone (hover keeps owning it).
	const activate = useCallback(
		(clientX: number, clientY: number, press: ChartPress) => {
			if (onIndexClick === undefined && onMarkClick === undefined) return

			const hit = hitAt(clientX, clientY)

			// A press on value rules alone reads no data, so it activates nothing.
			if (hit === null || hit.onRules) return

			if (hit.index !== null) onIndexClick?.(hit.index, press)

			if (hit.mark !== null) onMarkClick?.(hit.mark, press)
		},
		[hitAt, onIndexClick, onMarkClick],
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
		(clientX: number, clientY: number, settled: boolean) => {
			const hit = hitAt(clientX, clientY)

			if (hit === null) return

			const inside = !settled || !isOutside(hit.box, clientX, clientY)

			point(inside ? hit.target : null)

			if (!readsAnywhere) ref.current?.toggleAttribute('data-hit', inside && hit.onData)
		},
		[hitAt, readsAnywhere, point],
	)

	// A new hit path (the data, the plot, or the marks changed) re-resolves a
	// resting pointer. Otherwise the readout and the pointed mark keep an index the
	// new data does not have. A pinned click readout has no pointer to re-read, so
	// there only the pointed mark resolves again.
	useEffect(() => {
		const at = lastPointer.current

		if (!pointerInside.current || at === null) return

		if (trigger === 'click') pointCursor(at.x, at.y, true)
		else track(at.x, at.y, true)
	}, [trigger, track, pointCursor])

	// The scroll rescue only re-resolves while the pointer is engaged; a
	// keyboard-owned readout has no pointer to re-read and must survive the scroll.
	const resolveAt = useCallback(
		(clientX: number, clientY: number) => {
			if (!pointerInside.current) return

			lastPointer.current = { x: clientX, y: clientY }

			track(clientX, clientY, true)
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
	const touch = useTouchTap((x, y, count) => activate(x, y, tapPress(count)))

	// The pointer is over the hit layer, at the point of `event`.
	const rest = (event: PointerEvent<SVGRectElement>) => {
		pointerInside.current = true

		lastPointer.current = { x: event.clientX, y: event.clientY }
	}

	// The menu targets the index under its own point, where a readout would show. A
	// touch hold opens the menu too, and it leaves no hover to read. It comes after
	// the capture of the frame, which drops the target of the last menu.
	const onContextMenu = (event: MouseEvent<SVGRectElement>) => {
		const hit = hitAt(event.clientX, event.clientY)

		if (hit !== null && !hit.onRules && (hit.onData || snaps)) targetMenu(hit.index)
	}

	if (trigger === 'click') {
		return {
			ref,
			onContextMenu,
			// A touch reads nothing from the chart. A tap only activates, and its
			// click is canceled, so it does not pin the readout.
			onPointerDown: touch.onPointerDown,
			onPointerUp: touch.onPointerUp,
			onPointerCancel: touch.onPointerCancel,
			onTouchEnd: touch.onTouchEnd,
			onClick: (event) => {
				if (!touch.fromTouch(event)) toggle(event.clientX, event.clientY, clickPress(event))
			},
			// Isolation follows a mouse or a pen under a pinned readout; the cursor
			// rides along on a non-snap chart (see pointCursor). A touch isolates nothing.
			onPointerMove: (event) => {
				touch.onPointerMove(event)

				if (event.pointerType === 'touch') return

				rest(event)

				pointCursor(event.clientX, event.clientY, false)
			},
			onPointerLeave: () => {
				pointerInside.current = false

				ref.current?.removeAttribute('data-hit')

				point(null)
			},
		}
	}

	// Entry tracks as movement does. A touch reads nothing from the chart, so it
	// opens no readout and isolates no mark.
	const follow = (event: PointerEvent<SVGRectElement>) => {
		if (event.pointerType === 'touch') return

		rest(event)

		track(event.clientX, event.clientY, false)
	}

	return {
		ref,
		onContextMenu,
		// Activation only: the tracked readout stays hover-owned. A touch
		// activates from its tap, and its click is canceled.
		...(onIndexClick || onMarkClick
			? {
					onPointerDown: touch.onPointerDown,
					onPointerUp: touch.onPointerUp,
					onPointerCancel: touch.onPointerCancel,
					onClick: (event: MouseEvent<SVGRectElement>) => {
						if (!touch.fromTouch(event)) activate(event.clientX, event.clientY, clickPress(event))
					},
					onTouchEnd: touch.onTouchEnd,
				}
			: {}),
		onPointerEnter: follow,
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
