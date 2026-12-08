import type { SparklineGeometry } from './sparkline-geometry'

/** Shared shape for the static and animated mark renderers. @internal */
export type SparklineMarksProps = {
	shape: 'line' | 'bar'
	geometry: SparklineGeometry
	strokeWidth: number
	fill: boolean
	endPoint: boolean
	barRadius: number
	pointRadius: number
	strokeClass: string
	fillClass: string
}
