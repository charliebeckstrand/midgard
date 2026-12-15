'use client'

import type { ReactNode } from 'react'
import { useId } from 'react'
import type { PlotPaint } from '../../../plot/color/paint'
import { paintSlot } from '../../../plot/color/paint'
import { MARK_GAP } from '../engine/chart-constants'
import { pieSlices } from '../engine/chart-geometry/pie'
import { PREPAINT_DRAWING } from '../engine/chart-prepaint/drawing'
import { useChartSeriesEmphasis } from '../engine/context'
import type { ChartTexture } from '../engine/use-chart-texture'
import { sliceFill, sliceGroupClass } from './sector-chart-marks'

/** The outer radius of the pie in the drawing, in the units of its `viewBox`. */
const UNIT = 1000

/** The `viewBox` of the drawing: the square box of the pie. */
const VIEW_BOX = `${-UNIT} ${-UNIT} ${UNIT * 2} ${UNIT * 2}`

/** The margin of the pie on each side of the box, in px. */
const INSET = MARK_GAP * 2

/** Props for {@link SectorChartPrepaint}. @internal */
type SectorChartPrepaintProps = {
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

/**
 * The slices of a pie or a donut before the frame is measured. With no
 * callouts, the measured fit is one circle centered in the box less the
 * margin on each side. A uniform scale of the slices thus puts them where the
 * measured frame draws them, at each size, as the seat chart does: an SVG
 * whose `viewBox` is the box of the pie meets the inset box.
 *
 * The gap between two slices keeps its width in px, so the scale cannot draw
 * it. The slices draw with no gap, and an SVG in px around them masks one cut
 * for each edge: a line from the center with the width of the gap and a round
 * end. The cuts leave the shape of the gap of the measured slices: a channel
 * of constant width, and the small circle that the cuts leave at the center of
 * a pie. The cut turns in CSS about the center of the box, so it needs no size.
 * The measured gap narrows on a slice that sweeps almost nothing or almost
 * the whole pie, by a part of the radius (`pieSlices`). The mask therefore shows each slice again where it stays
 * with that narrowed gap: the narrowed slice scales with the radius.
 *
 * A texture tile keeps its size in px, so the scale cannot draw it either.
 * Each slice therefore fills a rect of the box in px, and a mask of its
 * scaled path gives the rect the shape of the slice. The rect fills as the
 * measured slice does ({@link sliceFill}), and its tiles start at the corner
 * of the plot, as the tiles of the measured drawing do.
 *
 * The chart draws it only without callouts. The callouts need the widths of
 * their text and change the fit of the pie.
 *
 * @internal
 */
export function SectorChartPrepaint({
	values,
	innerRatio,
	paints,
	selected,
	texture,
}: SectorChartPrepaintProps) {
	const maskId = useId()

	const emphasis = useChartSeriesEmphasis()

	const pie = { cx: 0, cy: 0, radius: UNIT, innerRadius: UNIT * innerRatio }

	const slices = pieSlices(values, pie)

	// With no limit on the gap, each slice keeps only its narrowed gap, which is
	// inside the slice that the measure draws.
	const narrowed = pieSlices(values, { ...pie, pad: Number.POSITIVE_INFINITY })

	// A lone slice is the full circle, which has no edge to cut.
	const cuts = slices.length > 1 ? slices.map((slice) => slice.mid - slice.share * 180) : []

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

				<mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
					<rect width="100%" height="100%" fill="#fff" />

					{cuts.map((angle) => (
						<line
							key={angle}
							x1="50%"
							y1="50%"
							x2="50%"
							y2="-100%"
							stroke="#000"
							strokeWidth={MARK_GAP}
							strokeLinecap="round"
							style={{
								transform: `rotate(${angle}deg)`,
								transformOrigin: 'center',
								transformBox: 'view-box',
							}}
						/>
					))}

					<ScaledPie>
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
						<ScaledPie>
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
								{/* The shift moves the origin of the tiles to the corner of the plot. */}
								<rect
									x={INSET}
									y={INSET}
									width="100%"
									height="100%"
									transform={`translate(${-INSET} ${-INSET})`}
									{...sliceFill(paint, tile, texture.active)}
								/>
							</g>
						)
					})}
				</g>
			</svg>
		</div>
	)
}

/** An SVG whose `viewBox` is the box of the pie, scaled to meet the box. @internal */
function ScaledPie({ children }: { children: ReactNode }) {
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
