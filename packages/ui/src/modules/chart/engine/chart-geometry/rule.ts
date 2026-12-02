/**
 * Pure dash geometry of a reference rule: the pieces that a rule draws between
 * its breaks, and the dash pattern that draws them. Independent of React and
 * styling, so the geometry is unit-testable in isolation.
 */

import { REFERENCE_DASH_OFF, REFERENCE_DASH_ON } from '../chart-constants'

/** A span along a rule, from its start, where the rule draws nothing. @internal */
export type RuleBreak = { from: number; to: number }

/**
 * The pieces of a rule of `length` that remain between its `breaks`, each as
 * a span from the start of the rule. The breaks are clamped to the rule and
 * merged where they meet. A piece shorter than one unit is too short to see,
 * so it joins the breaks.
 *
 * @internal
 */
export function rulePieces(length: number, breaks: readonly RuleBreak[]): RuleBreak[] {
	const sorted = breaks
		.map(({ from, to }) => ({ from: Math.max(0, from), to: Math.min(length, to) }))
		.filter(({ from, to }) => to > from)
		.sort((a, b) => a.from - b.from)

	const pieces: RuleBreak[] = []

	let at = 0

	for (const cut of [...sorted, { from: length, to: length }]) {
		if (cut.from - at >= 1) pieces.push({ from: at, to: cut.from })

		at = Math.max(at, cut.to)
	}

	return pieces
}

/**
 * The `stroke-dasharray` of a rule of `length` with `breaks`, from its start:
 * a list of drawn and empty lengths, in turn. Each piece between two breaks
 * starts on a full dash, and repeats {@link REFERENCE_DASH_ON} and
 * {@link REFERENCE_DASH_OFF} to its end, where the last dash can be short. The
 * lengths do not depend on the length of the piece, so a drawing that CSS
 * places at each size draws the same dashes (the prepaint). A solid rule
 * (`dashed` off) draws each piece whole. The list ends with an empty length
 * that covers the rest of the rule, so the pattern never repeats. `undefined`
 * for a solid rule with no break, which needs no pattern.
 *
 * @internal
 */
export function ruleDashArray(
	length: number,
	breaks: readonly RuleBreak[],
	dashed: boolean,
): number[] | undefined {
	const pieces = rulePieces(length, breaks)

	if (!dashed && pieces.length === 1 && pieces[0]?.from === 0 && pieces[0]?.to === length) {
		return undefined
	}

	// Nothing remains: one empty length over the whole rule.
	if (pieces.length === 0) return [0, length]

	const pattern: number[] = []

	let at = 0

	for (const { from, to } of pieces) {
		// The empty length before the piece. The pattern starts with a drawn
		// length, so a rule that starts with a break draws a zero first.
		if (pattern.length > 0) pattern.push(from - at)
		else if (from > 0) pattern.push(0, from)

		const span = to - from

		if (dashed) pattern.push(...pieceDashes(span))
		else pattern.push(span)

		at = to
	}

	// The rest of the rule, empty and longer than the rule, so the pattern does not repeat.
	pattern.push(length - at + length)

	return pattern
}

/**
 * The drawn and empty lengths of one dashed piece of `span`: full dashes and
 * gaps from its start, and a last dash or gap cut at its end. The lengths sum
 * to `span`, and end on a drawn length, which is zero where the piece ends in
 * a gap. So the empty length after the piece follows it. @internal
 */
function pieceDashes(span: number): number[] {
	const lengths: number[] = []

	let at = 0

	while (at < span) {
		const dash = Math.min(REFERENCE_DASH_ON, span - at)

		lengths.push(dash)

		at += dash

		if (at >= span) break

		const gap = Math.min(REFERENCE_DASH_OFF, span - at)

		lengths.push(gap)

		at += gap

		if (at >= span) lengths.push(0)
	}

	return lengths
}
