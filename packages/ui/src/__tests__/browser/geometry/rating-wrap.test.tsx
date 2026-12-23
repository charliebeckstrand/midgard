import { describe, expect, it } from 'vitest'
import { Rating } from '../../../components/rating'
import { densitySteps } from '../../../core/density'
import { allBySlot, renderUI } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { overlappingHitAreas } from './helpers/geometry-invariants'

/** The boxes of the stars of a ten-star Rating in a container of `width` px. */
function renderStars(width: number, size: (typeof densitySteps)[number]) {
	const { container } = renderUI(
		<div style={{ width }}>
			<Rating aria-label="Score" count={10} size={size} />
		</div>,
	)

	return {
		container,
		stars: allBySlot(container, 'rating-star').map((star) => star.getBoundingClientRect()),
	}
}

/**
 * An interactive Rating wraps only after each five stars, and only when its
 * container is too narrow for one row. `coarse/rating-wrap.test.tsx` holds the
 * case of a phone.
 */
describe('Rating: wrap', () => {
	it.each(densitySteps)('keeps ten stars in one even row where they fit at %s', (size) => {
		const { stars } = renderStars(600, size)

		expect(new Set(stars.map((star) => star.top)).size).toBe(1)

		const pitch = (stars[1] as DOMRect).left - (stars[0] as DOMRect).left

		// The space between two sets of five is the space between two stars.
		expect((stars[5] as DOMRect).left - (stars[4] as DOMRect).left).toBeNear(pitch, HALF_PIXEL)
	})

	it('gives each star the gap of the className', () => {
		const { container } = renderUI(<Rating aria-label="Score" count={10} className="gap-x-4" />)

		const stars = allBySlot(container, 'rating-star').map((star) => star.getBoundingClientRect())

		const gaps = stars.slice(1).map((star, index) => star.left - (stars[index] as DOMRect).right)

		for (const gap of gaps) expect(gap).toBeNear(16, HALF_PIXEL)
	})

	it.each(densitySteps)('takes two rows of five in a narrow container at %s', (size) => {
		const { container, stars } = renderStars(180, size)

		const [first, sixth] = [stars[0] as DOMRect, stars[5] as DOMRect]

		expect(stars.map((star) => star.top)).toEqual([
			...Array(5).fill(first.top),
			...Array(5).fill(sixth.top),
		])

		expect(sixth.top).toBeGreaterThan(first.top)

		expect(sixth.left).toBe(first.left)

		expect(overlappingHitAreas(container)).toEqual([])
	})
})
