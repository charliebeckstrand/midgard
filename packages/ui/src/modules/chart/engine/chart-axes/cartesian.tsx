import type { CartesianChart } from '../use-chart-cartesian'
import { ChartAxis, ChartAxisTitles } from './axis'
import { ChartGridLines } from './grid-lines'

/** Props for {@link ChartCartesianAxes}. @internal */
export type ChartCartesianAxesProps = {
	/**
	 * The resolved chart the part reads its orientation, plot, ticks, scales,
	 * gridlines, dividers, titles, and category rule off: the shape
	 * {@link ChartCartesianFrame} already takes.
	 */
	chart: CartesianChart
}

/**
 * The oriented chrome behind a cartesian chart's marks: value gridlines, the
 * value axes, and the category axis. Each is wired to the side the orientation
 * puts it on. Vertical keeps the primary value axis on the left (no line) and
 * categories on the bottom (with the zero baseline). Horizontal transposes
 * them: value labels on the bottom without a line, categories down the left
 * with the baseline as a vertical rule. A secondary scale adds the far side's
 * axis (right when vertical, top when horizontal), and any titles draw in the
 * bands the layout reserved. A value axis draws only where the layout gives it
 * its labels (`valueAxisLabels`). An axis with no room for its labels keeps its
 * gridlines, and `axes={false}` drops them. The transpose
 * lives here so a chart drops in one part instead of branching its own render
 * tree.
 *
 * @internal
 */
export function ChartCartesianAxes({ chart }: ChartCartesianAxesProps) {
	const {
		orientation,
		plot,
		valueTicks,
		value2Ticks,
		valueAxisLabels,
		bandTicks,
		bandPositions,
		axes,
		gridPositions,
		categoryGridPositions,
		categorySeparator,
		categoryBaseline,
		titles,
	} = chart

	const vertical = orientation === 'vertical'

	return (
		<>
			{gridPositions.length > 0 && (
				<ChartGridLines plot={plot} ticks={gridPositions} orientation={orientation} />
			)}

			{/* Dividers run parallel to the value axis, so they take the transposed
			    orientation: a vertical chart rules them down its band boundaries. */}
			{categoryGridPositions.length > 0 && (
				<ChartGridLines
					plot={plot}
					ticks={categoryGridPositions}
					orientation={vertical ? 'horizontal' : 'vertical'}
					dashed={categorySeparator === 'dashed'}
				/>
			)}

			{valueAxisLabels.y && (
				<ChartAxis
					axis={vertical ? 'y' : 'x'}
					plot={plot}
					ticks={valueTicks}
					line={vertical ? undefined : false}
				/>
			)}

			{valueAxisLabels.y2 && (
				<ChartAxis
					axis={vertical ? 'y' : 'x'}
					position={vertical ? 'right' : 'top'}
					plot={plot}
					ticks={value2Ticks}
				/>
			)}

			{axes && bandPositions.length > 0 && (
				<ChartAxis
					axis={vertical ? 'x' : 'y'}
					plot={plot}
					ticks={bandTicks}
					baseline={categoryBaseline}
				/>
			)}

			{axes && <ChartAxisTitles titles={titles} />}
		</>
	)
}
