'use client'

import { AnimatePresence } from 'motion/react'
import { memo, useId, useMemo } from 'react'
import { cn } from '../../../../core/cn'
import { usePrefersReducedMotion } from '../../../../hooks/use-prefers-reduced-motion'
import * as m from '../../../../primitives/motion/motion-elements'
import { k } from '../../../../recipes/kata/chart'
import { rangeKeys } from '../../../../utilities/range-keys'
import type { ChartPaint } from '../chart-color/paint'
import { fillClass, inkClass, labelInk, paintSlot, rawColor } from '../chart-color/paint'
import type { BarMark, BarValueLabel } from '../chart-geometry/bar'
import { BAR_GROW, BAR_SHRINK, barGrow, barGrowDelay, cellReveal, cellSteps } from '../chart-motion'
import type { ChartOrientation } from '../chart-orientation'
import { TrackTile, textureClass, textureStyle } from '../chart-pattern-defs'
import { seriesGroupClass } from '../chart-series'
import { ChartLabelText } from '../chart-value-labels'
import { useChartMarkEmphasis, useChartMarkLit } from '../context'
import type { ChartMarkEntry } from '../use-chart-entry'
import { mountsAtRest, useChartMarkEntry } from '../use-chart-entry'
import type { ChartTexture } from '../use-chart-texture'

/** Props for {@link ChartBarMarks}. @internal */
export type ChartBarMarksProps = {
	/** Series-major marks; `null` entries are omitted bars. */
	marks: (BarMark | null)[][]
	/** Grow the bars through motion; off, they are plain SVG. */
	animate: boolean
	/** Paint per series, indexed like `marks`. */
	paints: ChartPaint[]
	/** Each series' own index (`meta.index`), aligned to `marks`: the identity the mark emphasis keys on. */
	indices: number[]
	/** The texture of the chart, which gives the tile of each series. */
	texture?: ChartTexture
	/**
	 * Which way the bars grow, for the mount animation's axis and origin.
	 * @defaultValue 'vertical'
	 */
	orientation?: ChartOrientation
	/**
	 * The series toggled off, by their own index. The animated bars draw none of
	 * them, so a series that the layout still holds plays its exit. The plain
	 * bars ignore it.
	 */
	hidden?: ReadonlySet<number>
	/**
	 * Fires with the series of the layer ({@link ChartBarMarksProps.indices})
	 * when the exit of each hidden series has played. The plain bars play no
	 * exit and never call it.
	 */
	onExitComplete?: (series: readonly number[]) => void
}

/**
 * The bars of a chart: {@link AnimatedChartBarMarks} under `animate`, else
 * {@link PlainChartBarMarks}.
 *
 * @internal
 */
export function ChartBarMarks(props: ChartBarMarksProps) {
	return props.animate ? <AnimatedChartBarMarks {...props} /> : <PlainChartBarMarks {...props} />
}

/** One bar's classes: series fill, its texture tile, and the emphasis dim. @internal */
export function barClass(
	paint: ChartPaint | undefined,
	dim: boolean,
	active: boolean,
	fill: string | undefined,
): string {
	return cn(paint && fillClass(paint), seriesGroupClass(dim), textureClass(active, fill))
}

/**
 * The plain-SVG bars: each series drawn as a single `<path>` of every bar,
 * rather than a path apiece. Each bar is a one-end-rounded subfigure. A dense
 * grouped chart is therefore one DOM node per series and one paint. Bars are
 * opaque and never overlap, so the concatenation reads identically to separate
 * paths.
 *
 * Isolation stays per-datum without re-drawing the series. A pointed bar, a
 * legend hover, or a held category selection can leave some bars of a series
 * unlit. The whole series path then dims, and the lit bars re-draw over it as one
 * overlay path, not a rebuild. The series paths are
 * memoized on `marks`, so an emphasis change rebuilds only the overlay. Such a
 * change re-runs this component through the emphasis context, never the chart
 * body.
 *
 * @internal
 */
function PlainChartBarMarks({ marks, paints, indices, texture }: ChartBarMarksProps) {
	const { marks: emphasized, lit } = useChartMarkEmphasis()

	// A pointed bar isolates one datum, so its series lifts even when that bar is
	// the only one: the path dims and the bar re-draws over it.
	const isolating = emphasized?.some((mark) => mark.datum !== null) ?? false

	// Stable across emphasis changes: the chart body holds `marks` steady while
	// the pointer moves, so a crossing never rebuilds these strings.
	const paths = useMemo(
		() =>
			marks.map((row) =>
				row
					.filter((bar) => bar !== null)
					.map((bar) => bar.d)
					.join(' '),
			),
		[marks],
	)

	return marks.map((row, seriesIndex) => {
		const paint = paints[seriesIndex]

		const series = indices[seriesIndex] ?? seriesIndex

		const { dimmed, overlay } = litOverlay(row, (datum) => lit(series, datum), isolating)

		return (
			<ChartBarSeries
				key={series}
				d={paths[seriesIndex] ?? ''}
				overlay={overlay}
				dimmed={dimmed}
				paint={paint}
				tile={paint && texture?.fillFor(paintSlot(paint))}
				textureActive={texture?.active ?? false}
			/>
		)
	})
}

/** Props for {@link ChartBarSeries}. @internal */
type ChartBarSeriesProps = {
	/** Every bar of the series, as one path. */
	d: string
	/** The lit bars that draw over the receded series, as one path, or `null`. */
	overlay: string | null
	/** Whether the series path recedes. */
	dimmed: boolean
	paint: ChartPaint | undefined
	/** The texture tile fill URL, if any. */
	tile: string | undefined
	textureActive: boolean
}

/**
 * One series of plain-SVG bars: the series path and the spot of its lit bars.
 * The spot draws the lit bars again at full strength over the receded series,
 * and only while the series recedes. @internal
 */
function ChartBarSeries({ d, overlay, dimmed, paint, tile, textureActive }: ChartBarSeriesProps) {
	const spot = dimmed ? overlay : null

	return (
		<g data-slot="chart-bar-series">
			<path
				data-slot="chart-bar"
				d={d}
				fill={paint && rawColor(paint)}
				style={textureStyle(tile)}
				className={barClass(paint, dimmed, textureActive, tile)}
			/>

			{spot && (
				<path
					data-slot="chart-bar-spot"
					d={spot}
					fill={paint && rawColor(paint)}
					style={textureStyle(tile)}
					className={barClass(paint, false, textureActive, tile)}
				/>
			)}
		</g>
	)
}

/**
 * How one series of bars paints under an emphasis. When each bar is lit and
 * nothing isolates a datum, the series path stands alone. Otherwise the series
 * path dims, and the lit bars join into one overlay path over it, or no overlay
 * when none is lit.
 *
 * @param isolating - Whether the emphasis isolates one datum, such as a pointed
 * bar. The lift then draws even when each bar of the series is lit.
 * @internal
 */
export function litOverlay(
	row: readonly ({ d: string } | null)[],
	isLit: (datum: number) => boolean,
	isolating = false,
): { dimmed: boolean; overlay: string | null } {
	const lit: string[] = []

	let unlit = false

	row.forEach((bar, datum) => {
		if (bar === null) return

		if (isLit(datum)) lit.push(bar.d)
		else unlit = true
	})

	if (!unlit && !isolating) return { dimmed: false, overlay: null }

	return { dimmed: true, overlay: lit.length > 0 ? lit.join(' ') : null }
}

/** Props for {@link AnimatedBar}: one bar, in plain values so the memo holds. @internal */
type AnimatedBarProps = {
	/** The own index of the series (`meta.index`), the identity that the emphasis keys on. */
	series: number
	/** The index of the bar in its series. */
	datum: number
	paint: ChartPaint | undefined
	textureActive: boolean
	d: string
	positive: boolean
	/** The lit cells of a cell bar, which reveals through a clip in whole cells. A plain bar has none. */
	cells: number | undefined
	orientation: ChartOrientation
	/** The grow delay of the bar in its series, in seconds ({@link barGrowDelay}). */
	delay: number
	/** The texture tile fill URL, if any. */
	tile: string | undefined
	/**
	 * Mount the bar at rest, and remove it with no exit: the reader asks for
	 * reduced motion, or the render is on the server or is the hydration render.
	 */
	still: boolean
	/** How the bar enters when it mounts. */
	entry: ChartMarkEntry
}

/**
 * The CSS entry of a first bar ({@link ChartMarkEntry}): the grow of a plain bar,
 * or the clip of a cell bar, from its baseline end, with the stagger of its
 * series. A cell bar opens in whole cells.
 *
 * @internal
 */
function barEntry(
	orientation: ChartOrientation,
	positive: boolean,
	cells: number | undefined,
	delay: number,
) {
	const style = { transitionDelay: `${delay}s` }

	if (cells !== undefined) {
		const { transition, from } = k.entry.cellGrow

		const vertical = positive ? from.up : from.down

		const horizontal = positive ? from.right : from.left

		return {
			className: cn(transition, orientation === 'vertical' ? vertical : horizontal),
			style: { ...style, transitionTimingFunction: `steps(${Math.max(1, cells)}, jump-start)` },
		}
	}

	const { transition, from } = k.entry.barGrow

	return { className: cn(transition, from[orientation], barOrigin(orientation, positive)), style }
}

/** The baseline end of a bar, which its grow scales from. @internal */
function barOrigin(orientation: ChartOrientation, positive: boolean): string {
	if (orientation === 'vertical') return positive ? 'origin-bottom' : 'origin-top'

	// biome-ignore lint/plugin/no-physical-side: the drawing keeps its physical axis, so a bar grows from its physical baseline end
	return positive ? 'origin-left' : 'origin-right'
}

/**
 * One grown bar. It reads its own lit state ({@link useChartMarkLit}), so the
 * layer above it reads no emphasis, and an emphasis change renders only the
 * bars that dim or light up. The path element is a memo on the dim class and
 * the plain values.
 *
 * @internal
 */
const AnimatedBar = memo(function AnimatedBar({
	series,
	datum,
	paint,
	textureActive,
	d,
	positive,
	cells,
	orientation,
	delay,
	tile,
	still,
	entry,
}: AnimatedBarProps) {
	const dim = !useChartMarkLit(series, datum)

	return useMemo(() => {
		// A scale would squash each cell, so a cell bar opens a clip in whole cells.
		const grow =
			cells === undefined
				? barGrow(orientation, positive)
				: { ...cellReveal(orientation, positive), style: {} }

		const steps = cells === undefined ? undefined : { ease: cellSteps(cells) }

		const cssEntry = entry === 'css' ? barEntry(orientation, positive, cells, delay) : null

		return (
			<m.path
				data-slot="chart-bar"
				d={d}
				fill={paint && rawColor(paint)}
				className={cn(barClass(paint, dim, textureActive, tile), cssEntry?.className)}
				// A first bar mounts at rest: the server cannot read the preference, and
				// a bar at its zero scale is invisible until the motion features load.
				// The CSS of its entry window grows it.
				initial={mountsAtRest(entry, still) ? false : grow.initial}
				animate={grow.animate}
				// The bar shrinks back to the same baseline end it grew from (the
				// reveal in reverse) when a data change swaps the marks generation, or a
				// toggle hides its series.
				exit={still ? undefined : { ...grow.initial, transition: { ...BAR_SHRINK, ...steps } }}
				style={{ ...grow.style, ...textureStyle(tile), ...cssEntry?.style }}
				transition={{ ...BAR_GROW, ...steps, delay }}
			/>
		)
	}, [d, paint, dim, textureActive, tile, still, entry, orientation, positive, cells, delay])
})

/**
 * The Framer Motion bars, growing from the baseline along the value axis in
 * sequence. They shrink back to it on a data change, and the bars of a series
 * shrink back when a toggle hides it.
 *
 * The layer is a memo and reads no emphasis: each {@link AnimatedBar} reads
 * it. A render of the chart body that keeps the marks therefore renders no
 * bar and no presence. Each series is its own presence
 * ({@link AnimatedBarSeries}), so a legend toggle renders the presences of the
 * toggled series only.
 *
 * @internal
 */
const AnimatedChartBarMarks = memo(function AnimatedChartBarMarks({
	marks,
	paints,
	indices,
	texture,
	orientation = 'vertical',
	hidden,
	onExitComplete,
}: ChartBarMarksProps) {
	const still = usePrefersReducedMotion()

	const entry = useChartMarkEntry()

	// Each series is its own presence, so a hidden series plays its exit while
	// the rest stay, and a toggle renders the presence of that series only.
	// `propagate` passes the exit of a data change, or of a hidden series, on to
	// each bar. Keyed on the series, not the draw slot: a legend toggle then
	// leaves each shown series on its own nodes, so no other series replays the
	// grow. The presence fires its exit complete when the last bar of each
	// hidden series has shrunk.
	return (
		<AnimatePresence
			propagate
			presenceAffectsLayout={false}
			onExitComplete={onExitComplete && (() => onExitComplete(indices))}
		>
			{marks.map((row, seriesIndex) => {
				const series = indices[seriesIndex] ?? seriesIndex

				if (hidden?.has(series)) return null

				const paint = paints[seriesIndex]

				return (
					<AnimatedBarSeries
						key={`bar-${series}`}
						row={row}
						series={series}
						paint={paint}
						tile={paint && texture?.fillFor(paintSlot(paint))}
						textureActive={texture?.active ?? false}
						orientation={orientation}
						still={still}
						entry={entry}
					/>
				)
			})}
		</AnimatePresence>
	)
})

/** Props for {@link AnimatedBarSeries}: one series of bars, in values that the layer holds steady. @internal */
type AnimatedBarSeriesProps = {
	/** The marks of the series; `null` entries are omitted bars. */
	row: (BarMark | null)[]
	/** The own index of the series (`meta.index`). */
	series: number
	paint: ChartPaint | undefined
	/** The texture tile fill URL, if any. */
	tile: string | undefined
	textureActive: boolean
	orientation: ChartOrientation
	still: boolean
	entry: ChartMarkEntry
}

/**
 * One series of animated bars, each bar its own presence. A memo, so a toggle
 * of another series renders none of its bars and none of their presences. No
 * bar animates its layout, so the presence keeps one context value, and a
 * memoized bar does not render again with it.
 *
 * @internal
 */
const AnimatedBarSeries = memo(function AnimatedBarSeries({
	row,
	series,
	paint,
	tile,
	textureActive,
	orientation,
	still,
	entry,
}: AnimatedBarSeriesProps) {
	return (
		<AnimatePresence propagate presenceAffectsLayout={false}>
			{rangeKeys(row.length, `bar-${series}`).map((key, index) => {
				const mark = row[index]

				if (!mark) return null

				return (
					<AnimatedBar
						key={key}
						series={series}
						datum={index}
						paint={paint}
						textureActive={textureActive}
						d={mark.d}
						positive={mark.positive}
						cells={mark.cells}
						orientation={orientation}
						delay={barGrowDelay(index, row.length)}
						tile={tile}
						still={still}
						entry={entry}
					/>
				)
			})}
		</AnimatePresence>
	)
})

/**
 * The hatched track behind the bars (the `track` prop of BarChart): one path of
 * every track (`barTracks`), filled with the track tile. It takes no
 * pointer and no emphasis, and it does not animate.
 *
 * @internal
 */
export function ChartBarTrack({ d }: { d: string }) {
	const id = `chart-track-${useId()}`

	if (!d) return null

	return (
		<g data-slot="chart-bar-track" pointerEvents="none" className={k.barTrack.area}>
			<defs>
				<TrackTile id={id} />
			</defs>

			<path d={d} fill={`url(#${id})`} />
		</g>
	)
}

/**
 * The track of cell bars (`cells` with `track` of BarChart): one path of each
 * cell of the domain (`cellTracks`), in a flat neutral fill. The lit cells draw
 * over it, so it shows as the empty cells. It takes no pointer and no emphasis, and
 * it does not animate. Unlike the hatched track, it shows under forced colors,
 * with an edge of its own.
 *
 * @internal
 */
export function ChartBarCellTrack({ d }: { d: string }) {
	if (!d) return null

	return (
		<g data-slot="chart-bar-track" pointerEvents="none">
			<path d={d} strokeWidth={1} className={cn(k.barTrack.cell)} />
		</g>
	)
}

/** Props for {@link ChartBarValueLabels}. @internal */
type ChartBarValueLabelsProps = {
	labels: readonly BarValueLabel[]
	/** Whether the labels sit past the ends of their bars, on the surface, not inside. */
	outside: boolean
	/** Paint per series, indexed like the `series` of each label. */
	paints: readonly ChartPaint[]
	/** The own index of each series, indexed like the `series` of each label: the key of its emphasis. */
	indices: readonly number[]
	animate: boolean
}

/**
 * The ink of a bar value label. Inside its bar, it is the label ink of the
 * series on its fill. Under forced colors each bar fills with a hatched tile on
 * `Canvas`, so the label fills in `CanvasText` with a halo in `Canvas`
 * (`k.segment`). Outside its bar, it is the ink of the series on the surface,
 * with a halo in the surface fill, as a point value label is (`k.mark.label`).
 *
 * @internal
 */
export function barLabelInk(
	paint: ChartPaint | undefined,
	outside: boolean,
): { className: string; fill?: string } {
	if (outside) {
		return {
			className: cn(k.mark.label, paint && inkClass(paint)),
			fill: paint && rawColor(paint),
		}
	}

	const ink = paint ? labelInk(paint) : {}

	return { className: cn(k.mark.face, ink.className, k.segment), fill: ink.fill }
}

/**
 * The value labels of the bars (`labels.values` of BarChart), inside the bars
 * or past their ends ({@link barLabelInk}). They draw in the marks layer, so
 * they recede and replay with the bars, and they take no pointer. A label off
 * the mark emphasis (a pointed bar, a legend hover, or a held selection)
 * recedes as its bar does. Under `animate`, a label fades in after its bar
 * grows. A reduced-motion preference draws it at rest.
 *
 * @internal
 */
export function ChartBarValueLabels({
	labels,
	outside,
	paints,
	indices,
	animate,
}: ChartBarValueLabelsProps) {
	// The server cannot read the preference, so it renders the labels at rest.
	const still = usePrefersReducedMotion()

	const { lit } = useChartMarkEmphasis()

	if (labels.length === 0) return null

	return (
		<g data-slot="chart-bar-labels" pointerEvents="none">
			{labels.map((label) => {
				const ink = barLabelInk(paints[label.series], outside)

				return (
					<ChartLabelText
						key={`${label.series}:${label.datum}`}
						data-slot="chart-bar-label"
						x={label.x}
						y={label.y}
						textAnchor="middle"
						dominantBaseline="central"
						fill={ink.fill}
						// A label recedes with its bar.
						className={cn(
							ink.className,
							seriesGroupClass(!lit(indices[label.series] ?? label.series, label.datum)),
						)}
						animate={animate}
						still={still}
					>
						{label.text}
					</ChartLabelText>
				)
			})}
		</g>
	)
}
