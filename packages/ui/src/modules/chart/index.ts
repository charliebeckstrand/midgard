/**
 * Line, bar, area, pie, heatmap, and other charts.
 *
 * @packageDocumentation
 */

export { AreaChart, type AreaChartProps } from './area-chart'
export { BarChart, type BarChartCells, type BarChartProps } from './bar-chart'
export { BubbleChart, type BubbleChartProps } from './bubble-chart'
export {
	ChoroplethChart,
	type ChoroplethChartProps,
	type ChoroplethChartSeries,
} from './choropleth-chart'
export { ComboChart, type ComboChartProps } from './combo-chart'
export { DonutChart, type DonutChartProps } from './donut-chart'
export type {
	CartesianAxes,
	ChartCategoryAxis,
	ChartValueAxis,
	ChartValueAxisId,
	ScatterAxes,
} from './engine/chart-axes/schema'
export { type ChartSeriesColor, seriesColor } from './engine/chart-color/palette'
export type {
	ChartContextMenuConfig,
	ChartContextMenuTarget,
	ChartExportOutcome,
} from './engine/chart-context-menu'
export type { Crosshair } from './engine/chart-crosshair'
export type { ChartImageType } from './engine/chart-export'
export type { ChartAspectRatio } from './engine/chart-frame/sizing'
export {
	ChartHeaderActionsFallback,
	type ChartHeaderActionsFallbackProps,
} from './engine/chart-header-actions-fallback'
export type { ChartRangeLegendConfig } from './engine/chart-legend/range'
export type {
	ChartCartesianLegendConfig,
	ChartLegendConfig,
	ChartLegendPlacement,
	ChartLegendReferenceConfig,
} from './engine/chart-legend/schema'
export type { ChartOrientation } from './engine/chart-orientation'
export type {
	ChartReferenceCallout,
	ChartReferenceCategory,
	ChartReferenceLine,
	ChartReferenceValue,
} from './engine/chart-reference'
export { ChartSkeleton, type ChartSkeletonProps } from './engine/chart-skeleton'
export type { ChartTier } from './engine/chart-tier'
export type { ChartTooltipConfig, ChartTooltipTrigger } from './engine/chart-tooltip'
export type {
	BubbleChartSeries,
	ChartItemClick,
	ChartPress,
	ChartSeries,
	ComboChartSeries,
	DataKey,
	PieChartSeries,
	ScatterChartSeries,
} from './engine/types'
export {
	HeatmapChart,
	type HeatmapChartProps,
	type HeatmapChartSeries,
} from './heatmap-chart'
export { LineChart, type LineChartProps, type LineInterpolation } from './line-chart'
export { PieChart, type PieChartProps } from './pie-chart'
export { ScatterChart, type ScatterChartProps } from './scatter-chart'
export { SeatChart, type SeatChartGroup, type SeatChartProps } from './seat-chart'
