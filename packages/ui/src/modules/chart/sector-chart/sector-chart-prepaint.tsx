'use client'

import { useId } from 'react'
import type { SlotPaint } from '../engine/chart-color/paint'
import { MARK_GAP } from '../engine/chart-constants'
import { pieSlices } from '../engine/chart-geometry/pie'
import { SectorChartMarks } from './sector-chart-marks'

/** The outer radius of the pie in the drawing, in the units of its `viewBox`. */
const UNIT = 1000

/** The `viewBox` of the drawing: the square box of the pie. */
const VIEW_BOX = `${-UNIT} ${-UNIT} ${UNIT * 2} ${UNIT * 2}`

/** The center of the pie at the origin of the `viewBox`. */
const CENTER = { x: 0, y: 0 }

/** Props for {@link SectorChartPrepaint}. @internal */
type SectorChartPrepaintProps = {
	/** The value of each row, or `null` for a row that takes no slice. */
	values: (number | null)[]
	/** Hole radius as a fraction of the outer radius. */
	innerRatio: number
	paints: SlotPaint[]
	/** The held selection, or `null`. */
	selected: ReadonlySet<number> | null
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
 * The measured gap narrows on a thin slice, by a part of the radius
 * (`pieSlices`). The mask therefore shows each slice again where it stays
 * with that narrowed gap: the narrowed slice scales with the radius.
 *
 * The chart draws it only without callouts and without a texture. The callouts
 * need the widths of their text and change the fit of the pie. A texture tile
 * keeps its size in the units of the drawing, so the scale would stretch it.
 *
 * @internal
 */
export function SectorChartPrepaint({
	values,
	innerRatio,
	paints,
	selected,
}: SectorChartPrepaintProps) {
	const maskId = useId()

	const pie = { cx: CENTER.x, cy: CENTER.y, radius: UNIT, innerRadius: UNIT * innerRatio }

	const slices = pieSlices(values, pie)

	// With no limit on the gap, each slice keeps only its narrowed gap. Only a
	// slice of at most half the pie narrows its gap at a size that a chart draws.
	const narrowed = pieSlices(values, { ...pie, pad: Number.POSITIVE_INFINITY }).filter(
		(slice) => slice.share <= 0.5,
	)

	// A lone slice is the full circle, which has no edge to cut.
	const cuts = slices.length > 1 ? slices.map((slice) => slice.mid - slice.share * 180) : []

	return (
		<div
			data-slot="chart-prepaint"
			// The slices take no pointer before the measure: the hover reads the units
			// of the measured drawing.
			className="pointer-events-none absolute"
			style={{ inset: MARK_GAP * 2 }}
		>
			<svg
				aria-hidden="true"
				// The drawing is physical, as the measured drawing is.
				direction="ltr"
				className="block size-full"
			>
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

					<svg
						aria-hidden="true"
						width="100%"
						height="100%"
						viewBox={VIEW_BOX}
						preserveAspectRatio="xMidYMid meet"
					>
						{narrowed.map((slice) => (
							<path key={slice.index} d={slice.d} fill="#fff" />
						))}
					</svg>
				</mask>

				<g mask={`url(#${maskId})`}>
					<svg
						aria-hidden="true"
						width="100%"
						height="100%"
						viewBox={VIEW_BOX}
						preserveAspectRatio="xMidYMid meet"
					>
						<SectorChartMarks
							slices={slices}
							paints={paints}
							animate={false}
							center={CENTER}
							radius={UNIT}
							innerRadius={UNIT * innerRatio}
							selected={selected}
						/>
					</svg>
				</g>
			</svg>
		</div>
	)
}
