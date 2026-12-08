import { describe, expect, it } from 'vitest'
import { LineChart } from '../../../modules/chart/line-chart'
import { getSlot, renderUI, waitFor } from '../../helpers'
import { budget } from '../helpers/wall-clock'

/**
 * The entry window of a chart that the client mounts, for a reader who asks
 * for reduced motion: no CSS entry runs, so each first mark lands at once. The
 * motion half is `../motion/chart-entry.test.tsx`.
 */
describe('chart entry under reduced motion (real browser)', () => {
	it('runs no CSS entry on the first marks', () => {
		const { container } = renderUI(
			<LineChart
				aria-label="Sales"
				data={[
					{ quarter: 'Q1', north: 32 },
					{ quarter: 'Q2', north: 40 },
				]}
				series={[{ xKey: 'quarter', yKey: 'north' }]}
				reference={[{ value: 35 }]}
				width={400}
				points
				animate
			/>,
		)

		const transitions = container
			.getAnimations({ subtree: true })
			.filter((animation) => animation instanceof CSSTransition)

		expect(transitions).toEqual([])
	})

	it('closes the window at once, so a later mark enters through Motion', async () => {
		const { container } = renderUI(
			<LineChart
				aria-label="Sales"
				data={[
					{ quarter: 'Q1', north: 32 },
					{ quarter: 'Q2', north: 40 },
				]}
				series={[{ xKey: 'quarter', yKey: 'north' }]}
				width={400}
				animate
			/>,
		)

		await waitFor(
			() => expect(getSlot(container, 'chart-marks')).not.toHaveAttribute('data-entry'),
			{ timeout: budget(1000) },
		)
	})
})
