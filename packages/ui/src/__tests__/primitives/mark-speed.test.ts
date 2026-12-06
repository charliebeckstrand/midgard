// @vitest-environment jsdom
// The unit project gives the `animate` spy of `mocks/motion.ts`, and the node project does not.
import { animate } from 'motion'
import { describe, expect, it, vi } from 'vitest'
import { type Box, runTravel, type TravelRoute } from '../../primitives/mark/mark-springs'

/** A travel of a row of 160 by 40 px down by 120 px. */
const ROUTE: TravelRoute = (() => {
	const row = (top: number): Box => ({ left: 0, top, width: 160, height: 40 })

	return {
		from: row(0),
		to: row(120),
		rest: { width: 160, height: 40 },
		corners: [8, 8, 8, 8],
		toCorners: [8, 8, 8, 8],
	}
})()

/** Runs one travel with the `animate` spy stubbed, and gives the speed of its spring. */
function travelSpeed(speed?: number): number {
	const control = { speed: 1, stop: vi.fn() }

	vi.mocked(animate).mockReturnValueOnce(control as unknown as ReturnType<typeof animate>)

	runTravel(
		ROUTE,
		() => {},
		() => {},
		speed,
	)

	return control.speed
}

// `MarkSpeedContext` gives the speed, so the docs can show a travel slowly.
describe('runTravel speed', () => {
	it('plays the spring at its normal speed by default', () => {
		expect(travelSpeed()).toBe(1)
	})

	it('plays the spring at the speed that it gets', () => {
		expect(travelSpeed(0.25)).toBe(0.25)
	})
})
