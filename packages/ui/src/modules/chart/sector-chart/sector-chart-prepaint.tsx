'use client'

import type { ReactNode } from 'react'
import { useId } from 'react'
import { cn } from '../../../core/cn'
import type { PlotPaint } from '../../../plot/color/paint'
import { paintSlot } from '../../../plot/color/paint'
import { k } from '../../../recipes/kata/chart'
import { MARK_GAP } from '../engine/chart-constants'
import {
	CALLOUT_LEADER,
	CALLOUT_LINE,
	CALLOUT_NUB,
	CALLOUT_TEXT_GAP,
	calloutRun,
	pieSlices,
} from '../engine/chart-geometry/pie'
import { PREPAINT_DRAWING } from '../engine/chart-prepaint/drawing'
import type {
	FittedPart,
	PrepaintFrame,
	PrepaintSource,
	PrepaintStep,
} from '../engine/chart-prepaint/engine'
import { PREPAINT_SEARCH_LIMIT, cssLength } from '../engine/chart-prepaint/engine'
import { PrepaintSteps } from '../engine/chart-prepaint/prepaint'
import { LENGTH_RATIO, lengthRatio } from '../engine/chart-prepaint/ratio'
import { CALLOUT_TEXT_STYLE } from '../engine/chart-text-width'
import { useChartSeriesEmphasis } from '../engine/context'
import type { FrameAt } from '../engine/use-chart-frame-sizing'
import type { ChartTexture } from '../engine/use-chart-texture'
import type { PieLayoutInput } from './sector-chart-callouts'
import { pieLayout } from './sector-chart-callouts'
import { sliceFill, sliceGroupClass } from './sector-chart-marks'

/** The outer radius of the pie in the drawing, in the units of its `viewBox`. */
const UNIT = 1000

/** The `viewBox` of the drawing: the square box of the pie. */
const VIEW_BOX = `${-UNIT} ${-UNIT} ${UNIT * 2} ${UNIT * 2}`

/** The margin of the pie on each side of the box, in px. */
const INSET = MARK_GAP * 2

/** The slices of a pie that a prepaint draws. @internal */
type PrepaintSlices = {
	/** The value of each row, or `null` for a row that takes no slice. */
	values: (number | null)[]
	/** Hole radius as a fraction of the outer radius. */
	innerRatio: number
	paints: PlotPaint[]
	/** The held selection, or `null`. */
	selected: ReadonlySet<number> | null
	/** The texture of the chart, which gives the tile of each slice. */
	texture: ChartTexture
}

/** Props for {@link SectorChartPrepaint}. @internal */
type SectorChartPrepaintProps = PrepaintSlices

/**
 * The slices of a pie or a donut before the frame is measured. With no
 * callouts, the measured fit is one circle centered in the box less the
 * margin on each side. A uniform scale of the slices thus puts them where the
 * measured frame draws them, at each size, as the seat chart does: an SVG
 * whose `viewBox` is the box of the pie meets the inset box.
 *
 * The chart draws it only without callouts. The callouts need the widths of
 * their text and change the fit of the pie ({@link CalloutPiePrepaint}).
 *
 * @internal
 */
export function SectorChartPrepaint({ texture, ...slices }: SectorChartPrepaintProps) {
	return (
		<div
			data-slot="chart-prepaint"
			{...PREPAINT_DRAWING}
			// The slices take no pointer before the measure: the hover reads the units
			// of the measured drawing.
			className="pointer-events-none absolute"
			style={{ inset: INSET }}
		>
			<svg
				aria-hidden="true"
				// The drawing is physical, as the measured drawing is.
				direction="ltr"
				className="block size-full"
			>
				{texture.defs}

				<PieSlices {...slices} texture={texture} origin={INSET} />
			</svg>
		</div>
	)
}

/**
 * The circle of a pie in the SVG of its slices, in CSS: its center, and the
 * scale from the units of {@link VIEW_BOX} to px.
 *
 * @internal
 */
type PieCircle = { cx: string; cy: string; scale: string }

/** Props for {@link PieSlices}. @internal */
type PieSlicesProps = PrepaintSlices & {
	/**
	 * The circle of the pie. Without it, the pie meets the SVG, as
	 * {@link ScaledPie} scales it.
	 */
	circle?: PieCircle
	/** The offset, in px, of the SVG from the corner of the plot. */
	origin?: number
}

/**
 * The slices of a pie in an SVG, scaled from the units of {@link VIEW_BOX}.
 *
 * The gap between two slices keeps its width in px, so the scale cannot draw
 * it. The slices draw with no gap, and the SVG masks one cut for each edge: a
 * line from the center with the width of the gap and a round end. The cuts
 * leave the shape of the gap of the measured slices: a channel of constant
 * width, and the small circle that the cuts leave at the center of a pie. The
 * cut turns in CSS about the center of the pie, so it needs no size. The
 * measured gap narrows on a slice that sweeps almost nothing or almost the
 * whole pie, by a part of the radius (`pieSlices`). The mask therefore shows
 * each slice again where it stays with that narrowed gap: the narrowed slice
 * scales with the radius.
 *
 * A texture tile keeps its size in px, so the scale cannot draw it either.
 * Each slice therefore fills a rect of the SVG in px, and a mask of its scaled
 * path gives the rect the shape of the slice. The rect fills as the measured
 * slice does ({@link sliceFill}). Its tiles start at the corner of the plot,
 * as the tiles of the measured drawing do: the rect moves its origin there
 * from the corner of the SVG.
 *
 * @internal
 */
function PieSlices({
	values,
	innerRatio,
	paints,
	selected,
	texture,
	circle,
	origin = 0,
}: PieSlicesProps) {
	const maskId = useId()

	const emphasis = useChartSeriesEmphasis()

	const pie = { cx: 0, cy: 0, radius: UNIT, innerRadius: UNIT * innerRatio }

	const slices = pieSlices(values, pie)

	// With no limit on the gap, each slice keeps only its narrowed gap, which is
	// inside the slice that the measure draws.
	const narrowed = pieSlices(values, { ...pie, pad: Number.POSITIVE_INFINITY })

	// A lone slice is the full circle, which has no edge to cut.
	const cuts = slices.length > 1 ? slices.map((slice) => slice.mid - slice.share * 180) : []

	const center = `translate(${circle?.cx ?? '50%'}, ${circle?.cy ?? '50%'})`

	return (
		<>
			<mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
				<rect width="100%" height="100%" fill="#fff" />

				{cuts.map((angle) => (
					<line
						key={angle}
						y2="-100%"
						stroke="#000"
						strokeWidth={MARK_GAP}
						strokeLinecap="round"
						style={{ transform: `${center} rotate(${angle}deg)` }}
					/>
				))}

				<ScaledPie circle={circle}>
					{narrowed.map((slice) => (
						<path key={slice.index} d={slice.d} fill="#fff" />
					))}
				</ScaledPie>
			</mask>

			{slices.map((slice) => (
				<mask
					key={slice.index}
					id={`${maskId}-${slice.index}`}
					maskUnits="userSpaceOnUse"
					x="0"
					y="0"
					width="100%"
					height="100%"
				>
					<ScaledPie circle={circle}>
						<path d={slice.d} fill="#fff" />
					</ScaledPie>
				</mask>
			))}

			<g mask={`url(#${maskId})`}>
				{slices.map((slice) => {
					const paint = paints[slice.index]

					const tile = paint && texture.fillFor(paintSlot(paint))

					return (
						<g
							key={slice.index}
							mask={`url(#${maskId}-${slice.index})`}
							className={sliceGroupClass(emphasis, slice.index, selected)}
						>
							<rect
								x={origin}
								y={origin}
								width="100%"
								height="100%"
								transform={`translate(${-origin} ${-origin})`}
								{...sliceFill(paint, tile, texture.active)}
							/>
						</g>
					)
				})}
			</g>
		</>
	)
}

/**
 * The content of a pie in the units of {@link VIEW_BOX}, scaled to its
 * circle. Without a circle, an SVG whose `viewBox` is the box of the pie
 * scales the content to meet the SVG.
 *
 * @internal
 */
function ScaledPie({ circle, children }: { circle?: PieCircle | undefined; children: ReactNode }) {
	if (circle) {
		return (
			<g style={{ transform: `translate(${circle.cx}, ${circle.cy}) scale(${circle.scale})` }}>
				{children}
			</g>
		)
	}

	return (
		<svg
			aria-hidden="true"
			width="100%"
			height="100%"
			viewBox={VIEW_BOX}
			preserveAspectRatio="xMidYMid meet"
		>
			{children}
		</svg>
	)
}

/** The circle of the slices of a callout pie, which the fit places in the box. @internal */
type PiePart = { kind: 'pie'; at: { cx: number; cy: number; r: number } }

/**
 * A callout of a pie whose label sits at the height of its elbow. Its leader
 * runs out from the slice edge to the elbow, then sideways to the nub. The
 * label sits a gap past the nub.
 *
 * @internal
 */
type CalloutPart = {
	kind: 'callout'
	index: number
	/** The mid-angle of the slice, which gives the run of the leader to the elbow. */
	mid: number
	anchor: 'start' | 'end'
	text: string
	at: {
		/** The center x of the pie. */
		cx: number
		/** The height of the label and of the elbow. */
		y: number
		/** The x of the knee: the elbow, where the leader turns to the nub. */
		knee: number
		/** How far the label sits above or below the center. */
		rise: number
		/** The radius of the leader circle, through each elbow. */
		circle: number
	}
}

/** One part of the prepaint of a callout pie. @internal */
export type CalloutPiePart = PiePart | CalloutPart

/**
 * The prepaint scene of a callout pie at each size: the pie and its callouts,
 * as {@link pieLayout} lays them out, with the text widths of the table. The
 * leader of a label that the declump moves follows the leader circle, which is
 * not affine in the size, so a box with a moved label draws no prepaint.
 *
 * @internal
 */
export function calloutPieSource(
	input: PieLayoutInput,
	frameAt: FrameAt,
): PrepaintSource<CalloutPiePart> {
	const sceneAt = (width: number, height: number): PrepaintFrame<CalloutPiePart> | null => {
		const { radius, center, callouts } = pieLayout(input, width, height)

		if (callouts.some((callout) => callout.moved)) return null

		const circle = radius + CALLOUT_LEADER

		const parts: CalloutPiePart[] = callouts.map(({ index, mid, anchor, text, knee, y }) => ({
			kind: 'callout',
			index,
			mid,
			anchor,
			text,
			at: {
				cx: center.x,
				y,
				knee: knee.x,
				rise: Math.abs(y - center.y),
				circle,
			},
		}))

		return {
			key: callouts.map((callout) => callout.index).join(),
			scene: [{ kind: 'pie', at: { cx: center.x, cy: center.y, r: radius } }, ...parts],
		}
	}

	return {
		heightAt: (width) => frameAt(width).height,
		keyAt: (width) => sceneAt(width, frameAt(width).height)?.key ?? 'moved',
		sceneAt,
	}
}

/** Props for {@link CalloutPiePrepaint}. @internal */
type CalloutPiePrepaintProps = PrepaintSlices & {
	/** The fitted steps of the pie (`useCalloutSteps`). */
	steps: PrepaintStep<CalloutPiePart>[]
}

/**
 * The slices and the callouts of a callout pie before the frame is measured.
 * The fit of the pie reads the widths of the callout text, so the radius and
 * the center are not one scale of the box. The step engine fits them
 * (`prepaintSteps`), and each step draws the slices of
 * {@link SectorChartPrepaint} at its circle.
 *
 * @internal
 */
export function CalloutPiePrepaint({ steps, ...slices }: CalloutPiePrepaintProps) {
	return (
		<PrepaintSteps
			steps={steps}
			texture={slices.texture}
			scene={(scene) =>
				scene.map((part) =>
					part.kind === 'pie' ? (
						<PieView key="pie" part={part} slices={slices} />
					) : (
						<CalloutView key={part.index} part={part} selected={slices.selected} />
					),
				)
			}
		/>
	)
}

/** The slices of a callout pie, scaled to the circle of its step. @internal */
function PieView({ part, slices }: { part: FittedPart<PiePart>; slices: PrepaintSlices }) {
	const { cx, cy, r } = part.at

	return (
		<svg
			aria-hidden="true"
			// The drawing is physical, as the measured drawing is.
			direction="ltr"
			className={cn('pointer-events-none absolute inset-0 size-full', LENGTH_RATIO)}
			style={lengthRatio(cssLength(r), `${UNIT}px`)}
		>
			<PieSlices
				{...slices}
				circle={{ cx: cssLength(cx), cy: cssLength(cy), scale: 'var(--length-ratio)' }}
			/>
		</svg>
	)
}

/**
 * The view of a callout, as the measured callout draws it (`pieCallouts`).
 *
 * The nub reaches past the knee, and past the leader circle over the band of
 * the label: the half-width of the circle at the edge of the band nearer the
 * center. That half-width is not affine in the size of the box, so CSS works it
 * out from the affine lengths of the part, in place of the fit. The leader runs
 * out from the elbow past the box, and a clip cuts it at the nub.
 *
 * @internal
 */
function CalloutView({
	part,
	selected,
}: {
	part: FittedPart<CalloutPart>
	selected: ReadonlySet<number> | null
}) {
	const emphasis = useChartSeriesEmphasis()

	const { cx, y, knee, rise, circle } = part.at

	const dir = part.anchor === 'start' ? 1 : -1

	// The drop of the edge of the band nearer the center below the top of the
	// leader circle.
	const drop = `max(0px, ${cssLength(rise)} - ${CALLOUT_LINE / 2}px)`

	const clear = `${cssLength(circle)} * sqrt(max(0, 1 - pow(var(--length-ratio), 2)))`

	// The nub reaches past the knee, and past the circle over the band of the label.
	const reach = `max(${dir} * (${cssLength(knee)} - ${cssLength(cx)}) + ${CALLOUT_NUB}px, ${clear})`

	const nub = `calc(${cssLength(cx)} + ${dir} * ${reach})`

	const run = calloutRun(part.mid)

	return (
		<div
			data-slot="chart-callout"
			// The drawing is physical, as the measured drawing is.
			dir="ltr"
			className={cn(
				'absolute inset-0',
				LENGTH_RATIO,
				sliceGroupClass(emphasis, part.index, selected),
			)}
			style={lengthRatio(drop, cssLength(circle))}
		>
			<svg
				aria-hidden="true"
				className="absolute inset-0 size-full overflow-visible"
				style={{ clipPath: dir > 0 ? `inset(0 calc(100% - ${nub}) 0 0)` : `inset(0 0 0 ${nub})` }}
			>
				<polyline
					data-slot="chart-callout-leader"
					points={`${-run.x},${-run.y} 0,0 ${dir * PREPAINT_SEARCH_LIMIT},0`}
					fill="none"
					strokeWidth={1}
					className={cn(k.axis.line)}
					style={{
						transform: `translate(${cssLength(knee)}, ${cssLength(y)})`,
					}}
				/>
			</svg>

			<svg aria-hidden="true" className="absolute inset-0 size-full overflow-visible">
				<text
					data-slot="chart-callout-label"
					textAnchor={part.anchor}
					dominantBaseline="central"
					className={CALLOUT_TEXT_STYLE.className}
					style={{
						transform: `translate(calc(${nub} + ${dir * CALLOUT_TEXT_GAP}px), ${cssLength(y)})`,
					}}
				>
					{part.text}
				</text>
			</svg>
		</div>
	)
}
