'use client'

import type { PointerEvent } from 'react'
import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useStableEvent } from '../../../hooks/use-stable-event'
import type { ChartPress } from '../../../plot/press'
import type { AxisPoint } from '../../../primitives/touch/touch-axis-intent'
import { useTouchAxis } from '../../../primitives/touch/use-touch-axis'
import { createValueStore } from '../../../utilities/emitter'
import { isPrimaryPress } from '../../../utilities/primary-press'
import { sameElements } from '../../../utilities/same-elements'
import type { ChartOrientation } from './chart-orientation'
import { crossOrientation } from './chart-orientation'
import type { ChartRangeActions, ChartRangeSpan } from './context'
import { useChartActions, useChartHoverStore } from './context'

/**
 * What a range select reads from the chart: the raw category of each datum, its
 * label, and the callback that takes the categories of a finished range.
 *
 * @internal
 */
export type ChartRangeSource = {
	categories: readonly string[]
	labels: readonly string[]
	onSelect: (categories: readonly string[], press: ChartPress) => void
}

/** The {@link ChartRangeSource} of a chart, or `undefined` with no callback. @internal */
export function rangeSource(
	categories: readonly string[],
	labels: readonly string[],
	onSelect: ChartRangeSource['onSelect'] | undefined,
): ChartRangeSource | undefined {
	return onSelect && { categories, labels, onSelect }
}

/** A range that runs: where it started, where it is now, and the categories that it indexes. @internal */
type HeldRange = { anchor: number; focus: number; categories: readonly string[] }

/** The indexes that a held range covers, from the first to the last. @internal */
function rangeSpan({ anchor, focus }: HeldRange): ChartRangeSpan {
	return { first: Math.min(anchor, focus), last: Math.max(anchor, focus) }
}

/**
 * The range that a reader draws on a chart, by a drag or by the keyboard. The
 * chart keeps no selection: a finished range goes to
 * {@link ChartRangeSource.onSelect}, and the app gives it back as the
 * selected categories.
 *
 * A range indexes the categories that it started on. When the data changes to
 * other categories, the range ends with no callback.
 *
 * @param source - What the range reads, or `undefined` where the chart takes no range.
 * @returns The indexes of the range that runs, or `null`, and its stable setters.
 * @internal
 */
export function useChartRange(source: ChartRangeSource | undefined): {
	span: ChartRangeSpan | null
	actions: ChartRangeActions
} {
	const [store] = useState(() => createValueStore<HeldRange | null>(null))

	const held = useSyncExternalStore(store.subscribe, store.get, store.get)

	const live = (range: HeldRange | null) =>
		range !== null && sameElements(range.categories, source?.categories) ? range : null

	const current = useStableEvent(() => live(store.get()))

	const start = useStableEvent((index: number) => {
		if (source) store.set({ anchor: index, focus: index, categories: source.categories })
	})

	const end = useStableEvent((press: ChartPress) => {
		const range = current()

		store.set(null)

		if (range === null) return

		const { first, last } = rangeSpan(range)

		source?.onSelect(range.categories.slice(first, last + 1), press)
	})

	const actions = useMemo<ChartRangeActions>(
		() => ({
			running: () => current() !== null,
			start,
			extend: (index) => {
				const range = current()

				const next = range && (range.focus === index ? range : { ...range, focus: index })

				store.set(next)

				return next && rangeSpan(next)
			},
			end,
			drop: () => store.set(null),
		}),
		[store, current, start, end],
	)

	const range = live(held)

	// Ended for good, so it does not come back with the categories that it started on.
	useLayoutEffect(() => {
		if (range === null) store.set(null)
	}, [range, store])

	const span = useMemo(() => range && rangeSpan(range), [range])

	return { span, actions }
}

/**
 * The press that drags a range over the hit layer of a chart.
 *
 * A mouse drags in any direction, past the slop of a click. A finger or a pen
 * drags along the categories, and a swipe across them scrolls the page
 * ({@link useTouchAxis}). On a chart whose categories run down the page, a drag
 * of a finger would take that scroll, so a finger and a pen only tap there.
 * A hold that opens the context menu ends the press, so a slide after it draws
 * no range.
 *
 * @param options.enabled - Whether the chart takes a range.
 * @param options.orientation - The orientation of the chart.
 * @param options.indexAt - The category at a point in client px, clamped to the ends.
 * @returns The handlers and the `holdRef` of the hit layer, and `dragged`, which tells a click that ends a drag.
 * @internal
 */
export function useChartRangePress({
	enabled,
	orientation,
	indexAt,
}: {
	enabled: boolean
	orientation: ChartOrientation
	indexAt: (point: AxisPoint) => number | null
}) {
	const { range, point } = useChartActions()

	const hoverStore = useChartHoverStore()

	const press = useRef<{
		type: ChartPress['pointerType']
		/** Whether the pointer of the press is down, and can draw a range. */
		down: boolean
		menu: boolean
		dragged: boolean
	}>({
		type: 'mouse',
		down: false,
		menu: false,
		dragged: false,
	})

	const { ref: holdRef, ...axis } = useTouchAxis({
		orientation: crossOrientation(orientation),
		disabled: !enabled,
		cursor: 'crosshair',
		clicks: true,
		coalesce: true,
		onStart: (at, start) => {
			const index = start === 'drag' && !press.current.menu ? indexAt(at) : null

			if (index === null) return false

			press.current.dragged = true

			// The readout and the emphasis stand down, so the band reads alone.
			hoverStore.set(null, null)

			point(null)

			range.start(index)

			return true
		},
		onMove: (at) => {
			const index = indexAt(at)

			if (index !== null) range.extend(index)
		},
		onCancel: range.drop,
		onEnd: () => {
			press.current.down = false

			range.end({ pointerType: press.current.type, count: 1 })
		},
	})

	const touches = enabled && orientation === 'vertical'

	return {
		touches,
		holdRef: touches ? holdRef : undefined,
		/** Whether the last press drew a range. The click of its release then reports nothing. */
		dragged: () => press.current.dragged,
		handlers: enabled
			? {
					...axis,
					onPointerDown: (event: PointerEvent<SVGElement>) => {
						// A palm that lands during a drag does nothing.
						if (press.current.down) return

						const type = event.pointerType

						// A press takes the plot from a range that the keyboard draws.
						range.drop()

						press.current = {
							type: type === 'touch' || type === 'pen' ? type : 'mouse',
							down: false,
							menu: false,
							dragged: false,
						}

						if (type !== 'mouse' && !touches) return

						press.current.down = isPrimaryPress(event)

						axis.onPointerDown(event)
					},
					onContextMenu: () => {
						press.current.menu = true
					},
				}
			: null,
	}
}
