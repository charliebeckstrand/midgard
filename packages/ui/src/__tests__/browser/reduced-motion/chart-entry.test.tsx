import { describe, expect, it } from 'vitest'
import { LineChart } from '../../../modules/chart/line-chart'
import { renderUI } from '../../helpers'

/**
 * The entry window of a chart that the client mounts, for a reader who asks
 * for reduced motion: no CSS entry runs, so each first mark lands at once. The
 * motion half is `../motion/chart-entry.test.tsx`.
 */
describe('chart entry under reduced motion', () => {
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
})
