import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { PieChart } from '../../../modules/chart/pie-chart'
import { allBySlot, bySlot, getSlot, renderUI, waitFor } from '../../helpers'
import { budget } from '../helpers/wall-clock'

/** Long enough for the un-sweep of the old slices and the sweep of the new ones. */
const SETTLE = { timeout: budget(3000) }

const Q1 = { quarter: 'Q1', revenue: 40 }

const Q2 = { quarter: 'Q2', revenue: 80 }

const Q3 = { quarter: 'Q3', revenue: 60 }

function pie(data: (typeof Q1)[], trigger: 'hover' | 'click') {
	return (
		<PieChart
			aria-label="Revenue by quarter"
			data={data}
			series={[{ xKey: 'quarter', yKey: 'revenue' }]}
			width={400}
			legend={false}
			animate
			tooltip={{ trigger }}
		/>
	)
}

/** The text of the open readout, or `undefined` with none. */
const readout = () => bySlot(document.body, 'tooltip-content')?.textContent

/** The name of the marks on screen, which new data replaces. */
const generation = (container: HTMLElement) =>
	getSlot(container, 'chart-marks').getAttribute('data-generation')

/** Waits for the slices of the new data to replace those of the old. */
const replaced = vi.defineHelper(async (container: HTMLElement, before: string | null) => {
	await waitFor(() => expect(generation(container)).not.toBe(before), SETTLE)
})

/**
 * Real-Motion check of a pie that replaces its marks for new data. The old
 * slices un-sweep before the new ones mount. The layer that takes the pointer
 * stays through the change.
 */
describe('animated pie data change (real Motion)', () => {
	it('keeps a pinned readout on its slice', async () => {
		const { container, rerender } = renderUI(pie([Q1, Q2], 'click'))

		await userEvent.click(allBySlot(container, 'chart-slice')[1] as Element)

		await waitFor(() => expect(readout()).toContain('Q2'))

		const before = generation(container)

		rerender(pie([Q2, Q3], 'click'))

		await waitFor(() => expect(readout()).toContain('57%'))

		await replaced(container, before)

		expect(readout()).toContain('Q2')
	})

	it('reads no old slice against the new data under a resting pointer', async () => {
		const { container, rerender } = renderUI(pie([Q1, Q2, Q3], 'hover'))

		// The middle of the right side: Q2 before the change and after it.
		const box = getSlot(container, 'chart-slices').getBoundingClientRect()

		await userEvent.hover(getSlot(container, 'chart-slices'), {
			position: { x: box.width * 0.6, y: box.height * 0.8 },
		})

		await waitFor(() => expect(readout()).toContain('Q2'))

		const before = generation(container)

		rerender(pie([Q2, Q3], 'hover'))

		// The old slices are still on screen, and the readout closes.
		await waitFor(() => expect(readout()).toBeUndefined())

		expect(generation(container)).toBe(before)

		await replaced(container, before)

		await waitFor(() => expect(readout()).toContain('Q2'), SETTLE)
	})
})
