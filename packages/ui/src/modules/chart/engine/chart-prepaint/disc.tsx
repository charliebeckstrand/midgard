'use client'

import type { CSSProperties } from 'react'
import { cn } from '../../../../core/cn'
import type { PlotPaint } from '../../../../plot/color/paint'
import { fillClass, rawColor } from '../../../../plot/color/paint'
import { k } from '../../../../recipes/kata/chart'
import { BUBBLE_FILL_OPACITY, MARKER_RING_WIDTH } from '../chart-constants'
import type { ScatterMark } from '../chart-geometry/scatter'
import { seriesGroupClass } from '../chart-series'
import { useChartMarkEmphasis } from '../context'
import type { FittedPart } from './engine'
import { cssLength } from './engine'

/**
 * A disc of a point chart in the prepaint. A bubble takes its radius from the
 * size of the box, so the fit places the radius as it places the center.
 *
 * @internal
 */
export type DiscPart = {
	kind: 'disc'
	/** The own index of the series, for the emphasis. */
	series: number
	paint: PlotPaint
	/** Whether the series carries the bubble size encoding, which fills translucently. */
	sized: boolean
	at: { cx: number; cy: number; r: number }
}

/** A disc of a series. @internal */
export function discPart(
	{ x, y, r }: ScatterMark,
	{ series, paint, sized }: Omit<DiscPart, 'kind' | 'at'>,
): DiscPart {
	return { kind: 'disc', series, paint, sized, at: { cx: x, cy: y, r } }
}

/**
 * The paint of a disc: the series fill under a surface ring, translucent once
 * sized. A palette slot fills through its class, and a raw color fills inline,
 * as the bar and line marks do. The measured discs and the prepaint read it.
 *
 * @internal
 */
export function discProps(paint: PlotPaint, sized: boolean) {
	return {
		strokeWidth: MARKER_RING_WIDTH,
		fillOpacity: sized ? BUBBLE_FILL_OPACITY : undefined,
		fill: rawColor(paint),
		className: cn(fillClass(paint), k.mark.stroke),
	}
}

/** The view of a disc, as the measured disc draws it. @internal */
export function DiscView({ part }: { part: FittedPart<DiscPart> }) {
	const { lit } = useChartMarkEmphasis()

	const props = discProps(part.paint, part.sized)

	const { cx, cy, r } = part.at

	return (
		<circle
			data-slot="chart-scatter-point"
			{...props}
			style={{ cx: cssLength(cx), cy: cssLength(cy), r: cssLength(r) } as CSSProperties}
			className={cn(props.className, seriesGroupClass(!lit(part.series)))}
		/>
	)
}
