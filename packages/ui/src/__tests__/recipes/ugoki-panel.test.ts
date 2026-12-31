// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { ugoki } from '../../recipes/kiso'

/** The damping ratio of `spring`, for a mass of 1. */
const dampingRatio = ({ stiffness, damping }: { stiffness: number; damping: number }) =>
	damping / (2 * Math.sqrt(stiffness))

describe('ugoki.panel', () => {
	// Above 1, the panel creeps over its last pixels. Below 1, it gets to its rest at speed and stops hard.
	it.each(['drawerEnter', 'enter', 'exit'] as const)(
		'moves the %s with no slow end and no overshoot',
		(travel) => {
			expect(dampingRatio(ugoki.panel[travel])).toBeCloseTo(1, 2)
		},
	)

	// With equal mass and critical damping, the stiffer spring settles sooner.
	it('opens a drawer faster than other sliding panels', () => {
		expect(ugoki.panel.drawerEnter.stiffness).toBeGreaterThan(ugoki.panel.enter.stiffness)
	})
})
