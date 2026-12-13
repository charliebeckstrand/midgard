'use client'

import { useComposedRefs } from 'motion/react'
import type { Ref } from 'react'
import { useCallback, useMemo } from 'react'
import { useHydrated } from '../../../hooks/use-hydrated'
import { useStableValue } from '../../../hooks/use-stable-value'
import { COMPACT_WIDTH, SPARK_HEIGHT, SPARK_WIDTH } from '../../../plot/tier'
import type { FrameSizing, PlotFrameRef } from '../../../plot/use-plot-frame'
import { resolveFrameSizing, usePlotFrame } from '../../../plot/use-plot-frame'
import { useLocale } from '../../../providers/locale/context'
import { clamp } from '../../../utilities/clamp'
import type { BinScale, ColorBin } from '../../../utilities/color-scale'
import { resolveBinScale, valueExtent } from '../../../utilities/color-scale'
import { readoutFormat } from '../../../utilities/format-number'
import { once } from '../../../utilities/once'
import type { ChartAxisTick } from '../engine/chart-axes/axis'
import { LABEL_CHAR_WIDTH, TICK_CHAR_WIDTH } from '../engine/chart-constants'
import type { ChartAspectRatio } from '../engine/chart-frame/sizing'
import { chartAspectRatio, chartFrameSizing } from '../engine/chart-frame/sizing'
import type { HeatmapBox, HeatmapCell, HeatmapText } from '../engine/chart-geometry/heatmap'
import { cellAt, heatmapCells, heatmapPlane } from '../engine/chart-geometry/heatmap'
import { gutterLabelRoom } from '../engine/chart-label-fit'
import type { ChartAxisTitlePlacement } from '../engine/chart-layout'
import type { PlotRect } from '../engine/chart-orientation'
import type { PrepaintSource } from '../engine/chart-prepaint/engine'
import type { HeatmapContent } from '../engine/chart-prepaint/heatmap'
import { heatmapScenes } from '../engine/chart-prepaint/heatmap'
import type { ScenePart } from '../engine/chart-prepaint/prepaint'
import { usePrepaint } from '../engine/chart-prepaint/use-prepaint'
import type { BandScale } from '../engine/chart-scale'
import { readoutCell, readoutRow } from '../engine/chart-series'
import { TICK_TEXT_STYLE } from '../engine/chart-text-width'
import { chartPolicy, findStepWidth } from '../engine/chart-tier'
import { useChartFullscreen } from '../engine/context'
import type { ChartReadout, ChartReadoutSource } from '../engine/types'
import type { ChartFrameBox } from '../engine/use-chart-frame-sizing'
import { ladderBox } from '../engine/use-chart-frame-sizing'
import type { ChartFocusTargets } from '../engine/use-chart-keyboard'
import { useChartTextWidth } from '../engine/use-chart-text-width'
import type {
	HeatmapChartAxesOptions,
	HeatmapChartProps,
	HeatmapMatrix,
} from './heatmap-chart-schema'
import { resolveMatrix, sameHeatmapSeries } from './heatmap-chart-schema'

/**
 * The widest default ratio, 4. A box at the compact width then stands at the
 * spark height, so a wide grid in a framed box never draws as a spark strip.
 *
 * @internal
 */
const MAX_GRID_RATIO = COMPACT_WIDTH / SPARK_HEIGHT

/** No labels to measure. @internal */
const NO_LABELS: readonly string[] = []

/** The matrix of a heatmap with no series. @internal */
const EMPTY_MATRIX: HeatmapMatrix = {
	columns: [],
	rows: [],
	keys: { x: [], y: [] },
	kinds: { x: 'names', y: 'names' },
	values: [],
}

/** The tallest default ratio: a tall grid draws at most twice as tall as it is wide. @internal */
const MIN_GRID_RATIO = 1 / 2

/**
 * The default ratio of the frame: the shape of the grid, so that the cells read
 * square-ish, held between {@link MIN_GRID_RATIO} and {@link MAX_GRID_RATIO}.
 * One row of 24 cells therefore draws at 4, not 24. An empty grid takes 16/9.
 *
 * @internal
 */
function gridRatio(cols: number, rows: number): ChartAspectRatio {
	return cols > 0 && rows > 0 ? clamp(cols / rows, MIN_GRID_RATIO, MAX_GRID_RATIO) : '16/9'
}

/**
 * The visually-hidden data table's readout: one value per cell, with the
 * `colorName` of the value in the corner.
 *
 * @internal
 */
function heatmapReadout(
	matrix: HeatmapMatrix,
	format: (value: number) => string,
	colorName: string | undefined,
): ChartReadout {
	return {
		corner: colorName,
		categories: matrix.columns,
		rows: matrix.rows.map((label, row) =>
			readoutRow(
				label,
				matrix.columns.map((_, col) => readoutCell(matrix.values[row]?.[col], format)),
			),
		),
	}
}

/**
 * The keyboard stops of the grid. Each column is a category, and each row is a
 * stop at the cell center. The band arrows therefore walk the columns, and the
 * value arrows walk the rows. Each stop writes its row-major cell index.
 *
 * @internal
 */
function heatmapFocus(
	cols: number,
	rows: number,
	xBand: BandScale,
	yBand: BandScale,
): ChartFocusTargets {
	const points = Array.from({ length: cols }, (_, col) =>
		Array.from({ length: rows }, (_, row) => ({ x: xBand.center(col), y: yBand.center(row) })),
	)

	const indices = Array.from({ length: cols }, (_, col) =>
		Array.from({ length: rows }, (_, row) => row * cols + col),
	)

	return { points, indices }
}

/**
 * The height of the box that the chart owns before a side rail takes its
 * share. It is a fixed height, the height of a free-form box, or the whole
 * width over the ratio. The rail cannot move it.
 *
 * @internal
 */
function resolveBoxHeight(
	sizing: FrameSizing,
	boxWidth: number,
	containerHeight: number,
	frameHeight: number,
): number {
	switch (sizing.mode) {
		case 'fixed':
			return sizing.height
		case 'fill':
			return containerHeight
		case 'aspect':
			return boxWidth / sizing.ratio
		default:
			return frameHeight
	}
}

/** Everything {@link HeatmapChart} derives from its props once measured. @internal */
export type HeatmapChartModel = {
	/** Attach to the plot region, so that the frame measures it. */
	ref: PlotFrameRef
	/** Attach to an element around the plot, so that the axis labels measure in its font. */
	textHostRef: Ref<HTMLDivElement>
	/**
	 * The box that the chart passes to `ChartFrame`. Its `tier` and its
	 * `sparkWidth` read the box that the chart owns, before a side rail takes
	 * its share, and the tier is `undefined` before the box has a width.
	 */
	frame: ChartFrameBox
	/**
	 * The height of the box that the chart owns before a side rail takes its
	 * share. The rail cannot move it, so the tier and the rail read it.
	 */
	boxHeight: number
	plot: PlotRect
	matrix: HeatmapMatrix
	cols: number
	rows: number
	cells: HeatmapCell[]
	fills: (string | null)[]
	cellBins: (number | null)[]
	bins: ColorBin[]
	/** The class edges the cells are binned by under `'quantile'`; absent under `'linear'`. */
	thresholds: number[] | undefined
	domain: [number, number] | null
	ticks: { x: ChartAxisTick[]; y: ChartAxisTick[] }
	/** The axis titles that the plane has room for. */
	titles: ChartAxisTitlePlacement[]
	readout: ChartReadoutSource | null
	format: (value: number) => string
	/** The keyboard stops, one per cell. */
	focus: ChartFocusTargets
	/** Maps a frame point to the row-major index of its cell, or `null` off the grid. */
	resolveCell: (x: number, y: number) => number | null
	/**
	 * The scene at each size of each side of the spark width, for the drawing
	 * before the box is measured ({@link HeatmapSides}). It is `null` once the
	 * box is measured ({@link usePrepaint}), for a chart that mounts after
	 * hydration, and where the box does not follow its width.
	 */
	prepaint: HeatmapSides | null
}

/**
 * The prepaint scene of each side of the spark width. The tier reads the box
 * of the chart, and a side rail narrows the plot. Thus a framed plot can be
 * narrower than a spark plot, and a query on the plot cannot tell the two
 * apart. The frame shows one side by the width of the chart.
 *
 * @internal
 */
export type HeatmapSides = {
	sparkWidth: number
	/** The scene of each layer of the framed side ({@link heatmapScenes}). */
	framed: PrepaintSource<ScenePart>[]
	/** The scene of each layer of the spark side. */
	spark: PrepaintSource<ScenePart>[]
}

/**
 * The prepaint scenes of a heatmap: the plane at each size of the plot, with
 * the axes on the framed side where `axes` draw them, and with none on the
 * spark side. The framed side shows only where the chart is at the spark width
 * or wider. A side rail then takes a part of that width, so the plot of the
 * framed side can be narrower than the spark width of the chart. It is never
 * narrower than {@link SPARK_WIDTH}, so a narrower plot draws no labels there,
 * and takes no steps of its own.
 *
 * @internal
 */
function heatmapSides(
	content: HeatmapContent & { text: HeatmapText; axes: boolean } & Pick<
			HeatmapBox,
			'priority' | 'titles'
		>,
	sizing: FrameSizing,
	sparkWidth: number,
): HeatmapSides {
	const heightAt = (width: number) => resolveFrameSizing(sizing, width, 0).height

	const side = (spark: boolean) =>
		heatmapScenes(
			{
				heightAt,
				planeAt: (width, height) =>
					heatmapPlane(content.grid, content.text, {
						width,
						height,
						fit: ladderBox(sizing, width, height),
						axes: content.axes && !spark && width >= SPARK_WIDTH,
						priority: content.priority,
						titles: content.titles,
					}),
			},
			content,
			content.axes && !spark,
		)

	return { sparkWidth, framed: side(false), spark: side(true) }
}

/**
 * The heatmap's orchestration: the pivot, container sizing, sequential scale,
 * band scales, cells, fills, ticks, readout, and keyboard stops. Kept off the
 * component so its render stays a thin assembly of these parts.
 *
 * @remarks Destructure `ref` where you call the hook. The compiler then does
 * not read the other fields as refs.
 * @internal
 */
export function useHeatmapChart<T>(
	data: T[],
	series: HeatmapChartProps<T>['series'][number] | undefined,
	width: number | undefined,
	height: number | undefined,
	aspectRatio: HeatmapChartProps<T>['aspectRatio'],
	formatValue: HeatmapChartProps<T>['formatValue'],
	/** The measured width of the whole chart, rail included; `0` before it lands. */
	containerWidth: number,
	/** A side rail shares the width with the plot, so the plot measures its own. */
	sharedWidth: boolean,
	/** The axes of the caller, or `null` where `axes={false}` draws no labels. */
	axes: HeatmapChartAxesOptions | null,
): HeatmapChartModel {
	// A series literal is a new object on each render of the caller. It is held
	// while its fields keep their values, so the grid memos below hold through a
	// parent render.
	const primary = useStableValue(series, sameHeatmapSeries)

	const formatX = axes?.x?.format

	const formatY = axes?.y?.format

	const priority = axes?.priority

	const xTitle = axes?.x?.title

	const yTitle = axes?.y?.title

	// The titles are held by their texts, so the plane memo holds on a parent render.
	const titles = useMemo(() => ({ x: xTitle, y: yTitle }), [xTitle, yTitle])

	const matrix = useMemo(
		(): HeatmapMatrix =>
			primary
				? resolveMatrix(data, primary, { x: { format: formatX }, y: { format: formatY } })
				: EMPTY_MATRIX,
		[data, primary, formatX, formatY],
	)

	const cols = matrix.columns.length

	const rows = matrix.rows.length

	// Fit the frame to the grid so cells read square-ish; the reserved gutter and
	// axis band shave it a touch, which is fine for a categorical key. An explicit
	// `aspectRatio` is not bounded. The copy in the fullscreen dialog takes the
	// ratio of the panel, as a grid can be taller than the panel.
	const ratio = chartAspectRatio(aspectRatio, gridRatio(cols, rows), useChartFullscreen())

	const sizing = chartFrameSizing(height, ratio)

	const {
		ref,
		width: frameWidth,
		height: frameHeight,
		reserve,
		containerHeight,
	} = usePlotFrame(width, sizing, sharedWidth)

	const fill = sizing.mode === 'fill'

	// A side rail narrows the plot, and a ratio then shortens it. A tier read off
	// the plot could drop to spark, shed the rail, grow back, and show the rail
	// again, with no end. The tier and the rail therefore read the box that the
	// chart owns before the rail takes its share: the whole width, and the height
	// that the ratio or the free-form box gives it. The tier reads that box at
	// the floor of its width on the ladder ({@link ladderBox}).
	const boxHeight = resolveBoxHeight(sizing, containerWidth, containerHeight, frameHeight)

	// Spark strips the heatmap to its bare cells: the frame drops the labels, the
	// rail, the readout, and the pointer. The cells, the accessible name, and the
	// data table still carry the values of the grid. The heatmap draws no value
	// axis, so the tick budget of the policy does not apply. Before the box has a
	// width, the tier stays open, so the rail keeps its place for the first
	// measure of the plot.
	const tierBox = ladderBox(sizing, containerWidth, boxHeight, width)

	const tier = containerWidth > 0 ? chartPolicy(tierBox.width, tierBox.height).tier : undefined

	// Before the box has a width, the frame paints the chrome of both sides of the
	// spark width, and a container query shows one. A box whose height also waits
	// for the measure reads as spark at each width, so it gets no spark width.
	const isSparkAt = (chartWidth: number) => {
		const box = ladderBox(sizing, chartWidth, resolveBoxHeight(sizing, chartWidth, 0, 0), width)

		return chartPolicy(box.width, box.height).tier === 'spark'
	}

	const sparkWidth = tier === undefined ? findStepWidth(isSparkAt) : undefined

	const spark = tier === 'spark'

	// The extent and the quantile thresholds read the same cells, so the grid is
	// flattened once. Each did its own pass over every row before this.
	const values = useMemo(() => matrix.values.flat().filter((value) => value !== null), [matrix])

	// `colorDomain` applies to linear binning. Quantile bins cut the data, so the
	// bar spans the data extent, where the bins sit.
	const domain = useMemo(
		() => valueExtent(values, primary?.binning === 'quantile' ? undefined : primary?.colorDomain),
		[values, primary],
	)

	// One resolution yields both the painted bins and the assignment the cells
	// read, so the fills and the legend cannot disagree on where the buckets fall.
	// `MapPlat` resolves its own through the same `resolveBinScale`.
	const { bins, thresholds, assign } = useMemo(
		(): BinScale =>
			domain && primary
				? resolveBinScale(values, domain, primary.colorRange, primary.bins, primary.binning)
				: { bins: [], assign: () => null },
		[domain, primary, values],
	)

	// The spark tier and `axes={false}` draw no labels, so they measure none.
	const drawAxes = axes !== null && !spark

	// The labels are proportional text, so each takes the width that it draws
	// at. A label wider than its room is cut with an ellipsis. The tooltip and
	// the data table show the full label. A row name cuts to the room of the
	// gutter ({@link gutterLabelRoom}), so the measure gives its cut.
	// The labels fit the box at the floor of the width on the ladder.
	const fit = ladderBox(sizing, frameWidth, frameHeight, width)

	const rowText = useChartTextWidth(
		drawAxes ? matrix.rows : NO_LABELS,
		TICK_TEXT_STYLE,
		LABEL_CHAR_WIDTH,
		gutterLabelRoom(fit.width),
	)

	const columnText = useChartTextWidth(
		drawAxes ? matrix.columns : NO_LABELS,
		TICK_TEXT_STYLE,
		TICK_CHAR_WIDTH,
	)

	const text: HeatmapText = useMemo(
		() => ({ rows: rowText.cut, columns: columnText.cut }),
		[rowText.cut, columnText.cut],
	)

	// Memoized so their identity holds across a re-render with unchanged data;
	// otherwise a fresh plane every render defeats the `cells`/`cellBins`/`fills`
	// memos below, which key off it.
	const plane = useMemo(
		() =>
			heatmapPlane(matrix, text, {
				width: frameWidth,
				height: frameHeight,
				fit: { width: fit.width, height: fit.height },
				axes: drawAxes,
				priority,
				titles,
			}),
		[matrix, text, frameWidth, frameHeight, fit.width, fit.height, drawAxes, priority, titles],
	)

	const { plot, xBand, yBand } = plane

	// The columns fit by their whole widths, so the measure cannot feed back.
	// Then each column label that draws cuts to the room of the fit by its
	// measure, as the labels of a vertical chart do.
	const columnLines = useMemo(
		() => plane.ticks.x.map((tick) => matrix.columns[Number(tick.key)] ?? ''),
		[plane, matrix],
	)

	const columnLine = useChartTextWidth(
		columnLines,
		TICK_TEXT_STYLE,
		TICK_CHAR_WIDTH,
		plane.fits.x?.width,
	)

	const ticks = useMemo(
		() => ({
			x: plane.ticks.x.map((tick, index) => ({
				...tick,
				label: columnLine.fit(columnLines[index] ?? ''),
			})),
			y: plane.ticks.y,
		}),
		[plane, columnLine, columnLines],
	)

	const textHostRef = useComposedRefs(rowText.hostRef, columnText.hostRef, columnLine.hostRef)

	const cells = useMemo(() => heatmapCells(matrix.values, xBand, yBand), [matrix, xBand, yBand])

	// Bin per cell, index-aligned with `cells` (row-major): the class a finite
	// value lands in, `null` for a no-data cell. The legend dims against it.
	const cellBins = useMemo(
		() =>
			cells.map((cell) => (cell.value === null || bins.length === 0 ? null : assign(cell.value))),
		[cells, bins, assign],
	)

	// Fill per cell from its bin: the bin's color, or `null` for the neutral
	// no-data fill.
	const fills = useMemo(
		() => cellBins.map((bin) => (bin === null ? null : (bins[bin]?.color ?? null))),
		[cellBins, bins],
	)

	// The default writes numbers in the ambient locale, as a cartesian chart does.
	const { locale } = useLocale()

	const format = formatValue ?? readoutFormat(locale)

	// A cached thunk ({@link ChartReadoutSource}). The data table and the context
	// menu's CSV actions call it. It holds while the matrix, the format, and the
	// value name hold, so a parent render formats no cell again.
	const colorName = primary?.colorName

	const readout = useMemo(
		() => (cols > 0 && rows > 0 ? once(() => heatmapReadout(matrix, format, colorName)) : null),
		[cols, rows, matrix, format, colorName],
	)

	// A chart that mounts after hydration measures before its first paint, so it
	// lays out no prepaint. A box that fills its parent does not follow its width,
	// and a box with no spark width waits for the measure, so they take no
	// prepaint. No memo: the scenes hold only closures, and the frame runs the
	// step search once for the mount.
	const hydrated = useHydrated()

	const prepaints = !hydrated && !fill && sparkWidth !== undefined

	const prepainted = usePrepaint(frameWidth, prepaints)

	const prepaint =
		prepainted && sparkWidth !== undefined
			? heatmapSides(
					{ grid: matrix, text, fills, axes: axes !== null, priority, titles },
					sizing,
					sparkWidth,
				)
			: null

	const focus = useMemo(() => heatmapFocus(cols, rows, xBand, yBand), [cols, rows, xBand, yBand])

	// The pointer resolves to its cell through the band arithmetic, so a reader
	// aims at a cell without the marks repainting.
	const resolveCell = useCallback(
		(x: number, y: number) => {
			const cell = cellAt(x, y, xBand, yBand, cols, rows)

			return cell === null ? null : cell.row * cols + cell.col
		},
		[xBand, yBand, cols, rows],
	)

	return {
		ref,
		textHostRef,
		frame: {
			width: frameWidth,
			fixedWidth: width,
			height: frameHeight,
			reserve,
			fill,
			tier,
			sparkWidth,
		},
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
		titles: plane.titles,
		readout,
		format,
		focus,
		resolveCell,
		prepaint,
	}
}
