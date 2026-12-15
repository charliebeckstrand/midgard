'use client'

import { useId, useState } from 'react'
import { MARK_GAP } from '../engine/chart-constants'
import type { MajorityMark, SeatLayout } from '../engine/chart-geometry/seat'
import {
	MAJORITY_LABEL_RISE,
	seatExtent,
	seatPointStyle,
	seatTopMargin,
} from '../engine/chart-geometry/seat'
import { PREPAINT_DRAWING } from '../engine/chart-prepaint/drawing'
import { PREPAINT_SEARCH_LIMIT, prepaintBreaks } from '../engine/chart-prepaint/engine'
import { PREPAINT_CONTAINER, stepRules } from '../engine/chart-prepaint/prepaint'
import type { SeatChartGroup } from './seat-chart'
import { SeatChartMajority, SeatChartMajorityLabel } from './seat-chart-majority'
import { SeatChartMarks } from './seat-chart-marks'

/**
 * The size of one unit of the hemicycle in the drawing, in the units of its
 * `viewBox`. The paths round each coordinate to three decimals, so the unit
 * keeps that rounding far below a pixel.
 */
const UNIT = 100

/** The fit of the drawing: the center of the arcs at the origin of the `viewBox`. */
const FIT = { scale: UNIT, cx: 0, cy: 0 }

/** The majority label before the measure: its text, and whether it shows at a width of the frame. @internal */
type PrepaintLabel = {
	text: string
	shownAt: (width: number) => boolean
}

/** Props for {@link SeatChartPrepaint}. @internal */
type SeatChartPrepaintProps = {
	layout: SeatLayout
	owners: number[]
	groups: SeatChartGroup[]
	/** The majority mark, or `null` where the chamber has no aisle. */
	mark: MajorityMark | null
	/** The majority label, or `null` where it is off. */
	label: PrepaintLabel | null
}

/**
 * The runs of widths of the frame in which the label shows or does not:
 * the first width of each run, and whether the label shows in it.
 *
 * @internal
 */
function labelRuns({ shownAt }: PrepaintLabel): { from: number; shown: boolean }[] {
	const breaks = prepaintBreaks((width) => String(shownAt(width)))

	return breaks.map((from, index) => {
		const next = breaks[index + 1]

		return { from, shown: shownAt(next === undefined ? PREPAINT_SEARCH_LIMIT : next - 1) }
	})
}

/**
 * The seats of a seat chart before the frame is measured. Its fit is one
 * scale and one center (`seatFit`). The fit takes the box of the frame less
 * the margin on each side, and scales the drawing to meet that box, centered
 * in it. An SVG whose `viewBox` is the box of the drawing does the same with
 * `preserveAspectRatio`. Thus the server render draws the seats where the
 * measured frame draws them, at each size. The majority line keeps the width
 * of its stroke in px.
 *
 * The majority label keeps its size in px. CSS places it at the top of the
 * line by the rule of the fit (`seatPointStyle`). The label shows only where
 * it has the space (`majorityLabel`), so a container query shows it in each
 * run of widths where the measured frame shows it.
 *
 * @internal
 */
export function SeatChartPrepaint({ layout, owners, groups, mark, label }: SeatChartPrepaintProps) {
	const id = useId()

	// The search reads the label at many widths, so it runs once for the mount.
	const [runs] = useState(() => (label ? labelRuns(label) : []))

	const extent = seatExtent(layout)

	const { top, across, down } = extent

	const labelled = label !== null

	const labelPoint = mark && seatPointStyle(mark.top, MARK_GAP, extent, labelled)

	return (
		<div
			data-slot="chart-prepaint"
			className="absolute inset-0"
			style={{ containerType: 'size', containerName: PREPAINT_CONTAINER }}
		>
			<div
				{...PREPAINT_DRAWING}
				className="absolute"
				style={{
					inset: `${seatTopMargin(MARK_GAP, labelled)}px ${MARK_GAP}px ${MARK_GAP}px`,
				}}
			>
				<svg
					aria-hidden="true"
					// The drawing is physical, as the measured drawing is.
					direction="ltr"
					className="block size-full"
					viewBox={`${(-across / 2) * UNIT} ${-top * UNIT} ${across * UNIT} ${down * UNIT}`}
					preserveAspectRatio="xMidYMid meet"
				>
					<SeatChartMarks
						seats={layout.seats}
						owners={owners}
						groups={groups}
						dot={layout.dot}
						fit={FIT}
					/>

					{mark && <SeatChartMajority mark={mark} fit={FIT} label={null} fixedStroke />}
				</svg>
			</div>

			{label && labelPoint && (
				<>
					<style>{stepRules(id, runs)}</style>

					{runs.map(
						(run, index) =>
							run.shown && (
								<svg
									key={run.from}
									aria-hidden="true"
									direction="ltr"
									data-prepaint={id}
									data-prepaint-step={index}
									className="absolute inset-0 hidden size-full overflow-visible"
								>
									<SeatChartMajorityLabel
										text={label.text}
										style={{
											transform: `translate(${labelPoint.left}, calc(${labelPoint.top} - ${MAJORITY_LABEL_RISE}px))`,
										}}
									/>
								</svg>
							),
					)}
				</>
			)}
		</div>
	)
}
