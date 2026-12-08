// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { collapse } from '../../recipes/kiso/ugoki/collapse'
import { css } from '../../recipes/kiso/ugoki/css'
import { mark } from '../../recipes/kiso/ugoki/mark'

/** Each class string under `value`, at any depth. */
function classes(value: unknown): string[] {
	if (typeof value === 'string') return value.split(' ')

	if (Array.isArray(value)) return value.flatMap(classes)

	return typeof value === 'object' && value !== null ? Object.values(value).flatMap(classes) : []
}

describe('ugoki css transitions', () => {
	it('gates every fragment behind motion-safe so it no-ops under reduced motion (WCAG 2.3.3)', () => {
		for (const fragment of Object.values(css)) {
			expect(fragment.startsWith('motion-safe:')).toBe(true)
		}
	})

	it('gates each transition and from state of a mark entry behind motion-safe (WCAG 2.3.3)', () => {
		const moves = classes(mark.entry).filter(
			(name) => name.includes('[transition:') || name.includes('starting:'),
		)

		// The count is live, so the check below can fail.
		expect(moves.length).toBeGreaterThan(0)

		for (const name of moves) expect(name.startsWith('motion-safe:')).toBe(true)
	})

	it('states the tempo of collapse in css.collapse, so a chevron turns in the time of its panel', () => {
		const { duration, ease } = collapse.fade.transition

		// Framer Motion names `easeInOut` for the CSS curve `cubic-bezier(0.42, 0, 0.58, 1)`.
		expect(ease).toBe('easeInOut')

		expect(css.collapse.split(' ')).toEqual([
			`motion-safe:duration-${duration * 1000}`,
			'motion-safe:ease-[cubic-bezier(0.42,0,0.58,1)]',
		])
	})
})
