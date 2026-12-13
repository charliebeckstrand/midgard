'use client'

import { SparkSide } from '../engine/chart-frame/frame'
import type { PrepaintSource } from '../engine/chart-prepaint/engine'
import type { ScenePart } from '../engine/chart-prepaint/prepaint'
import { HeldPrepaint } from '../engine/chart-prepaint/prepaint'
import { NO_TEXTURE } from '../engine/use-chart-texture'
import type { HeatmapSides } from './use-heatmap-chart'

/** The prepaint of each layer of one side, in the order of the measured drawing. @internal */
function Layers({ scenes }: { scenes: PrepaintSource<ScenePart>[] }) {
	// The layers of a side are fixed for the mount, so the place of each is its key.
	return scenes.map((scene, index) => (
		<HeldPrepaint key={String(index)} source={scene} texture={NO_TEXTURE} />
	))
}

/**
 * The drawing of a heatmap before its box is measured: the prepaint of each
 * side of the spark width. The framed side draws the row labels, the column
 * labels, the axis titles, and the cells, each in a prepaint of its own. The
 * spark side draws the cells alone. The query of the frame on the width of
 * the chart shows one side, as it shows one side of the chrome.
 *
 * @internal
 */
export function HeatmapChartPrepaint({ sides }: { sides: HeatmapSides }) {
	return (
		<>
			<SparkSide side="framed" sparkWidth={sides.sparkWidth}>
				<Layers scenes={sides.framed} />
			</SparkSide>

			<SparkSide side="spark" sparkWidth={sides.sparkWidth}>
				<Layers scenes={sides.spark} />
			</SparkSide>
		</>
	)
}
