'use client'

import { cn } from '../../../../core/cn'
import type { PlotPaint } from '../../../../plot/color/paint'
import { ReferenceLabelGlyphs } from '../chart-reference-lines'
import { seriesGroupClass } from '../chart-series'
import { useChartMarkEmphasis } from '../context'
import type { ReferenceLabelParts } from '../use-chart-reference-label-width'
import type { FittedPart } from './engine'
import { cssLength } from './engine'

/**
 * A text of the plot in the prepaint: a point value label, a bar value, or a
 * standing reference label. The text keeps its size in px, so the fit places
 * only its point.
 *
 * @internal
 */
export type LabelPart = {
	kind: 'label'
	/** The `data-slot` of the measured label. */
	slot: 'chart-value-label' | 'chart-bar-label' | 'chart-reference-label'
	/** The ink classes of the label. */
	className: string
	/** A raw color that inks the label inline, or `undefined` for a slot. */
	color: string | undefined
	anchor: 'start' | 'middle' | 'end'
	/** The text, or the lead and the tail of a standing reference label. */
	text: string | ReferenceLabelParts
	/** The paint of the tail of a reference label, where it takes its own ink. */
	valuePaint: PlotPaint | undefined
	/**
	 * The bar that the label names, as its own series index and its datum. The
	 * label recedes with it. `null` for a label that does not recede.
	 */
	mark: { series: number; datum: number } | null
	at: { x: number; y: number }
}

/** A label at a point. @internal */
export function labelPart(
	{ x, y }: { x: number; y: number },
	label: Omit<LabelPart, 'kind' | 'at' | 'valuePaint' | 'mark'> &
		Partial<Pick<LabelPart, 'valuePaint' | 'mark'>>,
): LabelPart {
	return { kind: 'label', valuePaint: undefined, mark: null, ...label, at: { x, y } }
}

/** The view of a label, placed by a transform, as the measured label draws it. @internal */
export function LabelView({ part }: { part: FittedPart<LabelPart> }) {
	const { lit } = useChartMarkEmphasis()

	const receded = part.mark !== null && !lit(part.mark.series, part.mark.datum)

	return (
		<text
			data-slot={part.slot}
			textAnchor={part.anchor}
			dominantBaseline="central"
			fill={part.color}
			style={{ transform: `translate(${cssLength(part.at.x)}, ${cssLength(part.at.y)})` }}
			className={cn(part.className, seriesGroupClass(receded))}
		>
			{typeof part.text === 'string' ? (
				part.text
			) : (
				<ReferenceLabelGlyphs parts={part.text} valuePaint={part.valuePaint} />
			)}
		</text>
	)
}
