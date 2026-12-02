'use client'

import { type CSSProperties, Fragment, type ReactNode, useId } from 'react'
import { cn } from '../../../../core/cn'
import { k } from '../../../../recipes/kata/chart'
import { rangeKeys } from '../../../../utilities/range-keys'
import type { PrepaintShape } from '../chart-cartesian/prepaint'
import { type ChartPaint, paintSlot, rawColor } from '../chart-color/paint'
import { BAR_END_RADIUS, MARKER_RADIUS, MARKER_RING_WIDTH } from '../chart-constants'
import { barClass } from '../chart-marks/bar'
import { areaProps, markerClass, segmentProps } from '../chart-marks/line'
import { textureStyle } from '../chart-pattern-defs'
import {
	cssLength,
	type DrawingLength,
	type FittedPart,
	type PrepaintStep,
	scaleLength,
	sumLengths,
} from '../chart-prepaint'
import { seriesGroupClass } from '../chart-series'
import { useChartMarkEmphasis } from '../context'
import type { ChartTexture } from '../use-chart-texture'

/** One fitted shape of the prepaint scene. @internal */
type FittedShape = FittedPart<PrepaintShape>

/** The name of the query container of the prepaint: the drawing box. @internal */
const CONTAINER = 'chart-prepaint'

/** What the prepaint reads to paint the marks of a series. @internal */
export type ChartPrepaintSeries = {
	/** The paint of each series, by its own index. */
	paints: ReadonlyMap<number, ChartPaint>
	/** The series whose stroke dashes, by their own index. */
	dashed: ReadonlySet<number>
	texture: ChartTexture
}

/** Props for {@link ChartPrepaint}. @internal */
type ChartPrepaintProps = {
	steps: PrepaintStep<PrepaintShape>[]
	series: ChartPrepaintSeries
}

/**
 * The style that shows one step of each prepaint: a step shows from its first
 * width to the first width of the next step. The measured width is rounded to
 * whole px, so each query starts half a pixel early, and the query and the
 * measure take the same step. A rule selects only the steps of its own
 * prepaint, so two charts do not share a rule.
 *
 * @internal
 */
function stepRules(id: string, steps: readonly { from: number }[]): string {
	return steps
		.map((step, index) => {
			const next = steps[index + 1]

			const range = [
				index > 0 && `(width >= ${step.from - 0.5}px)`,
				next && `(width < ${next.from - 0.5}px)`,
			].filter(Boolean)

			const selector = `[data-prepaint="${id}"][data-prepaint-step="${index}"]`

			return range.length > 0
				? `@container ${CONTAINER} ${range.join(' and ')}{${selector}{display:block}}`
				: `${selector}{display:block}`
		})
		.join('')
}

/**
 * An SVG of its own on a box of the drawing, over the full-box SVG of the
 * step. A transform places it, as `left` and `top` would snap its box to a
 * whole pixel, and the measured drawing does not snap.
 *
 * @internal
 */
function PlacedBox({
	x,
	y,
	width,
	height,
	viewBox,
	children,
}: {
	x: DrawingLength
	y: DrawingLength
	width: DrawingLength
	height: DrawingLength
	viewBox?: string
	children: ReactNode
}) {
	return (
		<svg
			aria-hidden="true"
			viewBox={viewBox}
			preserveAspectRatio={viewBox ? 'none' : undefined}
			// biome-ignore lint/plugin/no-physical-side: the drawing keeps its physical axis, so the box starts at the left edge of the plot
			className="absolute left-0 top-0 overflow-visible"
			style={{
				width: cssLength(width),
				height: cssLength(height),
				transform: `translate(${cssLength(x)}, ${cssLength(y)})`,
			}}
		>
			{children}
		</svg>
	)
}

/**
 * A hairline: a gridline, a divider, or the axis line. An SVG `line` takes no
 * CSS position, so the rule draws in an SVG of its own on its span, as the
 * measured line draws on that span.
 *
 * @internal
 */
function PrepaintRule({ shape }: { shape: Extract<FittedShape, { kind: 'rule' }> }) {
	const { x1, y1, x2, y2 } = shape.at

	const flat = y1.px === y2.px && y1.width === y2.width && y1.height === y2.height

	const span = flat ? sumLengths([1, x2], [-1, x1]) : sumLengths([1, y2], [-1, y1])

	// A box of 1 px across the rule, centered on it: Chromium paints nothing in
	// an SVG of no size, also with visible overflow.
	const across = { px: 1, width: 0, height: 0 }

	const half = { px: 0.5, width: 0, height: 0 }

	return (
		<PlacedBox
			x={flat ? x1 : sumLengths([1, x1], [-1, half])}
			y={flat ? sumLengths([1, y1], [-1, half]) : y1}
			width={flat ? span : across}
			height={flat ? across : span}
		>
			<line
				x1={flat ? 0 : 0.5}
				y1={flat ? 0.5 : 0}
				x2={flat ? '100%' : 0.5}
				y2={flat ? 0.5 : '100%'}
				strokeWidth={1}
				strokeDasharray={shape.role === 'divider' ? '3 3' : undefined}
				shapeRendering="crispEdges"
				className={cn(shape.role === 'axis' ? k.axis.line : k.grid)}
			/>
		</PlacedBox>
	)
}

/** An axis label or an axis title, placed by a transform. @internal */
function PrepaintText({ shape }: { shape: Extract<FittedShape, { kind: 'text' }> }) {
	const rotate = shape.rotate ? ` rotate(${shape.rotate}deg)` : ''

	return (
		<text
			textAnchor={shape.align.anchor}
			dominantBaseline={shape.align.baseline}
			style={{
				transform: `translate(${cssLength(shape.at.x)}, ${cssLength(shape.at.y)})${rotate}`,
			}}
			className={cn(shape.role === 'title' ? k.axis.title : k.tick)}
		>
			{shape.lines
				? rangeKeys(shape.lines.length, 'line').map((key, index) => (
						<tspan key={key} x={0} dy={index === 0 ? 0 : shape.leading}>
							{shape.lines?.[index]}
						</tspan>
					))
				: shape.text}
		</text>
	)
}

/**
 * One bar, in two `rect`s that take their geometry from CSS. The first rounds
 * each corner with `rx`, and the second squares the baseline end again: the
 * data end stays round, as on the measured bar. A clip would cut the overhang
 * of one `rect`, but a clip changes the antialiasing of the edges.
 *
 * @internal
 */
function PrepaintBar({
	shape,
	paint,
	lit,
	series,
}: {
	shape: Extract<FittedShape, { kind: 'bar' }>
	paint: ChartPaint | undefined
	lit: boolean
	series: ChartPrepaintSeries
}) {
	const { x: start, x1: end, top, bottom } = shape.at

	const length = sumLengths([1, bottom], [-1, top])

	const thickness = sumLengths([1, end], [-1, start])

	// The radius of the data end, as `endRadius` gives it to the measured bar.
	const r = `min(${BAR_END_RADIUS}px, ${cssLength(length)}, ${cssLength(scaleLength(thickness, 0.5))})`

	const tile = paint && series.texture.fillFor(paintSlot(paint))

	const x = cssLength(start)

	const width = cssLength(thickness)

	const round = { x, y: cssLength(top), width, height: cssLength(length), rx: r }

	const square = {
		x,
		y: shape.up ? `calc(${cssLength(bottom)} - ${r})` : cssLength(top),
		width,
		height: r,
	}

	return (
		<g
			data-slot="chart-bar"
			fill={paint && rawColor(paint)}
			style={textureStyle(tile)}
			className={barClass(paint, !lit, series.texture.active, tile)}
		>
			<rect style={round as CSSProperties} />
			<rect style={square as CSSProperties} />
		</g>
	)
}

/** The washes and strokes of one line series, in an SVG that scales them to their box. @internal */
function PrepaintLines({
	shape,
	paint,
	dimmed,
	series,
}: {
	shape: Extract<FittedShape, { kind: 'lines' }>
	paint: ChartPaint
	dimmed: boolean
	series: ChartPrepaintSeries
}) {
	const tile = series.texture.fillFor(paintSlot(paint))

	const stroke = segmentProps(paint, series.dashed.has(shape.series))

	const { areas, segments, viewBox } = shape.base

	return (
		<PlacedBox {...shape.at} viewBox={viewBox}>
			<g className={seriesGroupClass(dimmed)}>
				{rangeKeys(areas.length, 'area').map((key, index) => (
					<path
						key={key}
						data-slot="chart-area"
						d={areas[index]}
						{...areaProps(paint, series.texture.active, tile)}
					/>
				))}

				{rangeKeys(segments.length, 'segment').map((key, index) => (
					<path
						key={key}
						data-slot="chart-line"
						d={segments[index]}
						vectorEffect="non-scaling-stroke"
						{...stroke}
					/>
				))}
			</g>
		</PlacedBox>
	)
}

/** The run of plain shapes that one full-box SVG draws, or a placed box. @internal */
type Layer = { kind: 'plain'; shapes: FittedShape[] } | { kind: 'placed'; shape: FittedShape }

/**
 * Splits the scene into layers in order. A rule and a line series each draw in
 * an SVG of their own, and each run of other shapes shares one full-box SVG.
 *
 * @internal
 */
function sceneLayers(scene: readonly FittedShape[]): Layer[] {
	const layers: Layer[] = []

	for (const shape of scene) {
		if (shape.kind === 'rule' || shape.kind === 'lines') {
			layers.push({ kind: 'placed', shape })

			continue
		}

		const last = layers.at(-1)

		if (last?.kind === 'plain') last.shapes.push(shape)
		else layers.push({ kind: 'plain', shapes: [shape] })
	}

	return layers
}

/** The drawing of one step: its layers, in the order of the measured drawing. @internal */
function PrepaintScene({
	scene,
	series,
}: {
	scene: readonly FittedShape[]
	series: ChartPrepaintSeries
}) {
	const { lit } = useChartMarkEmphasis()

	const shapeNode = (shape: FittedShape): ReactNode => {
		switch (shape.kind) {
			case 'rule':
				return <PrepaintRule shape={shape} />
			case 'text':
				return <PrepaintText shape={shape} />
			case 'bar':
				return (
					<PrepaintBar
						shape={shape}
						paint={series.paints.get(shape.series)}
						lit={lit(shape.series, shape.datum)}
						series={series}
					/>
				)
			case 'lines': {
				const paint = series.paints.get(shape.series)

				return paint ? (
					<PrepaintLines shape={shape} paint={paint} dimmed={!lit(shape.series)} series={series} />
				) : null
			}
			case 'point': {
				const paint = series.paints.get(shape.series)

				return paint ? (
					<g className={seriesGroupClass(!lit(shape.series))}>
						<circle
							data-slot="chart-point"
							r={MARKER_RADIUS}
							fill={rawColor(paint)}
							strokeWidth={MARKER_RING_WIDTH}
							style={{ cx: cssLength(shape.at.cx), cy: cssLength(shape.at.cy) } as CSSProperties}
							className={markerClass(paint, shape.stroke)}
						/>
					</g>
				) : null
			}
		}
	}

	const layers = sceneLayers(scene)

	return rangeKeys(layers.length, 'layer').map((key, index) => {
		const layer = layers[index]

		if (!layer) return null

		if (layer.kind === 'placed') return <Fragment key={key}>{shapeNode(layer.shape)}</Fragment>

		return (
			<svg
				key={key}
				aria-hidden="true"
				// The drawing is physical, as the measured drawing is.
				direction="ltr"
				className="absolute inset-0 size-full overflow-visible"
			>
				{rangeKeys(layer.shapes.length, 'shape').map((shapeKey, at) => {
					const shape = layer.shapes[at]

					return shape && <Fragment key={shapeKey}>{shapeNode(shape)}</Fragment>
				})}
			</svg>
		)
	})
}

/**
 * The drawing of a cartesian chart before its box is measured: the server
 * render and the hydration render. Each step of the prepaint ({@link
 * prepaintSteps}) draws its fitted scene, and a container query on the drawing
 * box shows the step of its width. Each coordinate is px plus container units,
 * so the drawing sits where the measured drawing draws it, at each size in the
 * step.
 *
 * The prepaint draws the chrome and the marks at rest. Once the box is
 * measured, the frame draws its measured SVG in place of the prepaint.
 *
 * @internal
 */
export function ChartPrepaint({ steps, series }: ChartPrepaintProps) {
	const id = useId()

	return (
		<div
			data-slot="chart-prepaint"
			aria-hidden="true"
			className="absolute inset-0"
			style={{ containerType: 'size', containerName: CONTAINER }}
		>
			<style>{stepRules(id, steps)}</style>

			{/* The texture tiles, once, outside each step: a tile under `display: none`
			    paints nothing in some engines. */}
			{series.texture.defs && (
				<svg aria-hidden="true" className="absolute size-0">
					{series.texture.defs}
				</svg>
			)}

			{/* A step with no scene draws nothing, and its range keeps the steps
			    beside it out. */}
			{steps.map(
				(step, index) =>
					step.scene && (
						<div
							key={step.from}
							data-prepaint={id}
							data-prepaint-step={index}
							className="absolute inset-0 hidden"
						>
							<PrepaintScene scene={step.scene} series={series} />
						</div>
					),
			)}
		</div>
	)
}
