/**
 * The scene of a cartesian chart for the prepaint ({@link
 * prepaintSteps}): the parts of the measured drawing, as plain data with the
 * coordinates of one box size. The prepaint fits each coordinate across the
 * sizes of a step, and `ChartPrepaint` draws the fitted scene.
 *
 * The scene has two layers, in the order of the measured drawing. The drawing
 * holds the chrome and the marks: the gridlines, the axes, the axis titles,
 * and the marks. The text over it holds the bar values, the reference rules
 * and their labels, the point labels, and the callouts. The prepaint draws no
 * pointer layer, which comes with the measure.
 */

import { cn } from '../../../../core/cn'
import { inkClass, rawColor, resolvePaint } from '../../../../plot/color/paint'
import type { Vec } from '../../../../plot/coords'
import { k } from '../../../../recipes/kata/chart'
import { getOrCompute } from '../../../../utilities/get-or-compute'
import type { ChartAxisTick } from '../chart-axes/axis'
import type { CartesianDrawing } from '../chart-cartesian/drawing'
import { GUTTER_GAP } from '../chart-constants'
import { RULE_BREAKS, findOccupants } from '../chart-geometry/occupancy'
import { rulePieces } from '../chart-geometry/rule'
import type { ChartAxisTitlePlacement } from '../chart-layout'
import type { ChartOrientation, PlotRect } from '../chart-orientation'
import { crossOrientation, valueRule } from '../chart-orientation'
import type { PlotText, PlotTextFrame, PlotTextMarks } from '../chart-plot-text'
import type { ChartReferenceLine } from '../chart-reference'
import { isCallout } from '../chart-reference'
import { referencePaint, referenceSpans, ruleBreaks } from '../chart-reference-lines'
import type { ValueScale } from '../chart-scale'
import type { CartesianPrepaint, PrepaintDrawing } from '../use-chart-cartesian'
import { calloutPart } from './callout'
import type { PrepaintFrame, PrepaintSource } from './engine'
import { labelPart } from './label'
import { boxCeiling } from './lines'
import type { ScenePart } from './prepaint'
import { referencePart } from './reference'
import { rulePart } from './rule'
import type { TextAlign } from './text'
import { textPart } from './text'

/**
 * What the marks of a chart give the prepaint in a drawing: their parts, the
 * text that they place themselves, and what they put in the plot before the
 * frame places its text. The text of the marks, such as the bar values, draws
 * in the text layer with the text of the frame ({@link cartesianScenes}).
 * With no `focusPoints`, the callouts sit past the snap points of the
 * drawing.
 *
 * @internal
 */
export type PrepaintMarks = { parts: ScenePart[]; text?: ScenePart[] } & Partial<PlotTextMarks>

/**
 * The key of the decisions of a drawing: the parts that it lays out, not
 * where. Two sizes with the same key draw the same parts, so the prepaint fits
 * one scene across them.
 *
 * @internal
 */
function drawingKey(drawing: CartesianDrawing): string {
	const ticks = (list: ChartAxisTick[]) =>
		list.map((tick) => [tick.key, drawing.dates ? '' : tick.label, tick.anchor])

	return JSON.stringify([
		drawing.tier === 'spark',
		drawing.axes,
		ticks(drawing.valueTicks),
		ticks(drawing.value2Ticks),
		drawing.valueAxisLabels,
		ticks(drawing.bandTicks),
		drawing.titles.map((title) => [title.text, title.rotate]),
		drawing.gridPositions.length,
		drawing.categoryGridPositions.length,
		drawing.categoryBaseline === undefined,
		// The value domains: the headroom and the pins change a domain with the
		// size, also where no tick draws.
		drawing.drawn.map((entry) => [entry.meta.index, entry.scale && domainKey(entry.scale)]),
	])
}

/**
 * The key of a value domain. A ceiling past the top of the box of the lines
 * ({@link boxCeiling}) is the exact room that the value labels take past the
 * data. It changes with the size, but each position on the scale stays affine
 * in the size, so the key names it and not its value. A thinned axis can drop
 * the tick of a nice ceiling, and that ceiling then also keys as room. The fit
 * check of the steps finds where the ceiling changes to a tick, or the room
 * stops, so a run that holds both splits there.
 *
 * @internal
 */
function domainKey(scale: ValueScale): [number, number | 'room'] {
	const [low, high] = scale.domain

	return [low, boxCeiling(scale) === high ? high : 'room']
}

/** The alignment of a label of a y axis: beside the plot, toward it. @internal */
const Y_START: TextAlign = { anchor: 'end', baseline: 'central' }

/** The alignment of a label of a y axis past the end of the plot. @internal */
const Y_END: TextAlign = { anchor: 'start', baseline: 'central' }

/** The alignment of an axis title, centered on its point. @internal */
const TITLE: TextAlign = { anchor: 'middle', baseline: 'central' }

/**
 * The label of an axis tick at a point. A date label draws no text.
 *
 * @internal
 */
function tickLabel(tick: ChartAxisTick, at: Vec, align: TextAlign, dates: boolean): ScenePart {
	return textPart(at, { role: 'tick', text: dates ? '' : tick.label, align, rotate: 0 })
}

/** Where an axis draws, as `ChartAxis` takes it. @internal */
export type AxisPlace = {
	/** Whether the labels line the far side of the plot: the right, or the top. */
	far: boolean
	/** The position of the axis line across the axis, or `undefined` for its default. */
	baseline: number | undefined
	/** Whether the labels are dates, which wait for hydration. */
	dates: boolean
}

/**
 * The parts of a y axis, as `ChartAxis` draws it: a vertical line only at a
 * `baseline`, and the labels beside the plot.
 *
 * @internal
 */
export function yAxisParts(plot: PlotRect, ticks: ChartAxisTick[], place: AxisPlace): ScenePart[] {
	const x = place.far ? plot.x + plot.width + GUTTER_GAP : plot.x - GUTTER_GAP

	const line =
		place.baseline === undefined
			? []
			: [
					rulePart('axis', 'y', {
						from: { x: place.baseline, y: plot.y },
						to: { x: place.baseline, y: plot.y + plot.height },
					}),
				]

	return [
		...line,
		...ticks.map((tick) =>
			tickLabel(tick, { x, y: tick.at }, place.far ? Y_END : Y_START, place.dates),
		),
	]
}

/** The alignment of a label of an x axis: hung below the plot or set above it. @internal */
function xAlign(tick: ChartAxisTick, far: boolean): TextAlign {
	return { anchor: tick.anchor ?? 'middle', baseline: far ? 'auto' : 'hanging' }
}

/**
 * The parts of an x axis, as `ChartAxis` draws it: the axis line under the
 * plot where `line` holds, and the labels below the plot or above it.
 *
 * @internal
 */
export function xAxisParts(
	plot: PlotRect,
	ticks: ChartAxisTick[],
	place: AxisPlace & { line: boolean },
): ScenePart[] {
	const floor = plot.y + plot.height

	const lineY = place.baseline ?? floor

	const y = place.far ? plot.y - GUTTER_GAP : floor + GUTTER_GAP

	const line =
		place.line && !place.far
			? [
					rulePart('axis', 'x', {
						from: { x: plot.x, y: lineY },
						to: { x: plot.x + plot.width, y: lineY },
					}),
				]
			: []

	return [
		...line,
		...ticks.map((tick) =>
			tickLabel(tick, { x: tick.at, y }, xAlign(tick, place.far), place.dates),
		),
	]
}

/**
 * The chrome of a drawing, in the order that `ChartCartesianAxes` draws it: the
 * gridlines, the dividers, the value axes, the category axis, and the axis
 * titles. A horizontal drawing transposes the axes, as that part does.
 *
 * @internal
 */
function axisParts(drawing: CartesianDrawing): ScenePart[] {
	const { plot, orientation } = drawing

	const across = crossOrientation(orientation)

	const rules = [
		...drawing.gridPositions.map((at) =>
			rulePart('grid', alongAxis(orientation), valueRule(orientation, plot, at)),
		),
		...drawing.categoryGridPositions.map((at) => ({
			...rulePart('divider', alongAxis(across), valueRule(across, plot, at)),
			dashed: drawing.categorySeparator === 'dashed',
		})),
	]

	if (!drawing.axes) return rules

	return [
		...rules,
		...valueAxisParts(drawing),
		...bandAxisParts(drawing),
		...titleParts(drawing.titles),
	]
}

/** The axis that a value rule of an orientation runs along. @internal */
function alongAxis(orientation: ChartOrientation): 'x' | 'y' {
	return orientation === 'vertical' ? 'x' : 'y'
}

/**
 * The value axes that draw their labels: the primary at the start, and the
 * secondary on the far side. A vertical chart draws them as y axes, and a
 * horizontal chart as x axes with no line.
 *
 * @internal
 */
function valueAxisParts({ plot, orientation, ...drawing }: CartesianDrawing): ScenePart[] {
	const axis = (ticks: ChartAxisTick[], far: boolean) => {
		const place = { far, baseline: undefined, dates: false }

		return orientation === 'vertical'
			? yAxisParts(plot, ticks, place)
			: xAxisParts(plot, ticks, { ...place, line: false })
	}

	return [
		...(drawing.valueAxisLabels.y ? axis(drawing.valueTicks, false) : []),
		...(drawing.valueAxisLabels.y2 ? axis(drawing.value2Ticks, true) : []),
	]
}

/**
 * The category axis: an x axis under a vertical chart, with its line at the
 * zero rule or the floor, and a y axis beside a horizontal chart, with its
 * line only at the zero rule.
 *
 * @internal
 */
function bandAxisParts(drawing: CartesianDrawing): ScenePart[] {
	if (drawing.bandPositions.length === 0) return []

	const place = { far: false, baseline: drawing.categoryBaseline, dates: drawing.dates }

	return drawing.orientation === 'vertical'
		? xAxisParts(drawing.plot, drawing.bandTicks, { ...place, line: true })
		: yAxisParts(drawing.plot, drawing.bandTicks, place)
}

/** The axis titles. @internal */
export function titleParts(titles: readonly ChartAxisTitlePlacement[]): ScenePart[] {
	return titles.map((title) =>
		textPart(title, {
			role: 'title',
			text: title.text,
			align: TITLE,
			rotate: title.rotate,
		}),
	)
}

/** The point of a span `distance` along the rule from `from` to `to`. @internal */
function along(from: Vec, to: Vec, distance: number): Vec {
	return from.y === to.y ? { x: from.x + distance, y: from.y } : { x: from.x, y: from.y + distance }
}

/**
 * The pieces of each drawn reference rule, between its breaks, as the measured
 * rules break: for each standing label, each point marker on the rule, and
 * each bar value that it crosses ({@link ruleBreaks}).
 *
 * @internal
 */
function referenceParts(
	frame: PlotTextFrame,
	references: readonly ChartReferenceLine[],
	text: PlotText,
): ScenePart[] {
	const labels = text.referenceLabels?.flatMap((label) => (label ? [label] : [])) ?? []

	const texts = findOccupants(text.space, RULE_BREAKS)

	return referenceSpans(frame, references).flatMap(({ line, from, to }) => {
		const length = Math.hypot(to.x - from.x, to.y - from.y)

		const breaks = ruleBreaks(from, to, labels, text.points ?? [], texts)

		const look = { paint: referencePaint(line), dashed: line.dashed !== false }

		return rulePieces(length, breaks).map((piece) =>
			referencePart({ from: along(from, to, piece.from), to: along(from, to, piece.to) }, look),
		)
	})
}

/** The standing reference labels, aligned with `references`. @internal */
function referenceLabelParts(
	references: readonly ChartReferenceLine[],
	text: PlotText,
): ScenePart[] {
	return (text.referenceLabels ?? []).flatMap((label, index) => {
		const line = references[index]

		if (!label || !line) return []

		const paint = referencePaint(line)

		return [
			labelPart(label, {
				slot: 'chart-reference-label',
				className: cn(k.mark.label, inkClass(paint)),
				color: rawColor(paint),
				anchor: label.anchor,
				text: label.parts,
				valuePaint: line.valueColor === undefined ? undefined : resolvePaint(line.valueColor),
			}),
		]
	})
}

/**
 * The text of a plot as prepaint parts, in the order that the measured frame
 * draws it: the reference rules, their labels, the point labels, and then the
 * callouts, which draw over the whole drawing.
 *
 * @param selected - The rows of the held selection, or `null`. A callout off it
 * recedes.
 * @internal
 */
export function plotTextParts(
	frame: PlotTextFrame,
	references: readonly ChartReferenceLine[] | undefined,
	text: PlotText,
	selected: ReadonlySet<number> | null,
): ScenePart[] {
	const lines = references ?? []

	return [
		...referenceParts(frame, lines, text),
		...referenceLabelParts(lines, text),
		...text.pointLabels.map((label) =>
			labelPart(label, {
				slot: 'chart-value-label',
				className: cn(k.mark.label, label.fill),
				color: label.color,
				anchor: label.anchor,
				text: label.text,
			}),
		),
		...text.callouts.flatMap((callout) => {
			const line = lines[callout.index]

			return line && isCallout(line)
				? [calloutPart(callout, line, selected !== null && !selected.has(callout.row))]
				: []
		}),
	]
}

/**
 * The key of the parts of a scene: each part, less its coordinates. Two
 * sizes whose parts differ, such as a label that drops or flips its side,
 * take two steps. A path of the base size changes with the size, and the
 * reference of a callout can hold a React element, so the key leaves them
 * out. The index of the callout names it.
 *
 * @internal
 */
function partsKey(parts: readonly ScenePart[]): string {
	return JSON.stringify(parts.map(keyFields))
}

/** The fields of a part that {@link partsKey} puts in the key. @internal */
function keyFields(part: ScenePart) {
	switch (part.kind) {
		case 'lines': {
			const { at, base, ...fields } = part

			return fields
		}
		case 'callout': {
			const { at, line, ...fields } = part

			return fields
		}
		default: {
			const { at, ...fields } = part

			return fields
		}
	}
}

/** The drawing of a cartesian chart at one size, and its marks, or `null` where they have no prepaint. @internal */
type SceneLayout = { drawing: PrepaintDrawing; drawn: PrepaintMarks | null }

/**
 * The scene of one layer of a cartesian chart at each size, for the step
 * search. `layer` gives the parts of the layer at a size, or `null` for none.
 * The key of a size holds the decisions of the drawing and the parts of the
 * layer.
 *
 * @internal
 */
function layerSource(
	source: CartesianPrepaint,
	layoutAt: (width: number, height: number) => SceneLayout,
	layer: (drawing: PrepaintDrawing, drawn: PrepaintMarks) => ScenePart[] | null,
): PrepaintSource<ScenePart> {
	// The search reads a size again to fit the step that it found there.
	const bySize = new Map<string, PrepaintFrame<ScenePart> | null>()

	const sceneAt = (width: number, height: number) =>
		getOrCompute(bySize, `${width}:${height}`, () => {
			const { drawing, drawn } = layoutAt(width, height)

			const scene = drawn && layer(drawing, drawn)

			return scene && { key: drawingKey(drawing) + partsKey(scene), scene }
		})

	return {
		heightAt: source.heightAt,
		keyAt: (width) => {
			const height = source.heightAt(width)

			return sceneAt(width, height)?.key ?? drawingKey(layoutAt(width, height).drawing)
		},
		sceneAt,
	}
}

/** The two layers of the prepaint of a cartesian chart ({@link cartesianScenes}). @internal */
export type CartesianScenes = {
	drawing: PrepaintSource<ScenePart>
	text: PrepaintSource<ScenePart>
}

/**
 * The scenes of a cartesian chart at each size, for the step search, as two
 * layers that step apart. The drawing holds the chrome and the marks that the
 * chart gives it. The text holds the own text of the marks, such as the bar
 * values, and the text that `text` places on them. The text takes a new spot
 * at more widths than the marks, and a step of the text draws only the text,
 * so the drawing does not repeat at each of those widths. The two layers read
 * one layout at each size.
 *
 * @param source - The drawing at each size, as the hook lays it out.
 * @param marks - The marks of the chart in a drawing, or `null` where its
 * marks have no prepaint.
 * @param text - The text of the plot on the marks.
 * @internal
 */
export function cartesianScenes(
	source: CartesianPrepaint,
	marks: (drawing: CartesianDrawing) => PrepaintMarks | null,
	text: (drawing: PrepaintDrawing, marks: PrepaintMarks) => ScenePart[],
): CartesianScenes {
	const bySize = new Map<string, SceneLayout>()

	const layoutAt = (width: number, height: number) =>
		getOrCompute(bySize, `${width}:${height}`, () => {
			const drawing = source.drawingAt(width, height)

			return { drawing, drawn: marks(drawing) }
		})

	return {
		drawing: layerSource(source, layoutAt, (drawing, drawn) => [
			...axisParts(drawing),
			...drawn.parts,
		]),
		text: layerSource(source, layoutAt, (drawing, drawn) => {
			const parts = [...(drawn.text ?? []), ...text(drawing, drawn)]

			// A size with no text draws no step of the text.
			return parts.length > 0 ? parts : null
		}),
	}
}
