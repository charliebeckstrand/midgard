/**
 * Line, bar, area, pie, heatmap, and other charts.
 *
 * @packageDocumentation
 */

export { type ChartSeriesColor, seriesColor } from '../../plot/color/palette'
export type { ChartRangeLegendOptions } from '../../plot/legend/range'
export type {
	ChartCartesianLegendOptions,
	ChartLegendOptions,
	ChartLegendPlacement,
	ChartLegendReferenceOptions,
} from '../../plot/legend/schema'
export type { ChartItemClick, ChartPress } from '../../plot/press'
export { AreaChart, type AreaChartProps } from './area-chart'
export { BarChart, type BarChartCellsOptions, type BarChartProps } from './bar-chart'
export { BubbleChart, type BubbleChartProps } from './bubble-chart'
export {
	ChoroplethChart,
	type ChoroplethChartProps,
	type ChoroplethChartSeries,
} from './choropleth-chart'
export { ComboChart, type ComboChartProps } from './combo-chart'
export { DonutChart, type DonutChartProps } from './donut-chart'
export type {
	ChartCartesianAxesOptions,
	ChartCategoryAxis,
	ChartValueAxis,
	ChartValueAxisId,
	ScatterChartAxesOptions,
} from './engine/chart-axes/schema'
export type {
	ChartContextMenuOptions,
	ChartContextMenuTarget,
	ChartExportOutcome,
} from './engine/chart-context-menu'
export type { ChartCrosshairOptions } from './engine/chart-crosshair'
export type { ChartImageType } from './engine/chart-export'
export type { ChartAspectRatio } from './engine/chart-frame/sizing'
export {
	ChartHeaderActions,
	type ChartHeaderActionsProps,
} from './engine/chart-header-actions'
export type { ChartOrientation } from './engine/chart-orientation'
export type { ChartSelectionOptions } from './engine/chart-range-band'
export type {
	ChartReferenceCallout,
	ChartReferenceCategory,
	ChartReferenceLine,
	ChartReferenceValue,
} from './engine/chart-reference'
export { ChartSkeleton, type ChartSkeletonProps } from './engine/chart-skeleton'
export type { ChartTier } from './engine/chart-tier'
export type { ChartTooltipOptions, ChartTooltipTrigger } from './engine/chart-tooltip'
export type {
	ChartReferenceLabelOptions,
	ChartValueLabelOptions,
} from './engine/chart-value-labels'
export type {
	BubbleChartSeries,
	ChartSeries,
	ComboChartSeries,
	DataKey,
	PieChartSeries,
	ScatterChartSeries,
} from './engine/types'
export {
	HeatmapChart,
	type HeatmapChartAxesOptions,
	type HeatmapChartAxis,
	type HeatmapChartProps,
	type HeatmapChartSeries,
} from './heatmap-chart'
export { LineChart, type LineChartProps, type LineInterpolation } from './line-chart'
export { PieChart, type PieChartProps } from './pie-chart'
export { ScatterChart, type ScatterChartProps } from './scatter-chart'
export {
	SeatChart,
	type SeatChartGroup,
	type SeatChartMajorityOptions,
	type SeatChartProps,
} from './seat-chart'
export type { ChartSectorLabelOptions } from './sector-chart'
