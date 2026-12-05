// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { coord } from '../../modules/chart/engine/chart-coords'
import {
	cssLength,
	lengthAt,
	PREPAINT_SEARCH_LIMIT,
	type PrepaintSource,
	type PrepaintStep,
	prepaintBreaks,
	prepaintSteps,
} from '../../modules/chart/engine/chart-prepaint/engine'
import { FLOAT } from '../helpers/geometry/tolerance'

/**
 * The error of a fitted coordinate. The fit reads three sizes one px apart, so
 * the rounding of the floats grows with the width.
 */
const FIT_ERROR = 1e-6

/** The height of the box at a width: a 16:9 ratio, as a chart takes by default. */
const heightAt = (width: number) => (width * 9) / 16

/** One probe part of a scene, with its coordinates and, at will, a path at its base size. */
type Probe = { kind: 'probe'; at: Record<string, number>; base?: { d: string } }

/** A probe at the given coordinates. */
const probe = (at: Record<string, number>): Probe => ({ kind: 'probe', at })

/** A scene of one probe whose key changes at the given widths, from the probe at each size. */
function makeSource(
	breaks: number[],
	probeAt: (width: number, height: number) => Probe,
): PrepaintSource<Probe> {
	const keyAt = (width: number) => String(breaks.filter((at) => width >= at).length)

	return {
		heightAt,
		keyAt,
		sceneAt: (width, height) => ({ key: keyAt(width), scene: [probeAt(width, height)] }),
	}
}

/** The fitted probe that shows at a width: of the last step whose first width it reaches. */
function probeAt(steps: PrepaintStep<Probe>[], width: number) {
	const part = steps.findLast((entry) => entry.from <= width)?.scene?.[0]

	if (!part) throw new Error(`no scene at ${width}`)

	return part
}

/** The coordinate `name` of the fitted probe at a size, in px. */
function coordinateAt(
	steps: PrepaintStep<Probe>[],
	name: string,
	width: number,
	height = heightAt(width),
): number {
	const length = probeAt(steps, width).at[name]

	if (!length) throw new Error(`no ${name} at ${width}`)

	return lengthAt(length, width, height)
}

describe('prepaintBreaks', () => {
	it('finds each change of the key to the whole px', () => {
		expect(prepaintBreaks((width) => String(Number(width >= 301) + Number(width >= 1000)))).toEqual(
			[1, 301, 1000],
		)
	})

	it('gives one run to a key that does not change', () => {
		expect(prepaintBreaks(() => 'one')).toEqual([1])
	})
})

describe('prepaintSteps', () => {
	it('fits an affine coordinate exactly across its step', () => {
		const steps = prepaintSteps(
			makeSource([], (width, height) => probe({ x: 12 + width / 3, y: height / 2 - 8 })),
		)

		expect(steps.map((step) => step.from)).toEqual([1])

		for (const width of [40, 333, 1200, PREPAINT_SEARCH_LIMIT]) {
			expect(coordinateAt(steps, 'x', width)).toBeNear(12 + width / 3, FIT_ERROR)

			expect(coordinateAt(steps, 'y', width)).toBeNear(heightAt(width) / 2 - 8, FIT_ERROR)
		}
	})

	it('reads a coordinate off the curve from the height of the box', () => {
		const steps = prepaintSteps(makeSource([], (_, height) => probe({ y: height - 20 })))

		// A box off the curve, such as a box that a parent caps.
		expect(coordinateAt(steps, 'y', 640, 200)).toBeNear(180, FIT_ERROR)
	})

	it('starts a step at each change of the key', () => {
		const steps = prepaintSteps(
			makeSource([480], (width) => probe({ x: width >= 480 ? 40 : width / 2 })),
		)

		expect(steps.map((step) => step.from)).toEqual([1, 480])

		expect(coordinateAt(steps, 'x', 479)).toBeNear(239.5, FIT_ERROR)

		expect(coordinateAt(steps, 'x', 900)).toBeNear(40, FIT_ERROR)
	})

	it('splits a step where a coordinate bends with no change of the key', () => {
		// A cap that the key does not name, as the cap of the bar thickness.
		const steps = prepaintSteps(makeSource([], (width) => probe({ t: Math.min(24, width / 10) })))

		expect(steps.map((step) => step.from)).toEqual([1, 240])

		for (const width of [100, 239, 240, 2000]) {
			expect(coordinateAt(steps, 't', width)).toBeNear(Math.min(24, width / 10), FIT_ERROR)
		}
	})

	it('keeps the base of a part at the base size of its fit, the wide end of the step', () => {
		const steps = prepaintSteps(
			makeSource([], (width) => ({ ...probe({}), base: { d: `M 0 0 H ${width}` } })),
		)

		expect(probeAt(steps, 640).base?.d).toBe(`M 0 0 H ${PREPAINT_SEARCH_LIMIT}`)
	})

	it('gives no step to a part whose value changes with no change of the key', () => {
		const source: PrepaintSource<Probe & { label: string }> = {
			heightAt,
			keyAt: () => 'one',
			sceneAt: (width) => ({
				key: 'one',
				scene: [{ ...probe({ x: width / 2 }), label: String(width) }],
			}),
		}

		expect(prepaintSteps(source)).toEqual([])
	})

	it('gives a box narrower than the search the first step', () => {
		// Below the search start, each px clamps a pad of the layout.
		const steps = prepaintSteps(makeSource([], (width) => probe({ x: Math.max(0, width - 20) })))

		expect(steps.map((step) => step.from)).toEqual([1])
	})

	it('gives an empty step where the chart draws nothing, so no other step reaches it', () => {
		const source: PrepaintSource<Probe> = {
			heightAt,
			keyAt: (width) => (width < 300 ? 'narrow' : 'wide'),
			sceneAt: (width) => (width < 300 ? null : { key: 'wide', scene: [probe({ x: width / 2 })] }),
		}

		const steps = prepaintSteps(source)

		expect(steps.map((step) => [step.from, step.scene === null])).toEqual([
			[1, true],
			[300, false],
		])
	})

	it('gives no step where the chart draws nothing at any width', () => {
		const source: PrepaintSource<Probe> = {
			heightAt,
			keyAt: () => 'none',
			sceneAt: () => null,
		}

		expect(prepaintSteps(source)).toEqual([])
	})
})

describe('cssLength', () => {
	it('writes the px alone when the length does not follow the box', () => {
		expect(cssLength({ px: 4, width: 0, height: 0 })).toBe('4px')
	})

	it('writes the share of each side of the drawing box that the prepaint gives', () => {
		expect(cssLength({ px: -3.5, width: 0.25, height: 0.5 })).toBe(
			'calc(-3.5px + 0.25 * var(--chart-drawing-width) + 0.5 * var(--chart-drawing-height))',
		)
	})

	it('writes the px of a length as the measured path writes the coordinate', () => {
		// Chromium shades a curved edge in rows of a quarter pixel, so a small move
		// of an edge can change the shade of a row. Two decimals move this edge
		// 0.0049 px, ten times the error that the prepaint allows.
		const edge = 12.2549

		expect(cssLength({ px: edge, width: 0, height: 0 })).toBe(`${coord(edge)}px`)

		expect(Number(coord(edge))).toBeNear(edge, 0.0005)
	})

	it('writes a share that puts the edge on the float of the measured edge', () => {
		// Chromium keeps SVG geometry in 32-bit floats, and shades a curved edge in
		// rows of a quarter pixel. On a drawing 84 px high, six rows put the top of
		// the second row on a half pixel, so a share that misses the float moves
		// the shade of each round corner on that edge.
		const css = cssLength({ px: 9.5, width: 0, height: 1 / 6 })

		const share = Number(css.match(/([\d.]+) \* var\(--chart-drawing-height\)/)?.[1])

		expect(Math.fround(9.5 + share * 84)).toBe(23.5)
	})

	it('keeps the edge on its float at the widest box that the search reads', () => {
		const css = cssLength({ px: 2, width: 1 / 24, height: 0 })

		const share = Number(css.match(/([\d.]+) \* var\(--chart-drawing-width\)/)?.[1])

		expect(Math.fround(2 + share * PREPAINT_SEARCH_LIMIT)).toBe(
			Math.fround(2 + PREPAINT_SEARCH_LIMIT / 24),
		)
	})

	it('drops a share that moves no edge at the widest box', () => {
		expect(cssLength({ px: 2, width: FLOAT / 1e4, height: 0 })).toBe('2px')
	})
})
