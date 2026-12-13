'use client'

import { AnimatePresence } from 'motion/react'
import { memo, useMemo, useRef } from 'react'
import { cn } from '../../../core/cn'
import { usePrefersReducedMotion } from '../../../hooks/use-prefers-reduced-motion'
import type { PlotPaint } from '../../../plot/color/paint'
import * as m from '../../../primitives/motion/motion-elements'
import { k } from '../../../recipes/kata/chart'
import { rangeKeys } from '../../../utilities/range-keys'
import { MARKER_RADIUS } from '../engine/chart-constants'
import type { ChartScatterSeries, ScatterMark } from '../engine/chart-geometry/scatter'
import { scatterDiscLayers } from '../engine/chart-geometry/scatter'
import { POINT_POP, POINT_UNPOP } from '../engine/chart-motion'
import { discProps } from '../engine/chart-prepaint/disc'
import { seriesGroupClass } from '../engine/chart-series'
import { useChartMarkEmphasis } from '../engine/context'
import { handOffExit, mountsAtRest, useChartMarkEntry } from '../engine/use-chart-entry'

/** Props for {@link ScatterChartMarks}. @internal */
export type ScatterChartMarksProps = {
	list: ChartScatterSeries[]
	/** Pop the discs through motion; off, they are plain SVG. */
	animate: boolean
	/**
	 * The series toggled off. The animated discs draw none of them, so a series
	 * that the layout still holds plays its exit. The plain discs ignore it.
	 */
	hidden?: ReadonlySet<number>
	/**
	 * The held selection: the drawn points of each series that it holds, by the
	 * index of the series, or `null`. The plain discs draw each one again over
	 * the receded series. The animated discs read it through the mark emphasis.
	 */
	selected?: ReadonlyMap<number, readonly number[]> | null
	/**
	 * Fires with the series of the layer (the index of each entry of `list`)
	 * when the exit of each hidden series has played. The plain discs play no
	 * exit and never call it.
	 */
	onExitComplete?: (series: readonly number[]) => void
}

/**
 * The scatter discs: {@link AnimatedScatterChartMarks} under `animate`, else
 * {@link PlainScatterChartMarks}.
 *
 * @internal
 */
export function ScatterChartMarks(props: ScatterChartMarksProps) {
	return props.animate ? (
		<AnimatedScatterChartMarks {...props} />
	) : (
		<PlainScatterChartMarks {...props} />
	)
}

/**
 * The plain-SVG scatter discs. A plain (unsized) series draws as a few
 * `<path>` layers of surface-ringed subfigures, one per point, instead of a
 * circle element apiece. A ten-thousand-point cloud is therefore a few DOM nodes
 * per series, not ten thousand. The layers keep the paint order of separate
 * circles ({@link scatterDiscLayers}). Where two discs overlap, the later disc
 * and its ring thus cover the earlier disc, as the animated discs do. A sized
 * (bubble) series keeps a circle per point. Its fill is translucent, so overlaps
 * must composite disc over disc, which one filled path can't do. A bubble field
 * is also the sparse, few-mark case the collapse doesn't pay off on.
 *
 * Isolation stays per-datum without re-drawing a plain cloud. The pointed disc
 * recedes every other, so each layer of the series dims. The one lit disc
 * re-draws at full strength over it, as a single overlay circle rather than a
 * rebuild. That reads identically to dimming every sibling. The series layers
 * are memoized on `list`. A pointer crossing only re-runs this component through
 * the emphasis context, never the chart body, so it rebuilds nothing. It swaps a
 * dim class and one overlay disc, not the ten thousand marks under it.
 *
 * @internal
 */
function PlainScatterChartMarks({ list, selected = null }: ScatterChartMarksProps) {
	const { marks: emphasized, lit } = useChartMarkEmphasis()

	// Stable across emphasis changes: the chart body holds `list` steady while
	// the pointer moves, so a plain series' disc layers survive a crossing
	// untouched; a sized series builds none.
	const layers = useMemo(
		() =>
			list.map((series) => (series.sized ? [] : scatterDiscLayers(series.marks, MARKER_RADIUS))),
		[list],
	)

	return list.map(({ index, label, paint, marks, sized }, seriesIndex) => {
		if (sized) {
			const props = discProps(paint, true)

			return (
				<g key={index} data-slot="chart-scatter-series">
					{rangeKeys(marks.length, label).map((key, datum) => (
						<circle
							key={key}
							data-slot="chart-scatter-point"
							cx={marks[datum]?.x}
							cy={marks[datum]?.y}
							r={marks[datum]?.r}
							{...props}
							// The disc the pointer isolates keeps full strength; its siblings and
							// every other series recede: the dim rides the class, no inline
							// opacity to lose to.
							className={cn(props.className, seriesGroupClass(!lit(index, datum)))}
						/>
					))}
				</g>
			)
		}

		// A whole-series emphasis (a legend hover, `datum: null`) lights its series
		// and dims the rest; a pointed disc (`datum` set) dims every series, its own
		// included, and the lit disc re-draws over the dim below.
		const seriesLit =
			emphasized?.some((mark) => mark.series === index && mark.datum === null) ?? false

		const pointed = emphasized?.find((mark) => mark.series === index && mark.datum !== null)

		// A held selection recedes every series, and draws again each of its
		// points that the emphasis lights. The pointer does not light a disc
		// while a selection is held.
		const spots = selected
			? (selected.get(index) ?? []).filter((datum) => lit(index, datum))
			: [pointed?.datum].filter((datum) => datum != null)

		return (
			<ScatterDiscSeries
				key={index}
				layers={layers[seriesIndex] ?? []}
				spots={spots.flatMap((datum) => marks[datum] ?? [])}
				dimmed={selected !== null || (emphasized !== null && !seriesLit)}
				paint={paint}
			/>
		)
	})
}

/** Props for {@link ScatterDiscSeries}. @internal */
type ScatterDiscSeriesProps = {
	/** The disc layers of the series ({@link scatterDiscLayers}). */
	layers: string[]
	/** The pointed or selected discs that draw over the receded series. */
	spots: ScatterMark[]
	/** Whether the series layers recede. */
	dimmed: boolean
	paint: PlotPaint
}

/**
 * One plain scatter series: its disc layers and the spots of its pointed or
 * selected discs. A spot draws its disc again at full strength over the
 * receded series, and only while the series recedes. @internal
 */
function ScatterDiscSeries({ layers, spots, dimmed, paint }: ScatterDiscSeriesProps) {
	const lit = dimmed ? spots : []

	const props = discProps(paint, false)

	return (
		<g data-slot="chart-scatter-series">
			{rangeKeys(layers.length, 'layer').map((key, layer) => (
				<path
					key={key}
					data-slot="chart-scatter-discs"
					d={layers[layer]}
					{...props}
					className={cn(props.className, seriesGroupClass(dimmed))}
				/>
			))}

			{rangeKeys(lit.length, 'spot').map((key, at) => (
				<circle
					key={key}
					data-slot="chart-scatter-point"
					cx={lit[at]?.x}
					cy={lit[at]?.y}
					r={lit[at]?.r}
					{...props}
				/>
			))}
		</g>
	)
}

/**
 * The pop of a disc from its center. The pop rides the scale of the disc, not
 * its radius, so the radius stays geometry and lands at once, as the center
 * does. A radius that changes in the middle of the pop thus grows the disc
 * toward the new radius.
 *
 * @internal
 */
const DISC_HIDDEN = { scale: 0 }

/**
 * A disc at rest. The full opacity and scale bring back at once a disc whose
 * exit a toggle cuts short. The exit can start from the scale of the CSS entry
 * ({@link handOffExit}).
 *
 * @internal
 */
const DISC_SHOWN = { scale: 1, opacity: 1 }

/**
 * The transition of a disc: the pop on its scale. The opacity takes effect at
 * once, because a disc rests in view (CONVENTIONS §5.14).
 *
 * @internal
 */
const DISC_POP = { ...POINT_POP, delay: 0, opacity: { duration: 0 } }

/** The pop-out of a disc to its center: the pop in reverse. @internal */
const DISC_EXIT = { scale: 0, opacity: 0, transition: POINT_UNPOP }

/**
 * The Framer Motion scatter discs: each pops from its center on mount, on the
 * point-marker beat but with no line draw to wait behind. The first discs of a
 * chart that the client mounts pop through the CSS of their entry window
 * (`k.entry.disc.pop`). The discs of a series pop out to their centers when a
 * toggle hides it. Under reduced motion the discs mount at rest and leave at
 * once.
 *
 * The center and the radius are geometry, so a resize or a data change moves
 * and sizes each disc at once. The radius of a bubble follows the frame
 * ({@link bubbleCeiling}).
 *
 * @internal
 */
function AnimatedScatterChartMarks({ list, hidden, onExitComplete }: ScatterChartMarksProps) {
	const { lit } = useChartMarkEmphasis()

	const still = usePrefersReducedMotion()

	// Each series is its own presence, so a hidden one plays its exit while the
	// rest stay. `propagate` passes the exit of the marks generation through. No
	// disc animates its layout, so the presence keeps one context value, and a
	// memoized disc does not render again with it. The presence fires its exit
	// complete when the last disc of each hidden series has popped out.
	return (
		<AnimatePresence
			propagate
			presenceAffectsLayout={false}
			onExitComplete={onExitComplete && (() => onExitComplete(list.map((series) => series.index)))}
		>
			{list.map(({ index, label, paint, marks, sized }) =>
				hidden?.has(index) ? null : (
					<g key={index} data-slot="chart-scatter-series">
						{rangeKeys(marks.length, label).map((key, datum) => (
							<AnimatedDisc
								key={key}
								cx={marks[datum]?.x}
								cy={marks[datum]?.y}
								r={marks[datum]?.r ?? 0}
								paint={paint}
								sized={sized}
								lit={lit(index, datum)}
								still={still}
							/>
						))}
					</g>
				),
			)}
		</AnimatePresence>
	)
}

/** Props for {@link AnimatedDisc}: one disc, in plain values so the memo holds. @internal */
type AnimatedDiscProps = {
	cx: number | undefined
	cy: number | undefined
	r: number
	paint: PlotPaint
	sized: boolean
	lit: boolean
	still: boolean
}

/**
 * One popped disc. Memoized on plain values and the series paint, so an
 * emphasis change renders only the discs that dim or light, not each disc.
 *
 * @internal
 */
const AnimatedDisc = memo(function AnimatedDisc({
	cx,
	cy,
	r,
	paint,
	sized,
	lit,
	still,
}: AnimatedDiscProps) {
	const entry = useChartMarkEntry()

	const disc = useRef<SVGCircleElement>(null)

	const { strokeWidth, fillOpacity, fill, className } = discProps(paint, sized)

	return (
		// Motion owns the opacity of the disc through the exit, so the recede class
		// sits on a wrapper, where the inline opacity of the disc composes over it.
		<g className={seriesGroupClass(!lit)}>
			<m.circle
				ref={disc}
				data-slot="chart-scatter-point"
				cx={cx}
				cy={cy}
				r={r}
				strokeWidth={strokeWidth}
				fillOpacity={fillOpacity}
				fill={fill}
				className={cn(className, entry === 'css' && k.entry.disc.pop)}
				initial={mountsAtRest(entry, still) ? false : DISC_HIDDEN}
				variants={{ exit: () => handOffExit(disc.current, DISC_EXIT) }}
				exit={still ? undefined : 'exit'}
				animate={DISC_SHOWN}
				transition={DISC_POP}
			/>
		</g>
	)
})
