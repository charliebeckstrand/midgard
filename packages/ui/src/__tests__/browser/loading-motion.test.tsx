import { describe, expect, it } from 'vitest'
import { Loading } from '../../components/loading'
import { getSlot, renderUI } from '../helpers'
import { animationNames } from './helpers/animation-names'

/**
 * Real-browser check of the loading indicators for a reader who does not ask
 * for reduced motion: the spinner spins, each dot and each grid cell pulses,
 * and each ring of the ripple spreads.
 * `reduced-motion/loading-motion.test.tsx` holds the check for a reader who asks
 * for reduced motion.
 */
describe('loading indicators under full motion (real browser)', () => {
	it('spins the spinner', () => {
		const { container } = renderUI(<Loading />)

		expect(animationNames(getSlot(container, 'loading-spinner'))).toEqual(['spin'])
	})

	it('pulses each dot', () => {
		const { container } = renderUI(<Loading variant="dots" />)

		const dots = [...container.querySelectorAll<HTMLElement>('[data-slot="loading-dot"]')]

		expect(dots.flatMap(animationNames)).toEqual(['pulse', 'pulse', 'pulse'])
	})

	it('pulses each grid cell', () => {
		const { container } = renderUI(<Loading variant="grid" />)

		const cells = [...container.querySelectorAll<HTMLElement>('[data-slot="loading-cell"]')]

		expect(cells.flatMap(animationNames)).toEqual(Array(9).fill('pulse'))
	})

	it('spreads each ring of the ripple', () => {
		const { container } = renderUI(<Loading variant="ripple" />)

		const rings = [...container.querySelectorAll<SVGElement>('circle')]

		expect(rings.flatMap(animationNames)).toEqual(['ripple', 'ripple'])
	})
})
