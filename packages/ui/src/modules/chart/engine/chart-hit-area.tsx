'use client'

import { useComposedRefs } from 'motion/react'
import type { MouseEvent, PointerEvent } from 'react'
import { useCallback, useRef } from 'react'
import { cn } from '../../../core/cn'
import type { ChartPress } from '../../../plot/press'
import { k } from '../../../recipes/kata/chart'
import type { ResolvedCrosshair } from './chart-crosshair'
import type { ChartOrientation, PlotRect } from './chart-orientation'
import { bandCoord } from './chart-orientation'
import type { BandScale } from './chart-scale'
import { nearestBandIndex } from './chart-scale'
import { nearestStopIndex } from './chart-snap'
import type { ChartTooltipTrigger } from './chart-tooltip'
import type { ChartMarkRef } from './context'
import { targetMark, useChartTier } from './context'
import type { ChartHitTest, ChartPins, ChartTargetAt } from './use-chart-pointer'
import { isOutside, toFrame, useChartPointer } from './use-chart-pointer'
import { useChartRangePress } from './use-chart-range'

/**
 * How the hit layer resolves the hover index: the band under the pointer on a
 * band chart, or the nearest unique-x column on a scatter. A chart can also
 * pass its own resolver, as the heatmap does for its cell.
 *
 * @internal
 */
type ChartHitIndex =
	| {
			band: BandScale
			count: number
			/**
			 * Which axis the band runs along, so the pointer resolves the right coordinate.
			 * @defaultValue 'vertical'
			 */
			orientation?: ChartOrientation
			centers?: never
			resolve?: never
	  }
	| {
			/** The screen positions of the unique x values; the index snaps to the nearest. */
			centers: number[]
			band?: never
			count?: never
			orientation?: never
			resolve?: never
	  }
	| {
			/**
			 * Maps a frame point to the hover index, or `null` off every index: the
			 * index of a heatmap cell, which reads both axes. Memoize it, so the
			 * handlers keep their identity.
			 */
			resolve: (x: number, y: number) => number | null
			band?: never
			count?: never
			orientation?: never
			centers?: never
	  }

/** Props for {@link ChartHitArea}. @internal */
export type ChartHitAreaProps = ChartHitIndex & {
	plot: PlotRect
	/**
	 * The chart's hit test: the target under the point. A mark (a bar, a line, or
	 * a disc) is what isolation lifts and every other mark recedes behind. A
	 * reference rule opens its own tooltip. It is `null` off the marks and the
	 * rules, which is also where the tooltip stays shut. `held` carries the target
	 * currently emphasized, so a bounded catch can stay sticky across the boundary
	 * between two overlapping catches. The `index` carries the resolved category,
	 * so a snapping chart can hand the emphasis to the stop the tooltip anchors in
	 * that column. A chart with no rule wraps its mark hit test in
	 * {@link markTargetAt}.
	 */
	markAt: ChartTargetAt
	/**
	 * The hover index of a mark, for a chart where a mark under the pointer can
	 * belong to another index than the one the point resolves to. A wide bubble
	 * reaches over the columns beside its own. The mark then names the index, so
	 * the readout reads the mark that the emphasis lights. Memoize it.
	 */
	markIndex?: (mark: ChartMarkRef) => number | null
	/**
	 * How the tooltip opens: tracked on `'hover'`, pinned by a click on `'click'`,
	 * which also points the cursor at the marks a click can read.
	 * @defaultValue 'hover'
	 */
	trigger?: ChartTooltipTrigger
	/**
	 * Whether the readout snaps to the nearest point, so it reads off the marks
	 * too. Lets a `'click'` off the marks pin the snapped band rather than dismiss.
	 * It also carries the pointer cursor across the whole plot, rather than the
	 * marks alone.
	 * @defaultValue false
	 */
	snaps?: boolean
	/**
	 * Reports a click that resolves to a category band, by data index: the
	 * plumbing behind the charts' public `onCategoryClick`. Also carries a
	 * pointer cursor across the plot so the bands read as clickable.
	 */
	onIndexClick?: (index: number, press: ChartPress) => void
	/** Reports a click on a mark, through the same hit test the isolation uses: a scatter point. */
	onMarkClick?: (mark: ChartMarkRef, press: ChartPress) => void
	/**
	 * Whether a drag over the plot draws a range of bands ({@link useChartRangePress}).
	 * @defaultValue false
	 */
	ranges?: boolean
	/** The data points that a click can pin ({@link ChartPins}). */
	pins: () => ChartPins
}

/**
 * The transparent rectangle over the plot that feeds the hover context. The
 * whole band is the hit target, so readers aim at a category, never at a 2px
 * mark. Rendered inside the frame, after the marks, so it wins the pointer
 * without occluding anything. A scatter resolves the nearest unique-x column in
 * place of a band, because its x values arrive at whatever spacing the data has.
 * A heatmap resolves its cell through its own resolver, because a cell reads
 * both axes.
 *
 * Self-gating at spark through {@link ChartTierContext}. A sparkline is
 * read-only, so no hit rect mounts, nor the pointer plumbing behind it. The
 * crosshair and tooltip that ride its hover can therefore never draw. A chart
 * mounts it whenever something reads the pointer ({@link readsPointer}) and
 * leaves the tier to the frame.
 *
 * @internal
 */
export function ChartHitArea(props: ChartHitAreaProps) {
	const spark = useChartTier() === 'spark'

	return spark ? null : <ChartHitRect {...props} />
}

/** The live hit rect behind {@link ChartHitArea}, mounted only off spark. @internal */
function ChartHitRect({
	plot,
	band,
	count,
	orientation = 'vertical',
	centers,
	resolve,
	markAt,
	markIndex,
	trigger = 'hover',
	snaps = false,
	onIndexClick,
	onMarkClick,
	ranges = false,
	pins,
}: ChartHitAreaProps) {
	const ref = useRef<SVGRectElement>(null)

	// The band runs across x when vertical, down y when horizontal, so the index
	// reads whichever coordinate the orientation puts the band on.
	const axisIndex = useCallback(
		(x: number, y: number) => {
			if (centers) return nearestStopIndex(centers, x)

			return band ? nearestBandIndex(bandCoord(orientation, { x, y }), band, count ?? 0) : null
		},
		[centers, band, count, orientation],
	)

	// A chart's own resolver wins, picked here and not on each move.
	const resolveIndex = resolve ?? axisIndex

	// The point maps through the live box of the rect, so it stays correct however
	// the frame scrolls, transforms, or scales. An event only fires within the box.
	// The category index goes to `markAt`, so a snapping chart can hand the
	// emphasis to the stop the tooltip anchors in the column of that category.
	const hitTest = useCallback<ChartHitTest>(
		(clientX, clientY, node, held) => {
			const box = ref.current?.getBoundingClientRect()

			if (box === undefined || (node === null && isOutside(box, clientX, clientY))) return null

			const point = toFrame(plot, box, clientX, clientY)

			const column = resolveIndex(point.x, point.y)

			const target = markAt(point.x, point.y, held, column)

			const mark = targetMark(target)

			return { point, index: (mark && markIndex?.(mark)) ?? column, target }
		},
		[plot, resolveIndex, markAt, markIndex],
	)

	const handlers = useChartPointer({
		ref,
		hitTest,
		trigger,
		snaps,
		onIndexClick,
		onMarkClick,
		pins,
	})

	const rangePress = useChartRangePress({
		enabled: ranges,
		orientation,
		indexAt: ({ x, y }) => {
			const box = ref.current?.getBoundingClientRect()

			const point = box && toFrame(plot, box, x, y)

			return point ? axisIndex(point.x, point.y) : null
		},
	})

	const { holdRef } = rangePress

	const refs = useComposedRefs<SVGRectElement>(ref, holdRef)

	const drag = rangePress.handlers

	const clickable = (trigger === 'click' && snaps) || onIndexClick || onMarkClick

	return (
		<rect
			ref={refs}
			data-slot="chart-hit"
			x={plot.x}
			y={plot.y}
			width={plot.width}
			height={plot.height}
			fill="none"
			pointerEvents="all"
			className={cn(
				k.hit,
				ranges && 'cursor-crosshair',
				clickable && 'cursor-pointer',
				rangePress.touches && k.range.drag,
			)}
			{...handlers}
			{...(drag && {
				...drag,
				// The range reads each event first, so the pointer reads no mark while one runs.
				onPointerDown: (event: PointerEvent<SVGElement>) => {
					drag.onPointerDown(event)

					handlers.onPointerDown?.(event)
				},
				onPointerMove: (event: PointerEvent<SVGElement>) => {
					drag.onPointerMove(event)

					handlers.onPointerMove?.(event)
				},
				onPointerUp: (event: PointerEvent<SVGElement>) => {
					drag.onPointerUp(event)

					handlers.onPointerUp?.(event)
				},
				onPointerCancel: (event: PointerEvent<SVGElement>) => {
					drag.onPointerCancel(event)

					handlers.onPointerCancel?.()
				},
				onContextMenu: (event: MouseEvent<SVGElement>) => {
					drag.onContextMenu()

					handlers.onContextMenu?.(event)
				},
				onClick: (event: MouseEvent<SVGElement>) => {
					if (!rangePress.dragged()) handlers.onClick?.(event)
				},
			})}
		/>
	)
}

/** What can read the mark under the pointer ({@link readsPointer}). @internal */
type ChartPointerReaders = {
	/** The tooltip is on. */
	tooltip: boolean
	/** The context menu reads the mark that it opens on (`useChartMenuReadsMark`). */
	menu: boolean
	/** The crosshair, or `null` for none. */
	crosshair?: ResolvedCrosshair | null
	/** The click callback of the chart. */
	onPress?: unknown
}

/**
 * Whether something reads the mark under the pointer: a tooltip, a crosshair, a
 * click callback, or a context menu. A chart then mounts its hit area.
 *
 * @internal
 */
export function readsPointer({
	tooltip,
	menu,
	crosshair = null,
	onPress,
}: ChartPointerReaders): boolean {
	return tooltip || menu || crosshair !== null || onPress !== undefined
}
