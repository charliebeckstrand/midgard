'use client'

import type { CSSProperties } from 'react'
import type { PlotPaint } from '../../../../plot/color/paint'
import { rawColor } from '../../../../plot/color/paint'
import type { Vec } from '../../../../plot/coords'
import { MARKER_RADIUS, MARKER_RING_WIDTH } from '../chart-constants'
import { markerClass } from '../chart-marks/line'
import { seriesGroupClass } from '../chart-series'
import { useChartMarkEmphasis } from '../context'
import type { FittedPart } from './engine'
import { cssLength } from './engine'

/**
 * A point marker of the prepaint. The dot keeps its radius in px, so the fit
 * places only its center.
 *
 * @internal
 */
export type PointPart = {
	kind: 'point'
	/** The own index of the series, for the emphasis. */
	series: number
	paint: PlotPaint
	/** Whether the marker takes the ring of the surface color, where it crosses bars. */
	stroke: boolean
	at: { cx: number; cy: number }
}

/** A point marker of a series at a point. @internal */
export function pointPart(
	{ x, y }: Vec,
	{ series, paint, stroke }: Omit<PointPart, 'kind' | 'at'>,
): PointPart {
	return { kind: 'point', series, paint, stroke, at: { cx: x, cy: y } }
}

/** The view of a point marker, as the measured marker draws it. @internal */
export function PointView({ part }: { part: FittedPart<PointPart> }) {
	const { lit } = useChartMarkEmphasis()

	return (
		<g className={seriesGroupClass(!lit(part.series))}>
			<circle
				data-slot="chart-point"
				r={MARKER_RADIUS}
				fill={rawColor(part.paint)}
				strokeWidth={MARKER_RING_WIDTH}
				style={{ cx: cssLength(part.at.cx), cy: cssLength(part.at.cy) } as CSSProperties}
				className={markerClass(part.paint, part.stroke)}
			/>
		</g>
	)
}
