/**
 * The drawing of a chart before its box is measured: the server render and the
 * hydration render. The engine lays a chart out in px for one box size. The
 * server cannot know the size, so this module turns the pixel layout into a
 * drawing that CSS places at each size.
 *
 * The layout takes discrete decisions from the size: the tier, the tick target,
 * the gutters, and the thinning of the labels. Between two decisions, each
 * coordinate of the drawing is affine in the width and the height of the box.
 * A step is a range of widths with one set of decisions. In a step, a fit of
 * the layout at three sizes gives each coordinate as px plus a share of the
 * width and a share of the height of the box ({@link DrawingLength}). CSS
 * writes that share in container units, so the drawing follows the box with no
 * measure. A container query shows the step of the width.
 *
 * The fit reads the pixel engine and adds no geometry of its own, so the
 * prepaint and the measured drawing have one rule. A check at the ends of each
 * step finds a decision that the steps do not name, such as the cap of the bar
 * thickness, and splits the step there.
 *
 * Kept React-free, so the search and the fit are testable in isolation.
 */

import { clamp } from '../../../../utilities/clamp'
import { round } from '../chart-coords'

/**
 * A length that is affine in the size of the drawing box: `px` plus `width`
 * times the width of the box plus `height` times its height.
 *
 * @internal
 */
export type DrawingLength = { px: number; width: number; height: number }

/**
 * One part of a scene, such as a rule, a label, or a bar. The fit turns each
 * coordinate under `at` into a {@link DrawingLength}. Each other key must hold
 * the same value at each size of a step, except `base`: it keeps its value at
 * the base size of the fit, such as a path that draws in a box that scales it.
 *
 * @internal
 */
export type PrepaintPart = { readonly kind: string; readonly at: Readonly<Record<string, number>> }

/**
 * A part with each coordinate fitted to a {@link DrawingLength}.
 *
 * @internal
 */
export type FittedPart<Part extends PrepaintPart> = Part extends PrepaintPart
	? Omit<Part, 'at'> & { readonly at: { readonly [Key in keyof Part['at']]: DrawingLength } }
	: never

/**
 * The largest error, in px, that a fit can make at the end of its step. A larger
 * error is a decision that the steps do not name, and splits the step.
 *
 * @internal
 */
const FIT_TOLERANCE = 0.05

/**
 * The narrowest box, in px, that the step search reads. A narrower box has no
 * room for its pads, so each px clamps a part of it to zero, and it takes the
 * step of this width.
 *
 * @internal
 */
const SEARCH_START = 32

/** The step, in px of width, between two probes of the step search. @internal */
const SEARCH_STRIDE = 16

/**
 * The widest box, in px, that the step search reads. The last step reaches
 * from its start to each wider box.
 *
 * @internal
 */
export const PREPAINT_SEARCH_LIMIT = 4096

/**
 * The scene of a chart at one box size, and the key of its decisions: two
 * sizes with the same key lay out the same parts.
 *
 * @internal
 */
export type PrepaintFrame<Part extends PrepaintPart> = { key: string; scene: readonly Part[] }

/**
 * What the step search reads from a chart.
 *
 * @internal
 */
export type PrepaintSource<Part extends PrepaintPart> = {
	/**
	 * The height of the drawing that the sizing gives a width: the curve along
	 * which the box grows.
	 */
	heightAt: (width: number) => number
	/**
	 * The key of the decisions at a width, on the curve. It is cheaper than the
	 * scene, so the search reads it at each probe.
	 */
	keyAt: (width: number) => string
	/**
	 * The scene at a size: a width, and a height that can be off the curve. The
	 * decisions are the ones of the curve at `width`, so an off-curve height moves
	 * only the coordinates. `null` when the chart draws nothing at the size.
	 */
	sceneAt: (width: number, height: number) => PrepaintFrame<Part> | null
}

/**
 * One step of the prepaint: its first width, in whole px, and the fitted scene.
 * The step reaches to the first width of the next step. The scene is `null`
 * where no fit holds, and the step then draws nothing, as a box with no
 * prepaint.
 *
 * @internal
 */
export type PrepaintStep<Part extends PrepaintPart> = {
	from: number
	scene: FittedPart<Part>[] | null
}

/**
 * Finds the widths at which the key changes, on the curve, from
 * {@link SEARCH_START} to {@link PREPAINT_SEARCH_LIMIT}. It probes every {@link SEARCH_STRIDE} px and
 * bisects each change to the whole px. A key that changes and changes back
 * between two probes is not found.
 *
 * @param limit - The most runs to find. The search stops at the run past it,
 * so a key that changes at many widths costs no more than the limit.
 * @returns The first width of each run of one key, in order. The first run
 * starts at 1 px, and holds each box narrower than the search start.
 * @internal
 */
export function prepaintBreaks(
	keyAt: (width: number) => string,
	limit = Number.POSITIVE_INFINITY,
): number[] {
	const breaks = [1]

	let prevWidth = SEARCH_START

	let prevKey = keyAt(SEARCH_START)

	let width = SEARCH_START + SEARCH_STRIDE

	while (width <= PREPAINT_SEARCH_LIMIT) {
		const key = keyAt(width)

		if (key === prevKey) {
			prevWidth = width

			width += SEARCH_STRIDE

			continue
		}

		// `low` has the old key and `high` has a new one: the change is in `(low, high]`.
		let low = prevWidth

		let high = width

		while (high - low > 1) {
			const middle = Math.floor((low + high) / 2)

			if (keyAt(middle) === prevKey) low = middle
			else high = middle
		}

		breaks.push(high)

		if (breaks.length > limit) break

		// A second change can sit between `high` and `width`, so the search goes on
		// from `high`.
		prevWidth = high

		prevKey = keyAt(high)

		width = high + 1
	}

	return breaks
}

/** The base size of a fit, in px. @internal */
type FitSize = { width: number; height: number }

/** Whether two values of a part that the fit does not fit are equal: a value, a list, or a record. @internal */
function sameValue(a: unknown, b: unknown): boolean {
	if (a === b) return true

	if (Array.isArray(a) && Array.isArray(b)) {
		return a.length === b.length && a.every((item, index) => sameValue(item, b[index]))
	}

	if (isRecord(a) && isRecord(b)) {
		const keys = Object.keys(a)

		return keys.length === Object.keys(b).length && keys.every((key) => sameValue(a[key], b[key]))
	}

	return false
}

/** Whether a value is a record of named values. @internal */
function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
	return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** Whether two parts are the same part: equal in each key but `at` and `base`. @internal */
function samePart(a: PrepaintPart, b: { readonly kind: string } | undefined): boolean {
	if (!b) return false

	const other: Readonly<Record<string, unknown>> = b

	return Object.entries(a).every(
		([key, value]) => key === 'at' || key === 'base' || sameValue(value, other[key]),
	)
}

/** The value of a {@link DrawingLength} at a size, in px. @internal */
export function lengthAt(length: DrawingLength, width: number, height: number): number {
	return length.px + length.width * width + length.height * height
}

/**
 * A neighbor of the base scene, one px off on one axis, with the sign of its
 * offset. A neighbor on the negative side stands in where the positive side
 * takes another decision.
 *
 * @internal
 */
type Neighbor<Part extends PrepaintPart> = { scene: readonly Part[]; sign: number }

/**
 * The fit of one coordinate: the change of the coordinate for one px of each
 * axis, from the base value. Each length reads the size of the box from zero,
 * so {@link lengthAt} takes the size of the box as it is. With no neighbor on
 * an axis, the coordinate stays constant on that axis.
 *
 * @internal
 */
function fitCoordinate(
	value: number,
	alongWidth: number | undefined,
	alongHeight: number | undefined,
	size: FitSize,
): DrawingLength {
	const width = alongWidth ?? 0

	const height = alongHeight ?? 0

	return { px: value - width * size.width - height * size.height, width, height }
}

/** The change of a coordinate toward a neighbor, for one px of its axis. @internal */
function slope<Part extends PrepaintPart>(
	value: number,
	neighbor: Neighbor<Part> | null,
	index: number,
	name: string,
): number | undefined {
	if (!neighbor) return undefined

	const next = neighbor.scene[index]?.at[name]

	return next === undefined ? undefined : neighbor.sign * (next - value)
}

/**
 * The fit of a scene from its base, and from its neighbors along the width
 * and along the height.
 *
 * @returns The fitted parts, or `null` when a neighbor does not lay out the
 * same parts.
 * @internal
 */
function fitParts<Part extends PrepaintPart>(
	base: readonly Part[],
	wider: Neighbor<Part> | null,
	taller: Neighbor<Part> | null,
	size: FitSize,
): FittedPart<Part>[] | null {
	const neighbors = [wider, taller].filter((neighbor) => neighbor !== null)

	const shaped = neighbors.every(
		(neighbor) =>
			neighbor.scene.length === base.length &&
			base.every((part, index) => samePart(part, neighbor.scene[index])),
	)

	if (!shaped) return null

	return base.map((part, index) => {
		const at = Object.fromEntries(
			Object.entries(part.at).map(([name, value]) => [
				name,
				fitCoordinate(
					value,
					slope(value, wider, index, name),
					slope(value, taller, index, name),
					size,
				),
			]),
		)

		return { ...part, at } as FittedPart<Part>
	})
}

/** Whether a fitted scene gives the scene at a size, within {@link FIT_TOLERANCE}. @internal */
function predicts<Part extends PrepaintPart>(
	fitted: readonly FittedPart<Part>[],
	actual: readonly Part[],
	width: number,
	height: number,
): boolean {
	if (fitted.length !== actual.length) return false

	return actual.every((part, index) => {
		const fit = fitted[index]

		if (!fit || !samePart(part, fit)) return false

		const lengths: Readonly<Record<string, DrawingLength | undefined>> = fit.at

		return Object.entries(part.at).every(([name, value]) => {
			const length = lengths[name]

			return (
				length !== undefined && Math.abs(lengthAt(length, width, height) - value) <= FIT_TOLERANCE
			)
		})
	})
}

/** A fit and the first width of its range. The scene is `null` where no fit holds. @internal */
type Fit<Part extends PrepaintPart> = { from: number; scene: FittedPart<Part>[] | null }

/**
 * The fit of the scene at a base `width` on the curve. It reads the scene one
 * px wider and one px taller. Where that size takes another decision, it reads
 * the side one px narrower or shorter. Where both sides do, the coordinate
 * stays constant on that axis.
 *
 * @internal
 */
function fitAt<Part extends PrepaintPart>(
	source: PrepaintSource<Part>,
	width: number,
): Fit<Part> | null {
	const height = source.heightAt(width)

	const base = source.sceneAt(width, height)

	if (!base) return null

	const neighbor = (dw: number, dh: number): Neighbor<Part> | null => {
		for (const sign of [1, -1]) {
			const frame = source.sceneAt(width + sign * dw, height + sign * dh)

			if (frame && frame.key === base.key) return { scene: frame.scene, sign }
		}

		return null
	}

	const scene = fitParts(base.scene, neighbor(1, 0), neighbor(0, 1), { width, height })

	return scene && { from: width, scene }
}

/** Whether a fit gives the scene on the curve at `width`. @internal */
function fitHolds<Part extends PrepaintPart>(
	source: PrepaintSource<Part>,
	fit: Fit<Part>,
	width: number,
): boolean {
	const height = source.heightAt(width)

	const frame = source.sceneAt(width, height)

	return frame !== null && fit.scene !== null && predicts(fit.scene, frame.scene, width, height)
}

/**
 * The fits that cover the widths from `from` to `last`, which share one key.
 * Each fit takes its base at the wide end of its range, where no pad clamps the
 * drawing to zero, so a path keeps its shape at the base. A fit at `last`
 * covers the run when it gives the scene at the narrow end. Else a bisection
 * finds the first width that it gives, and the rest of the run takes its own
 * fit. Thus a decision that the key does not name, such as the cap of a bar
 * thickness, splits the run where the decision changes. The check stops at
 * {@link SEARCH_START}, and a narrower box takes the first fit. Where the
 * scene has no fit, such as where the chart draws nothing, the rest of the run
 * takes an empty fit.
 *
 * @internal
 */
function runFits<Part extends PrepaintPart>(
	source: PrepaintSource<Part>,
	from: number,
	last: number,
): Fit<Part>[] {
	const floor = clamp(from, SEARCH_START, last)

	const fits: Fit<Part>[] = []

	let end = last

	while (end >= floor) {
		const fit = fitAt(source, end)

		if (!fit) {
			fits.unshift({ from: floor, scene: null })

			break
		}

		if (fitHolds(source, fit, floor)) {
			fits.unshift(fit)

			break
		}

		// `low` does not hold and `high` holds: the fit starts in `(low, high]`.
		let low = floor

		let high = end

		while (high - low > 1) {
			const middle = Math.floor((low + high) / 2)

			if (fitHolds(source, fit, middle)) high = middle
			else low = middle
		}

		fits.unshift({ from: high, scene: fit.scene })

		end = low
	}

	const [first] = fits

	return first ? [{ from, scene: first.scene }, ...fits.slice(1)] : []
}

/**
 * The steps of a prepaint: the runs of one key along the curve, each split
 * where a fit stops holding, and each with its fitted scene.
 *
 * @param limit - The most runs of one key. A source whose key changes into
 * more runs gives no step, and the search stops there.
 * @returns The steps in order of width, or an empty list when no step has a
 * scene.
 * @internal
 */
export function prepaintSteps<Part extends PrepaintPart>(
	source: PrepaintSource<Part>,
	limit = Number.POSITIVE_INFINITY,
): PrepaintStep<Part>[] {
	const breaks = prepaintBreaks(source.keyAt, limit)

	if (breaks.length > limit) return []

	const steps = breaks.flatMap((from, index) => {
		const next = breaks[index + 1]

		// The last run reaches past the search limit, so its fit must hold there.
		const last = next === undefined ? Math.max(from, PREPAINT_SEARCH_LIMIT) : next - 1

		return runFits(source, from, last)
	})

	return steps.some((step) => step.scene !== null) ? steps : []
}

/** The length from one fitted coordinate to another: `to` less `from`. @internal */
export function between(from: DrawingLength, to: DrawingLength): DrawingLength {
	return { px: to.px - from.px, width: to.width - from.width, height: to.height - from.height }
}

/**
 * The decimals of a share of the drawing box in CSS. At the widest box that the
 * search reads ({@link PREPAINT_SEARCH_LIMIT}), the rounded share moves an edge
 * by less than 0.00000001 px. Chromium keeps SVG geometry in 32-bit floats,
 * which are coarser, so the share adds no error to the edge.
 *
 * Chromium shades a curved edge in rows of a quarter pixel. A share at seven
 * decimals can move an edge on a half pixel by 0.000003 px, and the corner of
 * a heatmap cell then takes a different shade than the measured cell.
 *
 * @internal
 */
const SHARE_DIGITS = 12

/** A share of the drawing box in CSS, at {@link SHARE_DIGITS}, with no `-0`. @internal */
function cssShare(value: number): string {
	const rounded = Number(value.toFixed(SHARE_DIGITS))

	return String(rounded === 0 ? 0 : rounded)
}

/**
 * A {@link DrawingLength} in CSS: px, plus the shares of the width and the height
 * of the drawing box. The px rounds as each coordinate of the measured drawing
 * rounds ({@link round}), so the two drawings have one precision. The shares
 * keep the precision of the fit ({@link SHARE_DIGITS}). Thus an edge can
 * differ from the measured edge only by the precision of the px.
 *
 * The query container of the prepaint is the drawing box, and it gives its
 * size in whole px, as the measure reads it, through `--chart-drawing-width`
 * and `--chart-drawing-height`. A custom property keeps its container units as
 * text, so each unit reads the drawing box where a part uses the length.
 *
 * @internal
 */
export function cssLength(length: DrawingLength): string {
	const terms = [`${round(length.px)}px`]

	const width = cssShare(length.width)

	const height = cssShare(length.height)

	if (width !== '0') terms.push(`${width} * var(--chart-drawing-width)`)

	if (height !== '0') terms.push(`${height} * var(--chart-drawing-height)`)

	return terms.length === 1 ? (terms[0] as string) : `calc(${terms.join(' + ')})`
}
