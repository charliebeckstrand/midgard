import { cn } from '../../../../core/cn'
import { k } from '../../../../recipes/kata/chart'
import type { CartesianDrawing } from '../chart-cartesian/drawing'
import type { ChartLineSeries } from '../chart-geometry/line'
import { ChartLineMarks } from '../chart-marks/line'
import type { ValueScale } from '../chart-scale'
import type { ChartTexture } from '../use-chart-texture'
import type { FittedPart } from './engine'
import { PlacedBox } from './placed-box'
import type { PointPart } from './point'
import { pointPart } from './point'

/**
 * The washes and the strokes of one line series in the prepaint. They scale
 * with their box, so the part draws the real line marks in an SVG whose
 * `viewBox` scales them, and the fit places the box. The points keep their
 * radius in px, so they are point parts of their own.
 *
 * @internal
 */
export type LinesPart = {
	kind: 'lines'
	/** The own index of the series. */
	series: number
	/** Whether the series draws its washes. */
	fill: boolean
	/** The box of the paths: the band range across and the value range down. */
	at: { x: number; y: number; width: number; height: number }
	/** The series with no points, and its `viewBox`, at the base size of the fit. */
	base: { viewBox: string; line: ChartLineSeries }
}

/**
 * The largest gap, in px, between the floor of a wash and the bottom of the
 * value range that counts as none: the rounding of the floats.
 *
 * @internal
 */
const FLOOR_TOLERANCE = 1e-6

/**
 * The top value of the box of a series: the last tick of its scale. A ceiling
 * past the last tick is the room that the value labels take past the data, or
 * a nice ceiling whose tick a thinned axis drops. The room
 * changes with the size, and so does the share of each value of the whole
 * domain, but not its share of the range to the last tick. A paint past the
 * box draws in its overflow. A scale with no tick above its floor reaches its
 * ceiling, which does not change with the size.
 *
 * @internal
 */
export function boxCeiling({ domain: [floor, ceiling], ticks }: ValueScale): number {
	const last = ticks.at(-1)

	return last !== undefined && last > floor ? last : ceiling
}

/**
 * The line series of a chart, each as its washes and strokes in one scaled box,
 * then its point markers. The box is the band range across and the value range
 * of the scale of the series down, to its last tick ({@link boxCeiling}). Each coordinate of a path is a fixed share
 * of that box at each size of a step, so the box scales the path exactly.
 *
 * A wash that closes on the floor of the plot, and not on a value of the
 * scale, scales with the box only where the floor is the bottom of the value
 * range. Without the axis chrome, the range keeps a pad of fixed px from the
 * floor, which the box would scale. There the series has no prepaint.
 *
 * @param list - The line series, as the chart draws them.
 * @param drawing - The drawing that the series were built at.
 * @param options - The `fill` and the `stroke` that the chart gives its line
 * marks, and whether each wash closes on the floor of the plot.
 * @returns The parts, or `null` where a series has no scale, or its wash does
 * not scale with its box.
 * @internal
 */
export function lineParts(
	list: ChartLineSeries[],
	drawing: CartesianDrawing,
	{ fill, stroke = false, floored = false }: { fill: boolean; stroke?: boolean; floored?: boolean },
): (LinesPart | PointPart)[] | null {
	const count = drawing.bandPositions.length

	if (count === 0) return []

	const x = drawing.band.center(0) - drawing.band.step / 2

	const parts: (LinesPart | PointPart)[] = []

	for (const series of list) {
		const scale = drawing.drawn.find((entry) => entry.meta.index === series.index)?.scale

		if (!scale) return null

		const top = scale.map(boxCeiling(scale))

		const bottom = scale.map(scale.domain[0])

		if (fill && floored && Math.abs(drawing.floor - bottom) > FLOOR_TOLERANCE) return null

		const box = { x, y: top, width: drawing.band.step * count, height: bottom - top }

		const { geometry } = series

		parts.push({
			kind: 'lines',
			series: series.index,
			fill,
			at: box,
			base: {
				viewBox: `${box.x} ${box.y} ${box.width} ${box.height}`,
				line: { ...series, markers: false, geometry: { ...geometry, isolated: [] } },
			},
		})

		for (const point of series.markers ? geometry.points : geometry.isolated) {
			parts.push(pointPart(point, { series: series.index, paint: series.paint, stroke }))
		}
	}

	return parts
}

/**
 * The view of a line series: the plain line marks in a box that scales them.
 * Each stroke keeps its width in px, as the measured stroke does.
 *
 * @internal
 */
export function LinesView({
	part,
	texture,
}: {
	part: FittedPart<LinesPart>
	texture: ChartTexture
}) {
	return (
		<PlacedBox box={part.at} viewBox={part.base.viewBox} className={cn(k.scaledLines)}>
			<ChartLineMarks list={[part.base.line]} animate={false} fill={part.fill} texture={texture} />
		</PlacedBox>
	)
}
