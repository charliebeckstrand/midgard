// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
	cssLength,
	lengthAt,
	PREPAINT_SEARCH_LIMIT,
	type PrepaintSource,
	type PrepaintStep,
	prepaintBreaks,
	prepaintSteps,
} from '../../modules/chart/engine/chart-prepaint'
import { FLOAT } from '../helpers/geometry/tolerance'

/**
 * The error of a fitted coordinate. The fit reads three sizes one px apart, so
 * the rounding of the floats grows with the width.
 */
const FIT_ERROR = 1e-6

/** The height of the box at a width: a 16:9 ratio, as a chart takes by default. */
const heightAt = (width: number) => (width * 9) / 16

/** A scene whose key changes at the given widths, from a scene at each size. */
function makeSource<Scene>(
	breaks: number[],
	sceneAt: (width: number, height: number) => Scene,
): PrepaintSource<Scene> {
	const keyAt = (width: number) => String(breaks.filter((at) => width >= at).length)

	return {
		heightAt,
		keyAt,
		sceneAt: (width, height) => ({ key: keyAt(width), scene: sceneAt(width, height) }),
	}
}

/** The scene that shows at a width: of the last step whose first width it reaches. */
function sceneAt<Scene>(steps: PrepaintStep<Scene>[], width: number) {
	const scene = steps.findLast((entry) => entry.from <= width)?.scene

	if (!scene) throw new Error(`no scene at ${width}`)

	return scene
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
			makeSource([], (width, height) => ({ x: 12 + width / 3, y: height / 2 - 8 })),
		)

		expect(steps.map((step) => step.from)).toEqual([1])

		for (const width of [40, 333, 1200, PREPAINT_SEARCH_LIMIT]) {
			const height = heightAt(width)

			const scene = sceneAt(steps, width)

			expect(lengthAt(scene.x, width, height)).toBeNear(12 + width / 3, FIT_ERROR)

			expect(lengthAt(scene.y, width, height)).toBeNear(height / 2 - 8, FIT_ERROR)
		}
	})

	it('reads a coordinate off the curve from the height of the box', () => {
		const steps = prepaintSteps(makeSource([], (_, height) => ({ y: height - 20 })))

		// A box off the curve, such as a box that a parent caps.
		expect(lengthAt(sceneAt(steps, 640).y, 640, 200)).toBeNear(180, FIT_ERROR)
	})

	it('starts a step at each change of the key', () => {
		const steps = prepaintSteps(
			makeSource([480], (width) => ({ x: width >= 480 ? 40 : width / 2 })),
		)

		expect(steps.map((step) => step.from)).toEqual([1, 480])

		expect(lengthAt(sceneAt(steps, 479).x, 479, heightAt(479))).toBeNear(239.5, FIT_ERROR)

		expect(lengthAt(sceneAt(steps, 900).x, 900, heightAt(900))).toBeNear(40, FIT_ERROR)
	})

	it('splits a step where a coordinate bends with no change of the key', () => {
		// A cap that the key does not name, as the cap of the bar thickness.
		const steps = prepaintSteps(makeSource([], (width) => ({ t: Math.min(24, width / 10) })))

		expect(steps.map((step) => step.from)).toEqual([1, 240])

		for (const width of [100, 239, 240, 2000]) {
			expect(lengthAt(sceneAt(steps, width).t, width, heightAt(width))).toBeNear(
				Math.min(24, width / 10),
				FIT_ERROR,
			)
		}
	})

	it('keeps a path at the base size of its fit, the wide end of the step', () => {
		const steps = prepaintSteps(makeSource([], (width) => ({ d: `M 0 0 H ${width}` })))

		expect(sceneAt(steps, 640).d).toBe(`M 0 0 H ${PREPAINT_SEARCH_LIMIT}`)
	})

	it('gives a box narrower than the search the first step', () => {
		// Below the search start, each px clamps a pad of the layout.
		const steps = prepaintSteps(makeSource([], (width) => ({ x: Math.max(0, width - 20) })))

		expect(steps.map((step) => step.from)).toEqual([1])
	})

	it('gives an empty step where the chart draws nothing, so no other step reaches it', () => {
		const source: PrepaintSource<{ x: number }> = {
			heightAt,
			keyAt: (width) => (width < 300 ? 'narrow' : 'wide'),
			sceneAt: (width) => (width < 300 ? null : { key: 'wide', scene: { x: width / 2 } }),
		}

		const steps = prepaintSteps(source)

		expect(steps.map((step) => [step.from, step.scene === null])).toEqual([
			[1, true],
			[300, false],
		])
	})

	it('gives no step where the chart draws nothing at any width', () => {
		const source: PrepaintSource<{ x: number }> = {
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

	it('writes the share of each side of the box in container units', () => {
		expect(cssLength({ px: -3.5, width: 0.25, height: 0.5 })).toBe('calc(-3.5px + 25cqw + 50cqh)')
	})

	it('drops a share below the precision of a pixel', () => {
		expect(cssLength({ px: 2, width: FLOAT / 10, height: 0 })).toBe('2px')
	})
})
