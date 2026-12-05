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
import { ELLIPSIS, graphemeEnds, type TextFit } from './chart-text-width'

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
 * Cuts a text to a width, in px, with an {@link ELLIPSIS} where it is wider.
 * With an infinite width, it gives the whole text and its width.
 *
 * @internal
 */
export type ChartTextCut = (text: string, maxWidth: number) => TextFit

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
 * The axes that show labels: `'both'`, or one axis, which takes the room of
 * the labels of the other.
 *
 * @internal
 */
export type ChartLabelAxes = 'both' | 'x' | 'y'

/**
 * The layouts to try, in order, for the labels of a chart. Both axes come
 * first. Then one axis alone:
 *
 * - The `priority` axis of the caller.
 * - Else a name axis, as a reader can infer an ordered label but not a name.
 * - Else the axis whose labels take room from the longer side of the plot.
 *   The other axis gives way on the side that is short of room.
 *
 * A `priority` of `false` keeps both axes only. The `x` and `y` keys name
 * the axes by role, so `sides` gives the side that each axis takes room from:
 * a row of labels takes height, and a gutter takes width.
 *
 * @param kinds - The kind of the labels of each axis.
 * @param sides - The length, in px, of the side of the plot that the labels
 * of each axis take room from.
 * @internal
 */
export function labelOrder(
	kinds: Readonly<Record<'x' | 'y', ChartLabelKind>>,
	sides: Readonly<Record<'x' | 'y', number>>,
	priority?: 'x' | 'y' | false,
): ChartLabelAxes[] {
	if (priority === false) return ['both']

	const first = priority ?? namesAxis(kinds) ?? (sides.x > sides.y ? 'x' : 'y')

	return ['both', first, first === 'x' ? 'y' : 'x']
}

/** The axis whose labels are names, where one axis only has names. @internal */
function namesAxis(kinds: Readonly<Record<'x' | 'y', ChartLabelKind>>): 'x' | 'y' | undefined {
	if (kinds.x === kinds.y) return undefined

	return kinds.x === 'names' ? 'x' : 'y'
}

/** The fit of each axis of a layout: `undefined` where the axis shows no labels. @internal */
export type ChartLabelFits = { x: ChartLabelFit | undefined; y: ChartLabelFit | undefined }

/** A layout of the labels: the axes that show labels, and the fit of each. @internal */
export type ChartLabelLayout = ChartLabelFits & { axes: ChartLabelAxes }

/**
 * The first layout of `order` whose labeled axes each have a fit, or else
 * the last layout of `order`. The last layout then shows each fit that it
 * has. So with `['both']` alone, each axis shows the labels that fit in its
 * room.
 *
 * @param fits - The fits of the axes in a layout. The room of each axis
 * depends on which axes show labels.
 * @returns The layout, with no fit on an axis that it does not label.
 * @internal
 */
export function labelAxes(
	order: readonly ChartLabelAxes[],
	fits: (axes: ChartLabelAxes) => ChartLabelFits,
): ChartLabelLayout {
	let found: ChartLabelLayout = { axes: 'both', x: undefined, y: undefined }

	for (const axes of order) {
		const { x, y } = fits(axes)

		found = { axes, x: axes === 'y' ? undefined : x, y: axes === 'x' ? undefined : y }

		if ((axes === 'y' || x) && (axes === 'x' || y)) return found
	}

	return found
}

/**
 * The fit of the labels of a value axis whose ticks clear each other: each
 * tick, whole. A vertical value axis drops ticks until its labels keep their
 * gap, so its labels always fit. A horizontal value axis drops ticks until its
 * labels clear each other in their row ({@link rowFit}), and has no fit where
 * no tick count clears.
 *
 * @internal
 */
export const VALUE_FIT: ChartLabelFit = { step: 1, width: Number.POSITIVE_INFINITY }

/**
 * The fit of a row of ordered labels that the scale already placed, such as
 * the value ticks of a horizontal axis, or `undefined` where two labels come
 * closer than {@link GUTTER_GAP}. One label alone does not show the scale, so
 * it does not fit either. A row with no ticks has nothing to clear, so it
 * fits. A tick centers its label, or starts or ends it at its `anchor`.
 *
 * @param width - The width of a label as it draws.
 * @internal
 */
export function rowFit(
	ticks: readonly ChartAxisTick[],
	width: (label: string) => number,
): ChartLabelFit | undefined {
	if (ticks.length === 0) return { step: 1, width: 0 }

	const spans = ticks.map((tick) => labelSpan(tick, width(tick.label)))

	const clear = spans.every((span, index) => {
		const prev = spans[index - 1]

		return !prev || prev[1] + GUTTER_GAP <= span[0]
	})

	const widest = spans.reduce((max, [start, end]) => Math.max(max, end - start), 0)

	return clear && ticks.length >= 2 ? { step: 1, width: widest } : undefined
}

/**
 * The ticks of the largest tick target, from `target` down to 1, whose rows
 * of labels each clear in their row ({@link rowFit}), or `undefined` where no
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
			row.length < 2 ? next === target : rowFit(row, width),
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
