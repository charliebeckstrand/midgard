import { animateValue } from 'motion'
import { describe, expect, it, vi } from 'vitest'
import { Segment, SegmentControl, SegmentItem } from '../../components/segment'
import { MarkSpeedContext } from '../../primitives/mark/context'
import type { Box, TravelRoute } from '../../primitives/mark/mark-springs'
import { runTravel } from '../../primitives/mark/mark-springs'
import { k } from '../../recipes/kata/mark'
import { fireEvent, renderUI, screen } from '../helpers'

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

/** Runs one travel with the `animateValue` spy stubbed, and gives the speed of its spring. */
function travelSpeed(speed?: number): number {
	const control = { speed: 1, stop: vi.fn() }

	vi.mocked(animateValue).mockReturnValueOnce(control as unknown as ReturnType<typeof animateValue>)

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

describe('runTravel spring', () => {
	it.each([
		{ flow: false, spring: k.travel },
		{ flow: true, spring: k.flow.travel },
	])('moves on the spring of its scope with flow $flow', ({ flow, spring }) => {
		runTravel(
			{ ...ROUTE, flow },
			() => {},
			() => {},
		)

		expect(vi.mocked(animateValue).mock.lastCall?.[0]).toMatchObject({
			stiffness: spring.stiffness,
		})
	})
})

describe('useMarkPress speed', () => {
	/** Presses the marked item of a Segment at `speed`, and gives the speed of the dip. */
	function dipSpeed(speed: number): number | undefined {
		renderUI(
			<MarkSpeedContext value={speed}>
				<Segment defaultValue="overview">
					<SegmentControl aria-label="View">
						<SegmentItem value="overview">Overview</SegmentItem>
						<SegmentItem value="county">By county</SegmentItem>
					</SegmentControl>
				</Segment>
			</MarkSpeedContext>,
		)

		fireEvent.pointerDown(screen.getByRole('radio', { name: 'Overview' }))

		return vi.mocked(animateValue).mock.results.at(-1)?.value.speed
	}

	it('plays the dip of a press at the speed of MarkSpeedContext', () => {
		expect(dipSpeed(0.25)).toBe(0.25)
	})
})
