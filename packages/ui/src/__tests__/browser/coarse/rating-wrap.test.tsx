import { describe, expect, it } from 'vitest'
import { Rating } from '../../../components/rating'
import { densitySteps } from '../../../core/density'
import { allBySlot, renderUI } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { overlappingHitAreas } from '../geometry/helpers/geometry-invariants'

/** The coarse floor of `TouchTarget`, in px. */
const FLOOR = 44

/**
 * A Rating of ten stars on a phone. Ten cells of 44px are wider than the
 * screen, so the row wraps after five stars. The page has a touch screen, so
 * the real `(pointer: coarse)` rules of the CSS lay out each case.
 * `geometry/rating-wrap.test.tsx` holds the cases of a fine pointer.
 */
describe('Rating: ten stars on a coarse pointer', () => {
	const cases = densitySteps.flatMap((size) => [
		{ size, step: 1 as const },
		{ size, step: 0.5 as const },
	])

	it.each(cases)('takes two rows of five at $size, at a step of $step', ({ size, step }) => {
		const { container } = renderUI(
			<div style={{ width: 308 }}>
				<Rating aria-label="Score" count={10} step={step} size={size} />
			</div>,
		)

		const stars = allBySlot(container, 'rating-star').map((star) => star.getBoundingClientRect())

		const [first, sixth] = [stars[0] as DOMRect, stars[5] as DOMRect]

		expect(stars.map((star) => star.top)).toEqual([
			...Array(5).fill(first.top),
			...Array(5).fill(sixth.top),
		])

		expect(sixth.left).toBe(first.left)

		expect(sixth.top - first.top).toBeNear(FLOOR, HALF_PIXEL)

		const edge = container.firstElementChild?.getBoundingClientRect().right ?? 0

		expect(Math.max(...stars.map((star) => star.right))).toBeLessThanOrEqual(edge)

		expect(overlappingHitAreas(container)).toEqual([])
	})
})
