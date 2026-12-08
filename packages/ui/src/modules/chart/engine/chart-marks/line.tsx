'use client'

import { AnimatePresence } from 'motion/react'
import { memo, useId, useRef } from 'react'
import { cn } from '../../../../core/cn'
import { usePrefersReducedMotion } from '../../../../hooks/use-prefers-reduced-motion'
import { useStrokeDraw } from '../../../../hooks/use-stroke-draw'
import * as m from '../../../../primitives/motion/motion-elements'
import { k } from '../../../../recipes/kata/chart'
import { rangeKeys } from '../../../../utilities/range-keys'
import type { ChartPaint } from '../chart-color/paint'
import { fillClass, paintSlot, rawColor, strokeClass } from '../chart-color/paint'
import {
	AREA_FILL_OPACITY,
	LINE_STROKE_WIDTH,
	MARKER_RADIUS,
	MARKER_RING_WIDTH,
	REFERENCE_DASH,
} from '../chart-constants'
import type { ChartLineSeries } from '../chart-geometry/line'
import {
	AREA_FADE,
	AREA_UNFADE,
	LINE_DRAW,
	LINE_UNDRAW,
	POINT_POP,
	POINT_UNPOP,
} from '../chart-motion'
import type { PlotRect } from '../chart-orientation'
import { textureClass, textureStyle } from '../chart-pattern-defs'
import { seriesGroupClass } from '../chart-series'
import { useChartMarkEmphasis } from '../context'
import type { ChartMarkEntry } from '../use-chart-entry'
import { handOffExit, mountsAtRest, useChartMarkEntry } from '../use-chart-entry'
import type { ChartTexture } from '../use-chart-texture'

/** Props for {@link ChartLineMarks}. @internal */
export type ChartLineMarksProps = {
	list: ChartLineSeries[]
	/** Reveal the marks through motion; off, they are plain SVG. */
	animate: boolean
	/** Render the area washes under the lines. */
	fill: boolean
	/** Stroke the markers with a surface outline: set only where dots cross opaque marks (the combo bars); soft fills read cleaner without it. */
	stroke?: boolean
	/** The texture of the chart, which gives the tile of each wash. A line with no wash takes none. */
	texture?: ChartTexture
	/** The plot rect, sizing the wipe clip an animated dashed line reveals under. */
	plot?: PlotRect
	/**
	 * The series toggled off. The animated lines draw none of them, so a series
	 * that the layout still holds plays its exit. The plain lines ignore it.
	 */
	hidden?: ReadonlySet<number>
	/**
	 * Fires with the series of the layer (the index of each entry of `list`)
	 * when the exit of each hidden series has played. The plain lines play no
	 * exit and never call it.
	 */
	onExitComplete?: (series: readonly number[]) => void
}

/** The marker dot's classes: series fill, gaining a stroke in the surface color only where a dot crosses opaque marks. @internal */
export function markerClass(paint: ChartPaint, stroke: boolean): string {
	return cn(fillClass(paint), stroke && k.mark.stroke)
}

/** A line segment's shared presentation, dashed for a dashed series. @internal */
function segmentProps(paint: ChartPaint, dashed: boolean | undefined) {
	return {
		fill: 'none',
		stroke: rawColor(paint),
		strokeWidth: LINE_STROKE_WIDTH,
		strokeLinecap: 'round',
		strokeLinejoin: 'round',
		// The reference-line dash, so a dashed data line and a dashed rule read as one idiom.
		strokeDasharray: dashed ? REFERENCE_DASH : undefined,
		className: cn(strokeClass(paint)),
	} as const
}

/** The presentation of an area wash: the series fill at the wash opacity, and its texture tile. @internal */
function areaProps(paint: ChartPaint, textureActive: boolean, patternFill: string | undefined) {
	return {
		stroke: 'none',
		fill: rawColor(paint),
		fillOpacity: AREA_FILL_OPACITY,
		style: textureStyle(patternFill),
		className: cn(fillClass(paint), textureClass(textureActive, patternFill)),
	} as const
}

/** The fade of an area wash, held at module scope so each render reuses it. @internal */
const AREA_HIDDEN = { opacity: 0 }

/** @internal */
const AREA_SHOWN = { opacity: 1 }

/** @internal */
const AREA_EXIT = { opacity: 0, transition: AREA_UNFADE }

/** How far a stroke paints past its path: its half-width, and its round cap. @internal */
const WIPE_REACH = LINE_STROKE_WIDTH / 2

/** The draw of a solid stroke along its own length, from the zero length that {@link useStrokeDraw} mounts at. @internal */
const LINE_SHOWN = { pathLength: 1 }

/**
 * The stroke un-draws along its own length (the draw-on reversed) when a data
 * change swaps the marks generation.
 *
 * @internal
 */
const LINE_EXIT = { pathLength: 0, transition: LINE_UNDRAW }

/**
 * A dashed stroke fades out as a solid one un-draws. One wipe clip reveals each
 * dashed series, so the clip cannot take one series out alone.
 *
 * @internal
 */
const DASH_EXIT = { opacity: 0, transition: LINE_UNDRAW }

/** The pop of a point marker. @internal */
const POINT_HIDDEN = { r: 0, opacity: 0 }

/**
 * The shown point. It names `scale` too: an exit that takes the CSS pop holds
 * its scale ({@link handOffExit}), so a point that shows again in its exit
 * grows back to full size.
 *
 * @internal
 */
const POINT_SHOWN = { r: MARKER_RADIUS, opacity: 1, scale: 1 }

/** @internal */
const POINT_EXIT = { r: 0, opacity: 0, transition: POINT_UNPOP }

/** The options that each series body of one marks layer shares. @internal */
type LineBodyOptions = {
	/** Render the area washes under the lines. */
	fill: boolean
	/** Stroke the markers with a surface outline. */
	stroke: boolean
	/** Whether the `texture` prop is on. */
	textureActive: boolean
	/** Reveal the marks through motion; off, they are plain SVG. */
	animated: boolean
	/**
	 * Mount the marks at rest, and remove them with no exit: the reader asks for
	 * reduced motion, or the render is on the server or is the hydration render.
	 * The draw (`pathLength`), the pop (`r`), and the wash fade are no transform,
	 * so the reduced-motion config of motion does not skip them.
	 */
	still: boolean
	/** How the marks enter when they mount. */
	entry: ChartMarkEntry
}

/** Props for {@link LineSegment}. @internal */
type LineSegmentProps = Pick<LineBodyOptions, 'animated' | 'still' | 'entry'> & {
	d: string | undefined
	paint: ChartPaint
	dashed: boolean | undefined
	/** The wipe clip that an animated dashed line reveals under. */
	clip: string | undefined
}

/**
 * One run of a series' stroke. An animated solid stroke draws itself along its
 * own length. An animated dashed stroke holds its pattern and reveals under the
 * wipe clip.
 *
 * @internal
 */
function LineSegment({ d, paint, dashed, clip, animated, still, entry }: LineSegmentProps) {
	if (animated && !dashed) return <LineDraw d={d} paint={paint} still={still} entry={entry} />

	if (animated) {
		return (
			<m.path
				data-slot="chart-line"
				d={d}
				clipPath={clip}
				{...segmentProps(paint, true)}
				exit={still ? undefined : DASH_EXIT}
			/>
		)
	}

	return <path data-slot="chart-line" d={d} clipPath={clip} {...segmentProps(paint, dashed)} />
}

/**
 * The animated solid stroke of {@link LineSegment}. It draws itself along its
 * own length, and paints nothing at zero length ({@link useStrokeDraw}). Thus
 * the last frame of its un-draw puts no dot at either end.
 *
 * @internal
 */
function LineDraw({
	d,
	paint,
	still,
	entry,
}: Pick<LineSegmentProps, 'd' | 'paint' | 'still' | 'entry'>) {
	// A first stroke mounts whole, and the CSS of its entry window draws it.
	const style = useStrokeDraw(mountsAtRest(entry, still))

	const stroke = useRef<SVGPathElement>(null)

	const segment = segmentProps(paint, false)

	return (
		<m.path
			ref={stroke}
			data-slot="chart-line"
			d={d}
			{...segment}
			className={cn(segment.className, entry === 'css' && k.entry.lineDraw)}
			style={style}
			animate={LINE_SHOWN}
			variants={{ exit: () => handOffExit(stroke.current, LINE_EXIT) }}
			exit={still ? undefined : 'exit'}
			transition={LINE_DRAW}
		/>
	)
}

/** Props for {@link LineSeriesBody}: one series, in plain values so the memo holds. @internal */
type LineSeriesBodyProps = LineBodyOptions &
	Pick<ChartLineSeries, 'label' | 'paint' | 'geometry' | 'markers' | 'dashed'> & {
		/** The texture tile fill URL, if any. */
		patternFill: string | undefined
		/** The wipe clip that an animated dashed line reveals under. */
		clip: string | undefined
	}

/**
 * The washes, strokes, and markers of one series. Memoized on plain values, so
 * an emphasis change renders only the group class around it, not each mark of
 * the chart. A dashed stroke holds its pattern and reveals under the wipe clip;
 * a solid one draws itself along its own length.
 *
 * @internal
 */
const LineSeriesBody = memo(function LineSeriesBody({
	label,
	paint,
	geometry,
	markers,
	dashed,
	patternFill,
	clip,
	fill,
	stroke,
	textureActive,
	animated,
	still,
	entry,
}: LineSeriesBodyProps) {
	// A first mark mounts at rest, and the CSS of its entry window enters it.
	const atRest = mountsAtRest(entry, still)

	const css = entry === 'css'

	// The element of each wash and marker, which its exit reads (`handOffExit`).
	const nodes = useRef(new Map<string, SVGElement>())

	const node = (key: string) => (element: SVGElement | null) => {
		if (element) nodes.current.set(key, element)
		else nodes.current.delete(key)
	}

	const points = markers ? geometry.points : geometry.isolated

	const color = rawColor(paint)

	const area = areaProps(paint, textureActive, patternFill)

	const dotClass = markerClass(paint, stroke)

	return (
		<>
			{fill &&
				rangeKeys(geometry.areas.length, `${label}-area`).map((key, index) =>
					animated ? (
						<m.path
							key={key}
							ref={node(key)}
							data-slot="chart-area"
							d={geometry.areas[index]}
							{...area}
							className={cn(area.className, css && k.entry.areaFade)}
							initial={atRest ? false : AREA_HIDDEN}
							animate={AREA_SHOWN}
							variants={{ exit: () => handOffExit(nodes.current.get(key), AREA_EXIT) }}
							exit={still ? undefined : 'exit'}
							transition={AREA_FADE}
						/>
					) : (
						<path key={key} data-slot="chart-area" d={geometry.areas[index]} {...area} />
					),
				)}

			{rangeKeys(geometry.segments.length, `${label}-seg`).map((key, index) => (
				<LineSegment
					key={key}
					d={geometry.segments[index]}
					paint={paint}
					dashed={dashed}
					clip={clip}
					animated={animated}
					still={still}
					entry={entry}
				/>
			))}

			{rangeKeys(points.length, `${label}-pt`).map((key, index) =>
				animated ? (
					<m.circle
						key={key}
						ref={node(key)}
						data-slot="chart-point"
						cx={points[index]?.x}
						cy={points[index]?.y}
						// Motion writes no attribute for an `animate` target that `initial={false}`
						// starts at, so the dot at rest takes its radius here.
						r={MARKER_RADIUS}
						fill={color}
						strokeWidth={MARKER_RING_WIDTH}
						className={cn(dotClass, css && k.entry.pointPop)}
						initial={atRest ? false : POINT_HIDDEN}
						animate={POINT_SHOWN}
						variants={{ exit: () => handOffExit(nodes.current.get(key), POINT_EXIT) }}
						exit={still ? undefined : 'exit'}
						transition={POINT_POP}
					/>
				) : (
					<circle
						key={key}
						data-slot="chart-point"
						cx={points[index]?.x}
						cy={points[index]?.y}
						r={MARKER_RADIUS}
						fill={color}
						strokeWidth={MARKER_RING_WIDTH}
						className={dotClass}
					/>
				),
			)}
		</>
	)
})

/**
 * One group for each series: the emphasis class on the group, and the memoized
 * body inside it. Only the group reads the emphasis. A series in `hidden` takes
 * no group. @internal
 */
function lineSeriesGroups(
	list: ChartLineSeries[],
	lit: (series: number) => boolean,
	texture: ChartTexture | undefined,
	options: LineBodyOptions,
	clip?: string,
	hidden?: ReadonlySet<number>,
) {
	return list.map(({ index, label, paint, geometry, markers, dashed }) =>
		hidden?.has(index) ? null : (
			<g key={index} data-slot="chart-line-series" className={seriesGroupClass(!lit(index))}>
				<LineSeriesBody
					label={label}
					paint={paint}
					geometry={geometry}
					markers={markers}
					dashed={dashed}
					patternFill={texture?.fillFor(paintSlot(paint))}
					clip={dashed ? clip : undefined}
					{...options}
				/>
			</g>
		),
	)
}

/**
 * The lines of a chart, with their washes and their markers. Under `animate`,
 * each segment draws itself, and the washes and the dots follow. A toggle that
 * hides a series runs that series' reveal in reverse: the stroke un-draws, a
 * dashed stroke fades, and the wash and the dots fade out. A data change does
 * the same for each series, through the marks generation. Off `animate`, the
 * lines are plain SVG, with no motion runtime work.
 *
 * @internal
 */
export function ChartLineMarks({
	list,
	animate,
	fill,
	stroke = false,
	texture,
	plot,
	hidden,
	onExitComplete,
}: ChartLineMarksProps) {
	const { lit } = useChartMarkEmphasis()

	const still = usePrefersReducedMotion()

	const entry = useChartMarkEntry()

	// A dashed line can't ride the `pathLength` draw: motion reveals a stroke by
	// driving its `strokeDasharray`, which would overwrite the dash and settle
	// solid. So a dashed series holds its dash static and reveals under a clip
	// that wipes across the band axis: the reference rule's transform-reveal
	// trick, one draw-on beat with the solid lines' stroke.
	const wipeId = `chart-line-wipe-${useId()}`

	const options = {
		fill,
		stroke,
		textureActive: texture?.active ?? false,
		animated: animate,
		still: animate && still,
		entry,
	}

	if (!animate) return lineSeriesGroups(list, lit, texture, options)

	const wipe = plot && list.some((series) => series.dashed)

	return (
		<>
			{wipe && (
				<defs>
					<clipPath id={wipeId} data-slot="chart-line-wipe">
						{/* The clip stays on after the wipe, so it holds the plot and the reach
						    of the stroke past it. A line at the ceiling or the floor keeps its
						    whole stroke. */}
						<m.rect
							x={plot.x - WIPE_REACH}
							y={plot.y - WIPE_REACH}
							width={plot.width + 2 * WIPE_REACH}
							height={plot.height + 2 * WIPE_REACH}
							style={{ originX: 0 }}
							className={cn(entry === 'css' && k.entry.lineWipe)}
							// The server renders the wipe open, or the dashed line is clipped away
							// until the motion features load. The CSS of the entry window opens a
							// first wipe.
							initial={mountsAtRest(entry, still) ? false : { scaleX: 0 }}
							animate={{ scaleX: 1 }}
							exit={{ scaleX: 0, transition: LINE_UNDRAW }}
							transition={LINE_DRAW}
						/>
					</clipPath>
				</defs>
			)}

			{/* Each series is its own presence, so a hidden one plays its exit while the
			    rest stay. `propagate` passes the exit of a data change through. No
			    mark animates its layout, so the presence keeps one context value, and
			    a memoized series does not render again with it. The presence fires its
			    exit complete when the last mark of each hidden series has left. */}
			<AnimatePresence
				propagate
				presenceAffectsLayout={false}
				onExitComplete={
					onExitComplete && (() => onExitComplete(list.map((series) => series.index)))
				}
			>
				{lineSeriesGroups(
					list,
					lit,
					texture,
					options,
					wipe ? `url(#${wipeId})` : undefined,
					hidden,
				)}
			</AnimatePresence>
		</>
	)
}
