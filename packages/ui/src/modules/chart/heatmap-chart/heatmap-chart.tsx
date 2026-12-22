'use client'

import { useComposedRefs } from 'motion/react'
import { useMemo } from 'react'
import { useMeasuredWidth } from '../../../hooks/use-measured-width'
import { useStableEvent } from '../../../hooks/use-stable-event'
import { rangeLegendBeside, resolveRangeLegend } from '../../../plot/legend/range'
import type { ChartPress } from '../../../plot/press'
import { resolveOption } from '../../../utilities/resolve-option'
import { ChartAxis, ChartAxisTitles } from '../engine/chart-axes/axis'
import { ChartFrame } from '../engine/chart-frame/frame'
import { cellIndex } from '../engine/chart-geometry/heatmap'
import { ChartHitArea, readsPointer } from '../engine/chart-hit-area'
import { readoutCell } from '../engine/chart-series'
import { resolveTooltip } from '../engine/chart-tooltip'
import type { ChartMarkRef } from '../engine/context'
import type { ChartFocusTargets } from '../engine/use-chart-keyboard'
import { useChartMenuReadsMark } from '../engine/use-chart-menu'
import type { ChartPins } from '../engine/use-chart-pointer'
import { markTargetAt } from '../engine/use-chart-pointer'
import { HeatmapFocusProvider } from './context'
import { HeatmapCellRings, HeatmapChartCells, HeatmapProbedRings } from './heatmap-chart-cells'
import { HeatmapChartLegend } from './heatmap-chart-legend'
import { HeatmapChartPrepaint } from './heatmap-chart-prepaint'
import type {
	HeatmapChartAxesOptions,
	HeatmapChartProps,
	HeatmapMatrix,
} from './heatmap-chart-schema'
import { HeatmapChartTooltip } from './heatmap-chart-tooltip'
import { useHeatmapChart } from './use-heatmap-chart'

/** The defaults of the axes of a heatmap: each axis writes its labels with `String`. @internal */
const NO_AXES: HeatmapChartAxesOptions = {}

/**
 * The mark under the pointer anywhere on the grid: the one series, whole. A
 * heatmap reads a cell at each point of its plot, so the pointer is always on
 * data. The mark never changes across the cells, so a move from cell to cell
 * renders no frame.
 *
 * @internal
 */
const GRID_MARK: ChartMarkRef = { series: 0, datum: null }

/** The mark hit test of the heatmap: the grid, at each point. @internal */
function gridMarkAt(): ChartMarkRef {
	return GRID_MARK
}

/** The cells that a click can pin, by the raw row and column of each. @internal */
function cellPins(keys: HeatmapMatrix['keys'], columns: ChartFocusTargets['points']): ChartPins {
	return {
		keys: keys.y.flatMap((row) => keys.x.map((col) => JSON.stringify([row, col]))),
		points: keys.y.flatMap((_, row) =>
			keys.x.map((_, col) => {
				const center = columns[col]?.[row]

				return center ? [center] : []
			}),
		),
	}
}

/**
 * A heatmap: a grid of cells across two categorical axes, each shaded by a
 * numeric value along a sequential color scale. The two-categorical member of
 * the chart family. It reuses the shared chart frame, band scales, and axis
 * chrome, and the same data-driven color scale the {@link ChoroplethChart}
 * shades regions with. Cells with no matching row take the neutral no-data
 * fill. A hover tooltip names the pointed cell, and a visually-hidden data table
 * carries full value parity for assistive tech.
 *
 * The plot is one tab stop. After focus, the left and right arrows move along
 * the columns. The up and down arrows move along the rows, and the tooltip
 * reads the cell under the cursor. Each step also speaks that cell through the
 * polite live region: its column, its row, and its value. Home and End jump to
 * the ends of the row, and Escape clears the cursor. Enter and Space fire
 * `onCellClick` for the cell under the cursor. A ring marks the cell under the
 * pointer or the cursor, also with the tooltip off, and `selectedCell` rings a
 * held pick.
 *
 * @remarks Rows pivot to the grid by their distinct `xKey` (columns) and `yKey`
 * (rows) values in first-seen order. The frame defaults to square-ish cells by
 * fitting its aspect to the grid shape, held between 1/2 and 4. Pass
 * `aspectRatio` to override. Under `animate` the colors wash in on mount
 * (column by column under `'sweep'`), and a data change crossfades each cell. A function-form context menu `items` receives the row-major
 * index of the cell under the pointer or the keyboard cursor:
 * `row * columns + col`.
 * @example
 * ```tsx
 * <HeatmapChart
 *   aria-label="Commits by day and hour"
 *   data={activity}
 *   series={[{ xKey: 'hour', yKey: 'day', colorKey: 'commits', colorRange: greens }]}
 * />
 * ```
 */
export function HeatmapChart<T>(props: HeatmapChartProps<T>) {
	const {
		data,
		series,
		width,
		height,
		aspectRatio,
		legend,
		tooltip,
		formatValue,
		axes = true,
		animate = false,
		onCellClick,
		selectedCell,
		className,
		title,
		subtitle,
		contextMenu,
		...name
	} = props

	const primary = series[0]

	// The bar's visibility and its announced axis follow the caller's `legend`
	// prop and the chart's own tier. Both read the container, not the plot,
	// because a side bar shrinks the plot. CSS draws the layout of a side bar, so
	// the first paint needs no width. A fixed `width` reads deterministically
	// (SSR, tests); otherwise the observer tracks the container.
	const { ref: containerRef, width: containerWidth } = useMeasuredWidth(width)

	// A side rail takes a share of a fixed width, so the plot measures the width
	// that remains. The answer reads the width alone, so it resolves before the
	// frame sizes the plot.
	const sharedWidth = legend !== false && rangeLegendBeside(legend, containerWidth)

	const {
		ref,
		textHostRef,
		frame,
		boxHeight,
		plot,
		matrix,
		cols,
		rows,
		cells,
		fills,
		cellBins,
		bins,
		thresholds,
		domain,
		ticks,
		titles,
		readout,
		format,
		focus,
		resolveCell,
		prepaint,
	} = useHeatmapChart(
		data,
		primary,
		width,
		height,
		aspectRatio,
		formatValue,
		containerWidth,
		sharedWidth,
		resolveOption(axes, NO_AXES),
	)

	// The frame stands the tooltip, the keyboard, and the hit layer down at spark.
	const { show, trigger } = resolveTooltip(tooltip)

	const menuReadsMark = useChartMenuReadsMark(contextMenu)

	// The root measures its width for the rail, and hosts the row label text.
	const rootRef = useComposedRefs(containerRef, textHostRef)

	const rangeLegend = resolveRangeLegend(legend, containerWidth, boxHeight)

	const showLegend = rangeLegend.show && domain !== null && bins.length > 0

	const selected = cellIndex(matrix.keys.x, matrix.keys.y, selectedCell)

	// The selected cell as the frame's held selection, so the keyboard cursor
	// says "selected" on it and speaks a pick.
	const selectedCells = useMemo(() => (selected === null ? null : new Set([selected])), [selected])

	// The pointer reports a cell by its row-major index. A click names the cell by
	// its two keys and its matrix position.
	const reportCell = useStableEvent((index: number, press: ChartPress) => {
		const row = Math.floor(index / cols)

		const col = index % cols

		const x = matrix.keys.x[col]

		const y = matrix.keys.y[row]

		if (x !== undefined && y !== undefined) onCellClick?.({ x, y }, [row, col], press)
	})

	// Its column and its row name a cell. The readout has one category for
	// each column, so it cannot name a cell. The context menu reads this name while
	// it renders, so it is a plain function and not a stable event.
	const nameCell = (index: number) => {
		const x = matrix.columns[index % cols]

		const y = matrix.rows[Math.floor(index / cols)]

		return x === undefined || y === undefined ? null : `${x}, ${y}`
	}

	// A keyboard stop speaks its one cell: the column, the row, and the value.
	const describeCell = useStableEvent((index: number) => {
		const name = nameCell(index)

		const value = matrix.values[Math.floor(index / cols)]?.[index % cols]

		return name === null ? null : `${name}: ${readoutCell(value, format)}`
	})

	return (
		<HeatmapFocusProvider>
			<ChartFrame
				{...name}
				ref={ref}
				textHostRef={rootRef}
				frame={frame}
				title={title}
				subtitle={subtitle}
				legend={
					showLegend &&
					domain && (
						<HeatmapChartLegend
							colorRange={primary?.colorRange ?? []}
							domain={domain}
							format={format}
							label={primary?.colorName}
							bins={bins.length}
							thresholds={thresholds}
							values={matrix.values}
							cols={cols}
							aside={rangeLegend.aside}
							orientation={rangeLegend.orientation}
						/>
					)
				}
				legendPlacement={rangeLegend.placement}
				rail
				readout={readout}
				tooltip={show}
				customTooltip={
					<HeatmapChartTooltip
						plotRef={ref}
						columns={matrix.columns}
						rows={matrix.rows}
						values={matrix.values}
						format={format}
						fills={fills}
					/>
				}
				focus={focus}
				describePoint={describeCell}
				describeTarget={(index) => ({ index, series: null, label: nameCell(index) })}
				onActivate={onCellClick ? reportCell : undefined}
				selected={selectedCells}
				className={className}
				contextMenu={contextMenu}
				fullscreen={<HeatmapChart {...props} />}
				prepaint={prepaint && <HeatmapChartPrepaint sides={prepaint} />}
			>
				{frame.tier !== 'spark' && (
					<>
						<ChartAxis axis="y" plot={plot} ticks={ticks.y} />

						<ChartAxis axis="x" plot={plot} ticks={ticks.x} line={false} />

						<ChartAxisTitles titles={titles} />
					</>
				)}

				<HeatmapChartCells
					cells={cells}
					cols={cols}
					fills={fills}
					cellBins={cellBins}
					animate={animate}
				/>

				<HeatmapProbedRings cells={cells} cellBins={cellBins} />

				<HeatmapCellRings cells={cells} selected={selected} />

				{/* The whole plot reads a cell, so the layer snaps. */}
				{readsPointer({ tooltip: show, menu: menuReadsMark, onPress: onCellClick }) &&
					rows > 0 &&
					cols > 0 && (
						<ChartHitArea
							plot={plot}
							resolve={resolveCell}
							markAt={markTargetAt(gridMarkAt)}
							trigger={show ? trigger : undefined}
							snaps
							pins={() => cellPins(matrix.keys, focus.points)}
							onIndexClick={onCellClick ? reportCell : undefined}
						/>
					)}
			</ChartFrame>
		</HeatmapFocusProvider>
	)
}
