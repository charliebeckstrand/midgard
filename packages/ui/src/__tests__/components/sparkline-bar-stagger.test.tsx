import { describe, expect, it } from 'vitest'
import { Sparkline } from '../../components/sparkline'
import { renderUI } from '../helpers'

/**
 * The grow stagger of the animated sparkline bars follows the shared rule of
 * the mark family, as the chart bars do. A long run starts its last bar within
 * a beat, and a bar rises on the beat of its own slot. Each bar gives its
 * delay to its CSS entry as `--mark-delay`.
 */

/** The grow delays of the bars of `data`, in seconds. */
function run(data: number[]) {
	const { container, unmount } = renderUI(
		<Sparkline aria-label="Daily totals" data={data} shape="bar" animate />,
	)

	const delays = [...container.querySelectorAll('rect')].map((bar) =>
		Number.parseFloat(bar.style.getPropertyValue('--mark-delay')),
	)

	unmount()

	return delays
}

describe('the animated sparkline bar stagger', () => {
	it('spans at most a beat over a long run, still in order', () => {
		// The step was 50ms a bar with no limit, so the last of 365 bars started after 18s.
		const delays = run(Array.from({ length: 365 }, (_, index) => index + 1))

		expect(delays).toHaveLength(365)

		expect(Math.max(...delays)).toBeLessThanOrEqual(0.6)

		expect(delays.every((delay, index) => index === 0 || delay > (delays[index - 1] ?? 0))).toBe(
			true,
		)
	})

	it('keeps the full step for a short run, on the beat of each slot', () => {
		// The gap at slot 1 draws no bar, so the bar at slot 2 waits two steps.
		const delays = run([1, Number.NaN, 3])

		expect(delays).toHaveLength(2)

		expect(delays[0]).toBeCloseTo(0)

		expect(delays[1]).toBeCloseTo(0.1)
	})

	it('counts the run in slots, gaps included', () => {
		// Every other slot is a gap. The last bar is at slot 28, so it starts at the
		// end of the beat and not past it.
		const delays = run(
			Array.from({ length: 29 }, (_, index) => (index % 2 === 0 ? index : Number.NaN)),
		)

		expect(delays).toHaveLength(15)

		expect(delays.at(-1)).toBeCloseTo(0.6)
	})

	it('ends the run at the slot of the last bar', () => {
		// A trailing gap draws no bar, so it does not shorten the step of the run.
		const short = Array.from({ length: 20 }, (_, index) => index + 1)

		expect(run([...short, Number.NaN])).toEqual(run(short))
	})
})
