import { describe, expect, it } from 'vitest'
import { Sparkline } from '../../../components/sparkline'
import { present, renderUI, waitFor } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { budget } from '../helpers/wall-clock'

/**
 * The CSS entry of an animated Sparkline, for a reader who asks for reduced
 * motion: no entry runs, so each mark lands at once, and the window closes.
 * The motion half is `../motion/sparkline-entry.test.tsx`.
 */
describe('Sparkline entry under reduced motion (real browser)', () => {
	it('paints each bar at its full height on the first frame', async () => {
		const { container } = renderUI(
			<Sparkline
				data={[1, 4, 2, 8, 5]}
				shape="bar"
				width={96}
				height={32}
				aria-label="Trend"
				animate
			/>,
		)

		await nextPaint()

		const bars = [...container.querySelectorAll('rect')]

		// The count is live, so the check below can fail.
		expect(bars).toHaveLength(5)

		const box = present(container.querySelector('svg'), 'svg').getBoundingClientRect()

		const tallest = present(bars[3], 'the tallest bar').getBoundingClientRect()

		// The tallest bar spans the inner box: the box height of 32, less an inset
		// of 1.75 on each side. It stands on the bottom of that box.
		expect(tallest.height).toBeCloseTo(28.5, 0)

		expect(tallest.bottom - box.top).toBeCloseTo(30.25, 0)
	})

	it('runs no CSS entry, and closes the window at once', async () => {
		const { container } = renderUI(
			<Sparkline data={[1, 4, 2, 8, 5]} fill endPoint aria-label="Trend" animate />,
		)

		const transitions = container
			.getAnimations({ subtree: true })
			.filter((animation) => animation instanceof CSSTransition)

		expect(transitions).toEqual([])

		await waitFor(() => expect(container.querySelector('[data-entry]')).toBeNull(), {
			timeout: budget(1000),
		})
	})
})
