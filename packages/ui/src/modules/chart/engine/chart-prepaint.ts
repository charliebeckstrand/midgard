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

import { clamp } from '../../../utilities/clamp'

/**
 * A length that is affine in the size of the drawing box: `px` plus `width`
 * times the width of the box plus `height` times its height.
 *
 * @internal
 */
export type DrawingLength = { px: number; width: number; height: number }

/**
 * A value of a scene: a tree of plain data. Each number is a coordinate, which
 * the fit turns into a {@link DrawingLength}. Each other leaf must be the same
 * at each size of a step. A string under the key `d` (a path) or `viewBox` keeps
 * its value at the base size: the path draws in a box that scales it.
 *
 * @internal
 */
export type SceneValue =
	| number
	| string
	| boolean
	| null
	| undefined
	| readonly SceneValue[]
	| { readonly [key: string]: SceneValue }

/**
 * A scene with each coordinate fitted to a {@link DrawingLength}.
 *
 * @internal
 */
export type Fitted<T> = T extends number
	? DrawingLength
	: T extends string | boolean | null | undefined
		? T
		: T extends readonly (infer Item)[]
			? Fitted<Item>[]
			: { [Key in keyof T]: Fitted<T[Key]> }

/** The keys of a string that keeps its base value ({@link SceneValue}). @internal */
const BASE_KEYS: ReadonlySet<string> = new Set(['d', 'viewBox'])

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
export type PrepaintFrame<Scene> = { key: string; scene: Scene }

/**
 * What the step search reads from a chart.
 *
 * @internal
 */
export type PrepaintSource<Scene> = {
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
	sceneAt: (width: number, height: number) => PrepaintFrame<Scene> | null
}

/**
 * One step of the prepaint: its first width, in whole px, and the fitted scene.
 * The step reaches to the first width of the next step. The scene is `null`
 * where no fit holds, and the step then draws nothing, as a box with no
 * prepaint.
 *
 * @internal
 */
export type PrepaintStep<Scene> = { from: number; scene: Fitted<Scene> | null }

/**
 * Finds the widths at which the key changes, on the curve, from
 * {@link SEARCH_START} to {@link PREPAINT_SEARCH_LIMIT}. It probes every {@link SEARCH_STRIDE} px and
 * bisects each change to the whole px. A key that changes and changes back
 * between two probes is not found.
 *
 * @returns The first width of each run of one key, in order. The first run
 * starts at 1 px, and holds each box narrower than the search start.
 * @internal
 */
export function prepaintBreaks(keyAt: (width: number) => string): number[] {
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

		// A second change can sit between `high` and `width`, so the search goes on
		// from `high`.
		prevWidth = high

		prevKey = keyAt(high)

		width = high + 1
	}

	return breaks
}

/** The result of a fit whose scenes do not have the same shape. @internal */
const MISMATCH = Symbol('mismatch')

/** The base size of a fit, in px. @internal */
type FitSize = { width: number; height: number }

/**
 * The fit of a scene from its value at the base `size`, at a size one px wider,
 * and at a size one px taller. Each length reads the size of the box from
 * zero, so {@link lengthAt} takes the size of the box as it is.
 *
 * @returns The fitted scene, or {@link MISMATCH} when the three scenes do not
 * have the same shape.
 * @internal
 */
function fitScene(
	base: SceneValue,
	wider: SceneValue,
	taller: SceneValue,
	size: FitSize,
	key?: string,
): unknown {
	if (typeof base === 'number') return fitNumber(base, wider, taller, size)

	if (Array.isArray(base)) return fitList(base, wider, taller, size)

	if (isRecord(base)) return fitRecord(base, wider, taller, size)

	// A path and its box keep their base value: the box scales the path.
	if (key !== undefined && BASE_KEYS.has(key) && typeof base === 'string') return base

	return base === wider && base === taller ? base : MISMATCH
}

/** The fit of one coordinate ({@link fitScene}). @internal */
function fitNumber(
	base: number,
	wider: SceneValue,
	taller: SceneValue,
	size: FitSize,
): DrawingLength | typeof MISMATCH {
	if (typeof wider !== 'number' || typeof taller !== 'number') return MISMATCH

	const width = wider - base

	const height = taller - base

	return { px: base - width * size.width - height * size.height, width, height }
}

/** The fit of a list, item by item ({@link fitScene}). @internal */
function fitList(
	base: readonly SceneValue[],
	wider: SceneValue,
	taller: SceneValue,
	size: FitSize,
): unknown {
	if (!Array.isArray(wider) || !Array.isArray(taller)) return MISMATCH

	if (wider.length !== base.length || taller.length !== base.length) return MISMATCH

	const items: unknown[] = []

	for (const [index, item] of base.entries()) {
		const fitted = fitScene(item, wider[index], taller[index], size)

		if (fitted === MISMATCH) return MISMATCH

		items.push(fitted)
	}

	return items
}

/** The fit of a record, key by key ({@link fitScene}). @internal */
function fitRecord(
	base: Readonly<Record<string, SceneValue>>,
	wider: SceneValue,
	taller: SceneValue,
	size: FitSize,
): unknown {
	if (!isRecord(wider) || !isRecord(taller)) return MISMATCH

	const out: Record<string, unknown> = {}

	for (const [name, value] of Object.entries(base)) {
		const fitted = fitScene(value, wider[name], taller[name], size, name)

		if (fitted === MISMATCH) return MISMATCH

		out[name] = fitted
	}

	return out
}

/** Whether a scene value is a record of named values. @internal */
function isRecord(value: unknown): value is Readonly<Record<string, SceneValue>> {
	return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** The value of a {@link DrawingLength} at a size, in px. @internal */
export function lengthAt(length: DrawingLength, width: number, height: number): number {
	return length.px + length.width * width + length.height * height
}

/** Whether a fitted scene gives the scene at a size, within {@link FIT_TOLERANCE}. @internal */
function predicts(
	fitted: unknown,
	actual: SceneValue,
	width: number,
	height: number,
	key?: string,
): boolean {
	if (typeof actual === 'number') {
		const length = fitted as DrawingLength | null

		return (
			length !== null &&
			typeof length === 'object' &&
			Math.abs(lengthAt(length, width, height) - actual) <= FIT_TOLERANCE
		)
	}

	if (Array.isArray(actual)) {
		if (!Array.isArray(fitted) || fitted.length !== actual.length) return false

		return actual.every((item, index) => predicts(fitted[index], item, width, height))
	}

	if (isRecord(actual)) {
		if (!isRecord(fitted)) return false

		return Object.entries(actual).every(([name, value]) =>
			predicts(fitted[name], value, width, height, name),
		)
	}

	if (key !== undefined && BASE_KEYS.has(key)) return typeof fitted === 'string'

	return fitted === actual
}

/** A fit and the first width of its range. The scene is `null` where no fit holds. @internal */
type Fit = { from: number; scene: unknown }

/**
 * The fit of the scene at a base `width` on the curve. It reads the scene one
 * px wider and one px taller. Where that size takes another decision, it reads
 * the side one px narrower or shorter. Where both sides do, the coordinate
 * stays constant on that axis.
 *
 * @internal
 */
function fitAt<Scene extends SceneValue>(source: PrepaintSource<Scene>, width: number): Fit | null {
	const height = source.heightAt(width)

	const base = source.sceneAt(width, height)

	if (!base) return null

	// A neighbor with the key of the base, one px off on one axis, with its sign.
	const neighbor = (dw: number, dh: number) => {
		for (const sign of [1, -1]) {
			const frame = source.sceneAt(width + sign * dw, height + sign * dh)

			if (frame && frame.key === base.key) return { scene: frame.scene, sign }
		}

		return null
	}

	const wider = neighbor(1, 0)

	const taller = neighbor(0, 1)

	const fitted = fitScene(
		base.scene,
		wider ? mirrored(base.scene, wider.scene, wider.sign) : base.scene,
		taller ? mirrored(base.scene, taller.scene, taller.sign) : base.scene,
		{ width, height },
	)

	return fitted === MISMATCH ? null : { from: width, scene: fitted }
}

/**
 * The scene one px on the positive side of the base: the neighbor itself, or,
 * for a neighbor on the negative side, its mirror through the base.
 *
 * @internal
 */
function mirrored(base: SceneValue, neighbor: SceneValue, sign: number): SceneValue {
	if (sign > 0) return neighbor

	if (typeof base === 'number' && typeof neighbor === 'number') return 2 * base - neighbor

	if (Array.isArray(base) && Array.isArray(neighbor)) {
		return base.map((item, index) => mirrored(item, neighbor[index], sign))
	}

	if (isRecord(base) && isRecord(neighbor)) {
		const out: Record<string, SceneValue> = {}

		for (const [name, value] of Object.entries(base))
			out[name] = mirrored(value, neighbor[name], sign)

		return out
	}

	return neighbor
}

/** Whether a fit gives the scene on the curve at `width`. @internal */
function fitHolds<Scene extends SceneValue>(
	source: PrepaintSource<Scene>,
	fit: Fit,
	width: number,
): boolean {
	const height = source.heightAt(width)

	const frame = source.sceneAt(width, height)

	return frame !== null && predicts(fit.scene, frame.scene, width, height)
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
function runFits<Scene extends SceneValue>(
	source: PrepaintSource<Scene>,
	from: number,
	last: number,
): Fit[] {
	const floor = clamp(from, SEARCH_START, last)

	const fits: Fit[] = []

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
 * @returns The steps in order of width, or an empty list when no step has a
 * scene.
 * @internal
 */
export function prepaintSteps<Scene extends SceneValue>(
	source: PrepaintSource<Scene>,
): PrepaintStep<Scene>[] {
	const breaks = prepaintBreaks(source.keyAt)

	const steps = breaks.flatMap((from, index) => {
		const next = breaks[index + 1]

		// The last run reaches past the search limit, so its fit must hold there.
		const last = next === undefined ? Math.max(from, PREPAINT_SEARCH_LIMIT) : next - 1

		return runFits(source, from, last).map((fit) => ({
			from: fit.from,
			scene: fit.scene as Fitted<Scene> | null,
		}))
	})

	return steps.some((step) => step.scene !== null) ? steps : []
}

/** The length of zero px. @internal */
export const ZERO_LENGTH: DrawingLength = { px: 0, width: 0, height: 0 }

/** The sum of lengths, each with its sign: `1` adds it, `-1` takes it away. @internal */
export function sumLengths(...terms: readonly (readonly [number, DrawingLength])[]): DrawingLength {
	return terms.reduce<DrawingLength>(
		(sum, [sign, length]) => ({
			px: sum.px + sign * length.px,
			width: sum.width + sign * length.width,
			height: sum.height + sign * length.height,
		}),
		ZERO_LENGTH,
	)
}

/** A length times a factor. @internal */
export function scaleLength(length: DrawingLength, factor: number): DrawingLength {
	return { px: length.px * factor, width: length.width * factor, height: length.height * factor }
}

/** A number in CSS, at a precision far below a pixel, with no `-0`. @internal */
function cssNumber(value: number, digits: number): string {
	const rounded = Number(value.toFixed(digits))

	return String(rounded === 0 ? 0 : rounded)
}

/**
 * A {@link DrawingLength} in CSS: px, plus the shares of the width and the height
 * of the box in container units. The query container of the prepaint is the
 * drawing box, so `100cqw` is its width and `100cqh` is its height.
 *
 * @internal
 */
export function cssLength(length: DrawingLength): string {
	const terms = [`${cssNumber(length.px, 3)}px`]

	const width = cssNumber(length.width * 100, 5)

	const height = cssNumber(length.height * 100, 5)

	if (width !== '0') terms.push(`${width}cqw`)

	if (height !== '0') terms.push(`${height}cqh`)

	return terms.length === 1 ? (terms[0] as string) : `calc(${terms.join(' + ')})`
}
