import { describe, expect, it } from 'vitest'
import { Loading } from '../../components/loading'
import { getSlot, renderUI } from '../helpers'
import { animationNames } from './helpers/animation-names'

/**
 * Real-browser check of the loading indicators for a reader who does not ask
 * for reduced motion: the spinner spins, each dot and each grid cell pulses,
 * and each ring of the ripple spreads. The `aurora` color also turns its hue.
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

	it('turns the hue of an aurora spinner while it spins', () => {
		const { container } = renderUI(<Loading color="aurora" />)

		expect(animationNames(getSlot(container, 'loading-spinner'))).toEqual(['spin', 'focus-hue'])
	})

	it.each([
		['dots', '[data-slot="loading-dot"]', 'backgroundColor'],
		['grid', '[data-slot="loading-cell"]', 'backgroundColor'],
		['ripple', 'circle', 'stroke'],
	] as const)('turns the hue of each mark of an aurora %s', (variant, selector, property) => {
		const { container } = renderUI(<Loading variant={variant} color="aurora" />)

		const root = getSlot(container, `loading-${variant}`)

		const [turn] = root.getAnimations()

		expect(animationNames(root)).toEqual(['focus-hue'])

		const paints = (time: number) => {
			if (turn) turn.currentTime = time

			return new Set(
				[...container.querySelectorAll(selector)].map((mark) => getComputedStyle(mark)[property]),
			)
		}

		turn?.pause()

		const start = paints(0)

		const later = paints(1000)

		// The marks share one hue, and the hue moves.
		expect(start.size).toBe(1)

		expect(later.size).toBe(1)

		expect(later).not.toEqual(start)
	})
})
