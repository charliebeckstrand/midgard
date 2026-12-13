/**
 * The space that the drawn things of a cartesian plot take: its marks, its
 * rules, and the text that it places. It is pure, so the order of the placement
 * is unit-testable in isolation.
 *
 * The frame builds one list for each layout, in a fixed order: the marks and
 * the rules, then the bar values, the callouts, the reference labels, and the
 * point labels. Each placer reads the list and gives back its own boxes, and
 * the frame adds them to the list ({@link occupy}). A placer never takes the
 * boxes of another kind of text as an argument. {@link LABEL_RULES} gives, for
 * each kind of text, the kinds that it keeps off. A new kind of text thus adds
 * one rule and one placer.
 */

import type { LabelBox, LabelLine } from './label'

/** A kind of text that a cartesian chart places in its plot. @internal */
export type TextKind = 'bar-value' | 'callout' | 'reference-label' | 'point-label'

/**
 * A kind of thing that takes space in a plot: a text ({@link TextKind}), a
 * drawn bar, a drawn point, or a drawn reference rule. A point and a rule are
 * boxes with no size, and a placer widens a point by the reach of its marker
 * where it must. @internal
 */
export type OccupantKind = TextKind | 'bar' | 'point' | 'rule'

/**
 * A kind of thing that a rule of {@link LABEL_RULES} can name: an
 * {@link OccupantKind}, or a drawn line run of a series. A line run is not a
 * box, so the list keeps the runs apart ({@link PlotOccupancy}). @internal
 */
export type SpaceKind = OccupantKind | 'line'

/**
 * One thing in the plot: its box, its kind, and the index of its category
 * where it is the text of one category, such as a bar value outside its bar.
 * @internal
 */
export type Occupant = LabelBox & { kind: OccupantKind; datum?: number }

/** The things in a plot: each box, and each drawn line run. @internal */
export type PlotOccupancy = {
	readonly occupants: readonly Occupant[]
	readonly lines: readonly LabelLine[]
}

/**
 * What a kind of text keeps off. A placer drops a spot that meets a thing of
 * a `keepsOff` kind. Of the spots left, it takes the spot that meets the
 * fewest things of a `prefersOff` kind. Each placer also keeps off the text of
 * its own kind that it placed before, and it sets the gap of its own test.
 * @internal
 */
export type LabelRule = {
	readonly keepsOff: readonly SpaceKind[]
	readonly prefersOff?: readonly SpaceKind[]
}

/**
 * The kinds that each kind of text keeps off. The bar values place first and
 * keep off nothing of the list. A callout keeps off the drawn data, the rules,
 * and the bar values. A reference label keeps off the callouts and the bar
 * values, and it prefers a spot off the drawn bars, points, and lines. It also
 * keeps off its own rules and the edges of the plot, which it reads from its
 * own input. A point label keeps off the bar values, the reference labels,
 * and the callouts.
 *
 * @internal
 */
export const LABEL_RULES = {
	'bar-value': { keepsOff: [] },
	callout: { keepsOff: ['bar', 'bar-value', 'point', 'line', 'rule'] },
	'reference-label': {
		keepsOff: ['callout', 'bar-value'],
		prefersOff: ['bar', 'point', 'line'],
	},
	'point-label': { keepsOff: ['bar-value', 'reference-label', 'callout'] },
} as const satisfies Record<TextKind, LabelRule>

/**
 * The kinds of text that a reference rule breaks for, besides the standing
 * reference labels, which break their rules on their own: the bar values. A
 * point label and a callout draw over the rules, so a rule does not break for
 * them. @internal
 */
export const RULE_BREAKS = ['bar-value'] as const satisfies readonly TextKind[]

/** The things of a plot that a chart draws before it places a text. @internal */
export type PlotMarks = {
	/** The box of each drawn bar, and of each text that the chart placed before the frame. */
	occupants?: readonly Occupant[]
	/** Each drawn point of a line or an area series. */
	points?: readonly { x: number; y: number }[]
	/** Each drawn line run of a series. */
	lines?: readonly LabelLine[]
	/** The box of each drawn reference rule: a box with no thickness. */
	rules?: readonly LabelBox[]
}

/** A plot with nothing in it. @internal */
export const EMPTY_PLOT: PlotOccupancy = { occupants: [], lines: [] }

/**
 * The list of a plot before the frame places a text: the marks, the points,
 * the line runs, and the rules. A point and a rule are boxes with no size.
 * @internal
 */
export function plotOccupancy(marks: PlotMarks): PlotOccupancy {
	const points = (marks.points ?? []).map(
		({ x, y }): Occupant => ({ kind: 'point', x0: x, x1: x, y0: y, y1: y }),
	)

	const rules = (marks.rules ?? []).map((box): Occupant => ({ kind: 'rule', ...box }))

	return {
		occupants: [...(marks.occupants ?? []), ...points, ...rules],
		lines: marks.lines ?? [],
	}
}

/** The list with each box of `boxes` added as a thing of `kind`. @internal */
export function occupy(
	space: PlotOccupancy,
	kind: OccupantKind,
	boxes: readonly LabelBox[],
): PlotOccupancy {
	if (boxes.length === 0) return space

	const added = boxes.map(({ x0, x1, y0, y1 }): Occupant => ({ kind, x0, x1, y0, y1 }))

	return { occupants: [...space.occupants, ...added], lines: space.lines }
}

/** The things of the list of each kind of `kinds`, in the order of the list. @internal */
export function findOccupants(space: PlotOccupancy, kinds: readonly SpaceKind[]): Occupant[] {
	return space.occupants.filter((occupant) => kinds.includes(occupant.kind))
}

/** The line runs of the list where `kinds` names them, else none. @internal */
export function findLines(space: PlotOccupancy, kinds: readonly SpaceKind[]): readonly LabelLine[] {
	return kinds.includes('line') ? space.lines : []
}
