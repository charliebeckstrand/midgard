/**
 * The fit of the tick labels of a chart axis in its room, and the choice of
 * the axes that show labels. One principle decides both: an axis shows labels
 * that a reader can use, or no labels. It never shows a stub.
 *
 * The kind of an axis decides how its labels give way. An ordered axis
 * (numbers, dates, values) thins to every nth label, because a reader can
 * infer the labels between. A name axis (text categories) never thins,
 * because a reader cannot infer a name. Its labels cut to their room, and
 * each cut must stay legible and distinct.
 *
 * Each step is pure and reads only the widths that the cut gives. Thus the
 * same widths give the same answer on the server and in the browser. More
 * room never takes labels away: a fit that holds at one length holds at each
 * greater length.
 */

import type { ChartAxisTick } from './chart-axes/axis'
import {
	BAND_LABEL_HEIGHT,
	GUTTER_GAP,
	GUTTER_LABEL_ROOM,
	GUTTER_SHARE,
	LEGIBLE_CHARS,
} from './chart-constants'
import { type ChartTextCut, ELLIPSIS, graphemeEnds } from './chart-text-width'

/**
 * The kind of the labels of an axis. `'ordered'` labels (numbers, dates,
 * values) can thin, and `'names'` (text categories) can only cut.
 *
 * @internal
 */
export type ChartLabelKind = 'ordered' | 'names'

/** The labels of one axis, and the room that they have. @internal */
export type ChartLabelAxis = {
	kind: ChartLabelKind
	/** The labels in axis order. */
	labels: readonly string[]
	/**
	 * The length, in px, that the labels share: the span of the band centers,
	 * less the insets at its ends. Each label takes an equal share.
	 */
	length: number
	/**
	 * The room of a label across the axis, in px, where the labels stack along
	 * the axis, as in a y gutter. Absent where each label runs along the axis,
	 * as under an x axis.
	 */
	across?: number
}

/**
 * How the labels of an axis draw: every `step`th label, each cut to `width`
 * px. A whole label draws whole, as each label is at most `width`.
 *
 * @internal
 */
export type ChartLabelFit = { step: number; width: number }

/**
 * The step that thins `count` labels on an axis of `length` px, where each
 * label takes `footprint` px along the axis: `1` where each label fits.
 *
 * @internal
 */
export function thinStep(count: number, length: number, footprint: number): number {
	const fits = Math.max(1, Math.floor(length / Math.max(1, footprint)))

	return Math.max(1, Math.ceil(count / fits))
}

/**
 * The room, in px, of a name label in a y gutter of a frame of `frameWidth`
 * px: a share of the frame less the {@link GUTTER_GAP} to the plot, at most
 * {@link GUTTER_LABEL_ROOM}.
 *
 * @internal
 */
export function gutterLabelRoom(frameWidth: number): number {
	return Math.max(0, Math.min(GUTTER_LABEL_ROOM, frameWidth * GUTTER_SHARE - GUTTER_GAP))
}

/**
 * The fit of the labels of an axis in its room, or `undefined` where no fit
 * gives labels that a reader can use.
 *
 * - An ordered axis thins. It must show two labels, or its one label, and a
 *   stacked label must fit across the axis whole.
 * - A name axis shows each label. A label that is too wide cuts to its room,
 *   and each cut must keep {@link LEGIBLE_CHARS} characters that are not
 *   spaces, and differ from each other cut.
 *
 * @param cut - The cut of a text to a width, from the measure or the table of
 * text widths.
 * @internal
 */
export function labelFit(axis: ChartLabelAxis, cut: ChartTextCut): ChartLabelFit | undefined {
	const { kind, labels, length, across } = axis

	if (labels.length === 0) return { step: 1, width: 0 }

	const widest = labels.reduce(
		(max, label) => Math.max(max, cut(label, Number.POSITIVE_INFINITY).width),
		0,
	)

	const footprint = across === undefined ? widest + GUTTER_GAP : BAND_LABEL_HEIGHT

	const step = thinStep(labels.length, length, footprint)

	if (kind === 'ordered') {
		const shown = Math.ceil(labels.length / step)

		const fits = shown >= Math.min(2, labels.length) && (across === undefined || widest <= across)

		return fits ? { step, width: widest } : undefined
	}

	// A stacked name takes one row, so each row must hold its name. A name under
	// an x axis takes its share of the axis, less the gap to its neighbors.
	if (across !== undefined && step > 1) return undefined

	const room = across ?? length / labels.length - GUTTER_GAP

	return legible(labels, room, cut) ? { step: 1, width: Math.min(room, widest) } : undefined
}

/** A space, which a reader does not count as a character of a name. @internal */
const SPACE = /\s/g

/**
 * Whether each label, cut to `room`, keeps at least {@link LEGIBLE_CHARS}
 * characters that are not spaces, and no two cuts read the same where the
 * labels differ.
 *
 * @internal
 */
function legible(labels: readonly string[], room: number, cut: ChartTextCut): boolean {
	const cuts = labels.map((label) => cut(label, room).text)

	const kept = cuts.every(
		(text, index) => text === labels[index] || keptChars(text) >= LEGIBLE_CHARS,
	)

	return kept && new Set(cuts).size === new Set(labels).size
}

/** The count of characters that a cut keeps before its ellipsis, less the spaces. @internal */
function keptChars(text: string): number {
	return graphemeEnds(text.slice(0, -ELLIPSIS.length).replace(SPACE, '')).length
}

/**
 * The axes that show labels: `'both'`, one axis, which takes the room of the
 * labels of the other, or `'none'`, where each axis gives its room to the
 * plot.
 *
 * @internal
 */
export type ChartLabelAxes = 'both' | 'x' | 'y' | 'none'

/**
 * Whether `axis` shows its labels where the `labeled` axes do. Absent, both
 * axes show labels.
 *
 * @internal
 */
export function showsLabels(labeled: ChartLabelAxes | undefined, axis: 'x' | 'y'): boolean {
	return labeled === undefined || labeled === 'both' || labeled === axis
}

/** Whether each axis of a layout shows its labels. @internal */
export type ChartLabelShown = Readonly<Record<'x' | 'y', boolean>>

/**
 * What chooses the axis that keeps its labels alone ({@link labelSurvivor}).
 *
 * @internal
 */
export type ChartLabelPlan = {
	/** The kind of the labels of each axis. */
	kinds: Readonly<Record<'x' | 'y', ChartLabelKind>>
	/**
	 * The length, in px, of the side of the plot that the labels of each axis
	 * take room from: a row of labels takes height, and a gutter takes width.
	 */
	sides: Readonly<Record<'x' | 'y', number>>
	/** The axis of the caller that keeps its labels first, or `false` for no axis. */
	priority?: 'x' | 'y' | false
}

/**
 * The axis that keeps its labels where the labels of both axes do not fit.
 * It is the axis whose labels fit to the smallest box:
 *
 * - The `priority` axis of the caller.
 * - Else an ordered axis, as its labels thin to two, and names can only cut.
 * - Else the axis whose labels take room from the longer side of the plot.
 *   The other axis gives way on the side that is short of room.
 *
 * The other axis does not take the labels where the survivor has no room
 * for them. Thus an axis that gives way as a box shrinks does not come back
 * at a smaller box, and the labels never move from one axis to the other.
 * The `x` and `y` keys name the axes by role, so `sides` gives the side that
 * each axis takes room from.
 *
 * @internal
 */
export function labelSurvivor({ kinds, sides, priority }: ChartLabelPlan): 'x' | 'y' {
	return priority || orderedAxis(kinds) || (sides.x > sides.y ? 'x' : 'y')
}

/** The axis whose labels are ordered, where one axis only has ordered labels. @internal */
function orderedAxis(kinds: ChartLabelPlan['kinds']): 'x' | 'y' | undefined {
	if (kinds.x === kinds.y) return undefined

	return kinds.x === 'ordered' ? 'x' : 'y'
}

/**
 * The layout of a chart whose labels show where they fit. The layout with the
 * labels of both axes comes first. Where an axis of it does not show its
 * labels, the {@link labelSurvivor} shows its labels alone. Where it cannot,
 * no axis shows labels (`'none'`).
 *
 * A `priority` of `false` chooses no axis. An axis that shows its labels with
 * both keeps them, and the axis with no labels gives its room to the plot.
 * Where neither axis shows labels with both, each axis tries its labels in
 * the room of the other, the survivor first.
 *
 * @param layoutAt - The layout where the `axes` show labels. The room of each
 * axis depends on which axes show labels. `alone` is `true` where the chart
 * chose to show the labels of one axis only, and `false` where each axis
 * shows the labels that fit.
 * @param labeled - Whether each axis of a layout shows its labels.
 * @internal
 */
export function labelLayout<L>(
	plan: ChartLabelPlan,
	layoutAt: (axes: ChartLabelAxes, alone: boolean) => L,
	labeled: (layout: L) => ChartLabelShown,
): L {
	const both = layoutAt('both', false)

	const shown = labeled(both)

	if (shown.x && shown.y) return both

	if (plan.priority !== false) {
		const survivor = labelSurvivor(plan)

		const layout = layoutAt(survivor, true)

		return labeled(layout)[survivor] ? layout : layoutAt('none', false)
	}

	// At a priority of `false`, an axis that shows its labels keeps them. Else
	// each axis tries its labels in the room of the other, the survivor first.
	const survivor = labelSurvivor(plan)

	const order: ('x' | 'y')[] =
		shown.x || shown.y ? [shown.x ? 'x' : 'y'] : [survivor, survivor === 'x' ? 'y' : 'x']

	for (const axis of order) {
		const layout = layoutAt(axis, false)

		if (labeled(layout)[axis]) return layout
	}

	return layoutAt('none', false)
}

/**
 * The tick of a label of `width` px, anchored inward where its centered label
 * would pass an edge of a frame `frameWidth` px wide, or `undefined` where
 * the label passes an edge at each anchor.
 *
 * @internal
 */
function inFrame(
	tick: ChartAxisTick,
	width: number,
	frameWidth: number,
): ChartAxisTick | undefined {
	if (width > frameWidth) return undefined

	if (tick.at - width / 2 < 0)
		return tick.at + width <= frameWidth ? { ...tick, anchor: 'start' } : undefined

	if (tick.at + width / 2 > frameWidth)
		return tick.at - width >= 0 ? { ...tick, anchor: 'end' } : undefined

	return tick
}

/**
 * Every `step`th tick of `ticks` at its `fit`, or none with no fit.
 *
 * @internal
 */
export function fitTicks(
	ticks: readonly ChartAxisTick[],
	fit: ChartLabelFit | undefined,
): ChartAxisTick[] {
	if (!fit) return []

	return ticks.filter((_, index) => index % fit.step === 0)
}

/**
 * The labels of a row under an x axis at their fit: every `step`th tick,
 * anchored inward where a centered label would pass an edge of the frame.
 * Thus no label is cut to stay inside the frame. An anchored label moves
 * toward its neighbor, so an ordered row raises its step until its labels
 * clear each other ({@link rowClears}). A name is at most one share of the
 * axis wide, so it never passes an edge, and a row of names keeps its step.
 * Each tick keeps its whole label: the caller draws it cut to the width of
 * the fit.
 *
 * @param cut - The cut of a label to a width, which gives its width as it draws.
 * @returns The fit with the step that clears, and its ticks, or `undefined`
 * where no step gives labels that clear and stay inside the frame.
 * @internal
 */
export function rowLabels(
	ticks: readonly ChartAxisTick[],
	fit: ChartLabelFit | undefined,
	kind: ChartLabelKind,
	cut: ChartTextCut,
	frameWidth: number,
): { fit: ChartLabelFit; ticks: ChartAxisTick[] } | undefined {
	if (!fit) return undefined

	const widths = new Map(ticks.map((tick) => [tick.label, cut(tick.label, fit.width).width]))

	const width = (label: string) => widths.get(label) ?? 0

	const placedAt = (step: number) => {
		const placed = fitTicks(ticks, { ...fit, step }).map((tick) =>
			inFrame(tick, width(tick.label), frameWidth),
		)

		return placed.every((tick): tick is ChartAxisTick => tick !== undefined) ? placed : undefined
	}

	if (kind === 'names' || ticks.length < 2) {
		const placed = placedAt(fit.step)

		return placed && { fit, ticks: placed }
	}

	for (let step = fit.step; step < ticks.length; step++) {
		const placed = placedAt(step)

		if (placed && rowClears(placed, width)) return { fit: { ...fit, step }, ticks: placed }
	}

	return undefined
}

/**
 * Whether a row of ordered labels that the scale already placed clears, such
 * as the value ticks of a horizontal axis: each two labels keep
 * {@link GUTTER_GAP} between them. One label alone does not show the scale,
 * so it does not clear. A row with no ticks has nothing to clear, so it
 * clears. A tick centers its label, or starts or ends it at its `anchor`.
 *
 * @param width - The width of a label as it draws.
 * @internal
 */
export function rowClears(
	ticks: readonly ChartAxisTick[],
	width: (label: string) => number,
): boolean {
	if (ticks.length === 0) return true

	const spans = ticks.map((tick) => labelSpan(tick, width(tick.label)))

	return (
		ticks.length >= 2 &&
		spans.every((span, index) => {
			const prev = spans[index - 1]

			return !prev || prev[1] + GUTTER_GAP <= span[0]
		})
	)
}

/**
 * The ticks of the largest tick target, from `target` down to 1, whose rows
 * of labels each clear in their row ({@link rowClears}), or `undefined` where no
 * target clears. A row of fewer than two labels has nothing to thin, so it
 * clears at `target` only. At a lower target it thinned too far.
 *
 * @param ticksAt - The ticks at a target.
 * @param rows - The rows of labels of the ticks: one for each axis that draws labels.
 * @param width - The width of a label as it draws.
 * @internal
 */
export function clearTicks<T>(
	ticksAt: (target: number) => T,
	rows: (placed: T) => readonly (readonly ChartAxisTick[])[],
	target: number,
	width: (label: string) => number,
): T | undefined {
	for (let next = target; next >= 1; next--) {
		const placed = ticksAt(next)

		const clear = rows(placed).every((row) =>
			row.length < 2 ? next === target : rowClears(row, width),
		)

		if (clear) return placed
	}

	return undefined
}

/** The span, in px, of the label of a tick along its row. @internal */
function labelSpan(tick: ChartAxisTick, width: number): [number, number] {
	if (tick.anchor === 'start') return [tick.at, tick.at + width]

	if (tick.anchor === 'end') return [tick.at - width, tick.at]

	return [tick.at - width / 2, tick.at + width / 2]
}
