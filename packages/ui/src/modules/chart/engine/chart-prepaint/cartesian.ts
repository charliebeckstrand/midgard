/**
 * The scene of a vertical cartesian chart for the prepaint ({@link
 * prepaintSteps}): the parts of the measured drawing, as plain data with the
 * coordinates of one box size. The prepaint fits each coordinate across the
 * sizes of a step, and `ChartPrepaint` draws the fitted scene.
 *
 * The scene holds the chrome of the drawing, the marks of the chart, and the
 * text of the plot, in the order of the measured drawing: the gridlines, the
 * axes, the axis titles, the marks, the reference rules and their labels, the
 * point labels, and the callouts. The prepaint draws no pointer layer, which
 * comes with the measure.
 */

import { cn } from '../../../../core/cn'
import { k } from '../../../../recipes/kata/chart'
import { getOrCompute } from '../../../../utilities/get-or-compute'
import type { ChartAxisTick } from '../chart-axes/axis'
import type { CartesianDrawing } from '../chart-cartesian/drawing'
import { inkClass, rawColor, resolvePaint } from '../chart-color/paint'
import { BAND_LABEL_HEIGHT, GUTTER_GAP } from '../chart-constants'
import { findOccupants, RULE_BREAKS } from '../chart-geometry/occupancy'
import { rulePieces } from '../chart-geometry/rule'
import { type Vec, valueRule } from '../chart-orientation'
import type { PlotText, PlotTextFrame, PlotTextMarks } from '../chart-plot-text'
import { type ChartReferenceLine, isCallout } from '../chart-reference'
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
import { type TextAlign, textPart } from './text'

/**
 * What the marks of a chart give the prepaint in a drawing: their parts, the
 * text that they place themselves, and what they put in the plot before the
 * frame places its text. The text of the marks, such as the bar values, draws
 * with the text of the frame, so a prepaint of the marks alone draws neither.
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
		list.map((tick) => [tick.key, drawing.dates ? '' : tick.label, tick.rotate, tick.lines])

	return JSON.stringify([
		drawing.tier === 'spark',
		drawing.axes,
		ticks(drawing.valueTicks),
		ticks(drawing.value2Ticks),
		ticks(drawing.bandTicks),
		drawing.titles.map((title) => [title.text, title.rotate]),
		drawing.gridPositions.length,
		drawing.categoryGridPositions.length,
		drawing.categoryBaseline === undefined,
		// The value domains: a nice domain changes with the tick target, also where
		// no tick draws.
		drawing.drawn.map((entry) => [entry.meta.index, entry.scale && domainKey(entry.scale)]),
	])
}

/**
 * The key of a value domain. A ceiling past the top of the box of the lines
 * ({@link boxCeiling}) is the exact room that the value labels take past the
 * data. It changes with the size, but each position on the scale stays affine
 * in the size, so the key names it and not its value. The fit check of the
 * steps finds where the ceiling changes to a tick, or the room stops.
 *
 * @internal
 */
function domainKey(scale: ValueScale): [number, number | 'room'] {
	const [low, high] = scale.domain

	return [low, boxCeiling(scale) === high ? high : 'room']
}

/** The label of an axis tick at a point. A date label draws no text. @internal */
function tickLabel(tick: ChartAxisTick, at: Vec, align: TextAlign, dates: boolean): ScenePart {
	return textPart(at, {
		role: 'tick',
		text: dates ? '' : tick.label,
		lines: dates ? null : (tick.lines ?? null),
		align,
		rotate: tick.rotate ?? 0,
		leading: BAND_LABEL_HEIGHT,
	})
}

/** The alignment of a value label: beside its gridline, toward the plot. @internal */
const VALUE_START: TextAlign = { anchor: 'end', baseline: 'central' }

/** The alignment of a label of the secondary value axis, past the end of the plot. @internal */
const VALUE_END: TextAlign = { anchor: 'start', baseline: 'central' }

/** The alignment of an axis title, centered on its point. @internal */
const TITLE: TextAlign = { anchor: 'middle', baseline: 'central' }

/**
 * The chrome of a vertical drawing, in the order that `ChartCartesianAxes`
 * draws it: the gridlines, the dividers, the value axes, the category axis,
 * and the axis titles.
 *
 * @internal
 */
function axisParts(drawing: CartesianDrawing): ScenePart[] {
	const { plot } = drawing

	const rules = [
		...drawing.gridPositions.map((at) => rulePart('grid', 'x', valueRule('vertical', plot, at))),
		...drawing.categoryGridPositions.map((at) =>
			rulePart('divider', 'y', valueRule('horizontal', plot, at)),
		),
	]

	if (!drawing.axes) return rules

	return [...rules, ...valueAxisParts(drawing), ...bandAxisParts(drawing), ...titleParts(drawing)]
}

/** The labels of the value axes: the primary at the start, the secondary at the end. @internal */
function valueAxisParts({ plot, ...drawing }: CartesianDrawing): ScenePart[] {
	const start = drawing.valueScale ? drawing.valueTicks : []

	const end = drawing.value2Scale ? drawing.value2Ticks : []

	return [
		...start.map((tick) =>
			tickLabel(tick, { x: plot.x - GUTTER_GAP, y: tick.at }, VALUE_START, false),
		),
		...end.map((tick) =>
			tickLabel(tick, { x: plot.x + plot.width + GUTTER_GAP, y: tick.at }, VALUE_END, false),
		),
	]
}

/** The alignment of a category label: hung below the axis, or tilted to end at its point. @internal */
function bandAlign(tick: ChartAxisTick): TextAlign {
	return tick.rotate
		? { anchor: 'end', baseline: 'middle' }
		: { anchor: tick.anchor ?? 'middle', baseline: 'hanging' }
}

/** The axis line of the category axis and its labels. @internal */
function bandAxisParts(drawing: CartesianDrawing): ScenePart[] {
	const { plot, floor } = drawing

	if (drawing.bandPositions.length === 0) return []

	const line = drawing.categoryBaseline ?? floor

	return [
		rulePart('axis', 'x', {
			from: { x: plot.x, y: line },
			to: { x: plot.x + plot.width, y: line },
		}),
		...drawing.bandTicks.map((tick) =>
			tickLabel(tick, { x: tick.at, y: floor + GUTTER_GAP }, bandAlign(tick), drawing.dates),
		),
	]
}

/** The axis titles. @internal */
function titleParts(drawing: CartesianDrawing): ScenePart[] {
	return drawing.titles.map((title) =>
		textPart(title, {
			role: 'title',
			text: title.text,
			lines: null,
			align: TITLE,
			rotate: title.rotate,
			leading: 0,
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
	reference: readonly ChartReferenceLine[],
	text: PlotText,
): ScenePart[] {
	const labels = text.referenceLabels?.flatMap((label) => (label ? [label] : [])) ?? []

	const texts = findOccupants(text.space, RULE_BREAKS)

	return referenceSpans(frame, reference).flatMap(({ line, from, to }) => {
		const length = Math.hypot(to.x - from.x, to.y - from.y)

		const breaks = ruleBreaks(from, to, labels, text.points ?? [], texts)

		const look = { paint: referencePaint(line), dashed: line.dashed !== false }

		return rulePieces(length, breaks).map((piece) =>
			referencePart({ from: along(from, to, piece.from), to: along(from, to, piece.to) }, look),
		)
	})
}

/** The standing reference labels, aligned with `reference`. @internal */
function referenceLabelParts(
	reference: readonly ChartReferenceLine[],
	text: PlotText,
): ScenePart[] {
	return (text.referenceLabels ?? []).flatMap((label, index) => {
		const line = reference[index]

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
	reference: readonly ChartReferenceLine[] | undefined,
	text: PlotText,
	selected: ReadonlySet<number> | null,
): ScenePart[] {
	const lines = reference ?? []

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
	return JSON.stringify(parts, (key, value) =>
		key === 'at' || key === 'base' || key === 'line' ? undefined : value,
	)
}

/**
 * The scene of a vertical cartesian chart at each size, for the step search:
 * the chrome of the drawing, the marks that the chart gives it, and the text
 * that `text` places on them. The key of each size holds the decisions of the
 * drawing and the parts of the marks and of the text.
 *
 * @param source - The drawing at each size, as the hook lays it out.
 * @param marks - The marks of the chart in a drawing, or `null` where its
 * marks have no prepaint.
 * @param text - The text of the plot on the marks, or `undefined` for none.
 * With none, the scene also drops the own text of the marks, such as bar values.
 * @internal
 */
export function cartesianScene(
	source: CartesianPrepaint,
	marks: (drawing: CartesianDrawing) => PrepaintMarks | null,
	text?: (drawing: PrepaintDrawing, marks: PrepaintMarks) => ScenePart[],
): PrepaintSource<ScenePart> {
	// The search reads a size again to fit the step that it found there.
	const byKey = new Map<string, PrepaintFrame<ScenePart> | null>()

	const build = (width: number, height: number) => {
		const drawing = source.drawingAt(width, height)

		const drawn = marks(drawing)

		if (!drawn) return null

		const parts = [
			...drawn.parts,
			...(text ? [...(drawn.text ?? []), ...text(drawing, drawn)] : []),
		]

		return {
			key: drawingKey(drawing) + partsKey(parts),
			scene: [...axisParts(drawing), ...parts],
		}
	}

	const sceneAt = (width: number, height: number) =>
		getOrCompute(byKey, `${width}:${height}`, () => build(width, height))

	return {
		heightAt: source.heightAt,
		keyAt: (width) => {
			const height = source.heightAt(width)

			return sceneAt(width, height)?.key ?? drawingKey(source.drawingAt(width, height))
		},
		sceneAt,
	}
}
