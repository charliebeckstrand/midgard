import { describe, expect, it } from 'vitest'
import { Loading } from '../../../components/loading'
import { getSlot, renderUI } from '../../helpers'
import { animationNames } from '../helpers/animation-names'

/**
 * Real-browser check of the loading indicators for a reader who asks for
 * reduced motion (WCAG 2.3.3). The spin and the pulse are behind `motion-safe:`,
 * so the spinner rests as a static glyph, each dot and each grid cell rests
 * steady, and the rings of the ripple rest as one full ring. The
 * hue of the `aurora` color holds still.
 * `loading-motion.test.tsx` of the `browser` instance holds the animations for
 * full motion.
 */
describe('loading indicators under reduced motion (real browser)', () => {
	it('runs no spin on the spinner', () => {
		const { container } = renderUI(<Loading />)

		expect(animationNames(getSlot(container, 'loading-spinner'))).toEqual([])
	})

	it('runs no pulse on the dots', () => {
		const { container } = renderUI(<Loading variant="dots" />)

		const dots = [...container.querySelectorAll<HTMLElement>('[data-slot="loading-dot"]')]

		// The count is live, so the check below can fail.
		expect(dots).toHaveLength(3)

		expect(dots.flatMap(animationNames)).toEqual([])
	})

	it('runs no pulse on the grid cells', () => {
		const { container } = renderUI(<Loading variant="grid" />)

		const cells = [...container.querySelectorAll<HTMLElement>('[data-slot="loading-cell"]')]

		// The count is live, so the check below can fail.
		expect(cells).toHaveLength(9)

		expect(cells.flatMap(animationNames)).toEqual([])
	})

	it('runs no spread on the rings of the ripple', () => {
		const { container } = renderUI(<Loading variant="ripple" />)

		const rings = [...container.querySelectorAll<SVGElement>('circle')]

		// The count is live, so the check below can fail.
		expect(rings).toHaveLength(2)

		expect(rings.flatMap(animationNames)).toEqual([])
	})

	it.each(['spinner', 'dots', 'grid', 'ripple'] as const)(
		'holds the hue of an aurora %s still, and keeps its color',
		(variant) => {
			const { container } = renderUI(<Loading variant={variant} color="aurora" />)

			const root = getSlot(container, `loading-${variant}`)

			expect(animationNames(root)).toEqual([])

			expect(getComputedStyle(root).color).toMatch(/^oklch\(/)
		},
	)
})
