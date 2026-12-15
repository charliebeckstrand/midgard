import type { SVGProps } from 'react'
import { cn } from '../../../core/cn'
import { coord } from '../../../plot/coords'
import { k } from '../../../recipes/kata/chart'
import type { MajorityLabel, MajorityMark, SeatFit } from '../engine/chart-geometry/seat'
import { CALLOUT_TEXT_CLASS } from '../sector-chart/sector-chart-callouts'

/** Props for {@link SeatChartMajority}. @internal */
type SeatChartMajorityProps = {
	/** The mark in unit space ({@link majorityMark}). */
	mark: MajorityMark
	fit: SeatFit
	/** The label above the line, or `null` where it is off or has no space. */
	label: (MajorityLabel & { text: string }) | null
	/** The drawing scales to its box, so the stroke keeps its width in px. */
	fixedStroke?: boolean
}

/**
 * The majority mark of a {@link SeatChart}: a dashed line in the strong ink
 * down the aisle, and, where it has the space, a label above the line. The dashes are geometry in unit
 * space, not a dash pattern, so the line draws the same dashes before and
 * after the frame is measured.
 *
 * @internal
 */
export function SeatChartMajority({
	mark,
	fit,
	label,
	fixedStroke = false,
}: SeatChartMajorityProps) {
	const x = (value: number) => coord(fit.cx + value * fit.scale)

	const y = (value: number) => coord(fit.cy + value * fit.scale)

	const dashes = mark.dashes
		.map((dash) => `M${x(dash.x1)} ${y(dash.y1)}L${x(dash.x2)} ${y(dash.y2)}`)
		.join('')

	return (
		<g pointerEvents="none">
			<path
				data-slot="chart-majority"
				d={dashes}
				fill="none"
				strokeWidth={1.5}
				vectorEffect={fixedStroke ? 'non-scaling-stroke' : undefined}
				className={cn(k.majority)}
			/>

			{label && <SeatChartMajorityLabel text={label.text} x={label.x} y={label.y} />}
		</g>
	)
}

/** Props for {@link SeatChartMajorityLabel}. @internal */
type SeatChartMajorityLabelProps = Pick<SVGProps<SVGTextElement>, 'x' | 'y' | 'style'> & {
	text: string
}

/**
 * The text of the majority label, centered on its point: the measured drawing
 * places it by `x` and `y`, and the drawing before the measure by a transform.
 *
 * @internal
 */
export function SeatChartMajorityLabel({ text, ...place }: SeatChartMajorityLabelProps) {
	return (
		<text
			data-slot="chart-majority-label"
			{...place}
			textAnchor="middle"
			dominantBaseline="central"
			className={CALLOUT_TEXT_CLASS}
		>
			{text}
		</text>
	)
}
