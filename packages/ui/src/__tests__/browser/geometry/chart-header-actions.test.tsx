import { describe, expect, it } from 'vitest'
import { ChartHeaderActions, ScatterChart, SeatChart } from '../../../modules/chart'
import { HeaderActions } from '../../../primitives/header'
import { attach } from '../../helpers'
import { hydrate, serverMarkup } from '../../helpers/hydrate'

/**
 * The header row of a box draws the buttons of a chart from the props of the
 * chart, so the server render has them, and the chart gives them its menu
 * after the mount. These tests hold the button at the same box before and
 * after the hydration, with one copy on the screen.
 */
const GROUPS = [
	{ seats: 47, color: 'blue', label: 'Democrats' },
	{ seats: 53, color: 'red', label: 'Republicans' },
] as const

const chart = (
	<SeatChart
		aria-label="Senate seats"
		groups={[...GROUPS]}
		contextMenu={{ button: true }}
		height={200}
	/>
)

const box = (
	<HeaderActions slotted>
		<div style={{ width: 360 }}>
			<div className="flex min-h-9 justify-between">
				<span>Senate</span>

				<div className="flex items-center gap-1">
					<ChartHeaderActions chart={chart} />
				</div>
			</div>

			{chart}
		</div>
	</HeaderActions>
)

/** The View data buttons that show, with their boxes. */
function shown(container: Element) {
	return [...container.querySelectorAll('[data-slot="chart-view-data"]')]
		.filter((node) => node.getClientRects().length > 0)
		.map((node) => {
			const { left, top, right, bottom } = node.getBoundingClientRect()

			return { label: node.getAttribute('aria-label'), box: { left, top, right, bottom } }
		})
}

describe('chart buttons in the header row before the mount (real browser)', () => {
	it('draws the buttons in the server render where the chart puts them', () => {
		const container = attach(serverMarkup(box))

		const before = shown(container)

		expect(before).toHaveLength(1)

		const { onRecoverableError } = hydrate(container, box)

		expect(onRecoverableError).not.toHaveBeenCalled()

		const after = shown(container)

		expect(after).toHaveLength(1)

		const [server] = before

		if (!server) throw new Error('expected the button of the server render')

		expect(after[0]?.label).toBe(server.label)

		expect(after[0]?.box).toMatchBox(server.box)
	})

	// A scatter chart with rows but no row where the x and the y are numbers has
	// no readout, and so no View data button in the row. The props tell only
	// whether the chart has rows, so the row draws the button until the mount.
	// The chart then gives its menu, which has no View data item.
	it('drops the button of a chart with no readout at the mount', () => {
		const empty = (
			<ScatterChart
				aria-label="Turnout"
				data={[{ age: null, turnout: null }]}
				series={[{ xKey: 'age', yKey: 'turnout' }]}
				height={200}
			/>
		)

		const emptyBox = (
			<HeaderActions slotted>
				<div style={{ width: 360 }}>
					<div className="flex min-h-9 justify-between">
						<span>Turnout</span>

						<ChartHeaderActions chart={empty} />
					</div>

					{empty}
				</div>
			</HeaderActions>
		)

		const container = attach(serverMarkup(emptyBox))

		expect(shown(container)).toHaveLength(1)

		const { onRecoverableError } = hydrate(container, emptyBox)

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(shown(container)).toEqual([])
	})
})
