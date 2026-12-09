import type { CSSProperties } from 'react'
import { cn } from '../../../../core/cn'
import { k } from '../../../../recipes/kata/chart'
import { CalloutBadge } from '../chart-callouts'
import type { PlacedCallout } from '../chart-geometry/callout'
import type { ChartReferenceCallout } from '../chart-reference'
import { seriesGroupClass } from '../chart-series'
import type { FittedPart } from './engine'
import { cssLength } from './engine'

/**
 * A callout badge of the prepaint. The badge keeps its size, so the fit places
 * only its anchor.
 *
 * @internal
 */
export type CalloutPart = {
	kind: 'callout'
	/** The index of the callout in the `reference` prop. */
	index: number
	/** The callout reference that the badge draws. */
	line: ChartReferenceCallout
	text: string
	align: PlacedCallout['align']
	/** Whether the badge recedes, off a held selection. */
	receded: boolean
	at: { x: number; y: number }
}

/** The badge of a placed callout. @internal */
export function calloutPart(
	callout: PlacedCallout,
	line: ChartReferenceCallout,
	receded: boolean,
): CalloutPart {
	return {
		kind: 'callout',
		index: callout.index,
		line,
		text: callout.text,
		align: callout.align,
		receded,
		at: { x: callout.x, y: callout.y },
	}
}

/**
 * The anchor of a callout on a whole pixel, as the measured callout rounds it.
 * HTML text snaps its glyphs to whole pixels, and the fitted anchor can miss
 * the measured one by a small fraction of a pixel, so a badge on a half pixel
 * could draw its text one pixel off. A browser with no CSS `round()` places
 * the anchor as fitted.
 *
 * @fallback round-mod-rem until floor
 * @internal
 */
const SNAPPED_ANCHOR = cn(
	// biome-ignore lint/plugin/no-physical-side: the drawing keeps its physical axis, so the anchor counts from the left edge of the plot
	'left-(--callout-x) top-(--callout-y)',
	// biome-ignore lint/plugin/no-physical-side: the drawing keeps its physical axis, so the anchor counts from the left edge of the plot
	'supports-[left:round(1px,1px)]:left-[round(var(--callout-x),1px)]',
	'supports-[top:round(1px,1px)]:top-[round(var(--callout-y),1px)]',
)

/**
 * The view of a callout, placed as the measured callout places its badge: at
 * its anchor on a whole pixel, and moved by a share of its own size.
 *
 * @internal
 */
export function CalloutView({ part }: { part: FittedPart<CalloutPart> }) {
	const [alignX, alignY] = part.align

	return (
		<div
			data-slot="chart-callout"
			className={cn(k.callout.anchor, SNAPPED_ANCHOR, seriesGroupClass(part.receded))}
			style={
				{
					'--callout-x': cssLength(part.at.x),
					'--callout-y': cssLength(part.at.y),
					translate: `${-100 * alignX}% ${-100 * alignY}%`,
				} as CSSProperties
			}
		>
			<CalloutBadge line={part.line} text={part.text} />
		</div>
	)
}
