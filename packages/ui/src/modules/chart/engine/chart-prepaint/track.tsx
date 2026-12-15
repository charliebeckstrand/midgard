'use client'

import type { CSSProperties } from 'react'
import { useId } from 'react'
import { cn } from '../../../../core/cn'
import { k } from '../../../../recipes/kata/chart'
import type { TrackMark } from '../chart-geometry/bar'
import type { ChartOrientation } from '../chart-orientation'
import { ChartTrackTile } from '../chart-texture-defs'
import { CellRun } from './bar'
import type { FittedPart } from './engine'
import { between, cssLength } from './engine'

/**
 * One slot of the track behind the bars in the prepaint: its span, and the
 * count of its cells for the track of cell bars, or `null` for the hatch.
 *
 * @internal
 */
export type TrackPart = {
	kind: 'track'
	/** Which way the bars grow. */
	orientation: ChartOrientation
	cells: number | null
	at: { x: number; x1: number; top: number; bottom: number }
}

/**
 * The slots of the track of a chart, as the measured track draws them
 * (`barTrackMarks`, `cellTrackMarks`).
 *
 * @internal
 */
export function trackParts(tracks: TrackMark[], orientation: ChartOrientation): TrackPart[] {
	return tracks.map((track) => ({
		kind: 'track',
		orientation,
		cells: track.cells ?? null,
		at: { x: track.x, x1: track.x1, top: track.top, bottom: track.bottom },
	}))
}

/**
 * The view of a slot of the track, as `ChartBarTrack` and `ChartBarCellTrack`
 * draw it: the empty cells in their neutral fill, or a rect in the hatch tile.
 * The tile is in px from the origin of the drawing, as the measured tile is.
 * Thus the hatch of each slot keeps the phase of the measured track. A tile in
 * one step paints only while its step shows, so each slot holds its own tile.
 *
 * @internal
 */
export function TrackView({ part }: { part: FittedPart<TrackPart> }) {
	const id = `chart-track-${useId()}`

	const { x, x1, top, bottom } = part.at

	if (part.cells !== null) {
		return (
			<g data-slot="chart-bar-track" strokeWidth={1} className={cn(k.barTrack.cell)}>
				<CellRun at={part.at} count={part.cells} orientation={part.orientation} />
			</g>
		)
	}

	const box = {
		x: cssLength(x),
		y: cssLength(top),
		width: cssLength(between(x, x1)),
		height: cssLength(between(top, bottom)),
	} as CSSProperties

	return (
		<g data-slot="chart-bar-track" className={k.barTrack.area}>
			<defs>
				<ChartTrackTile id={id} />
			</defs>

			<rect style={box} fill={`url(#${id})`} />
		</g>
	)
}
