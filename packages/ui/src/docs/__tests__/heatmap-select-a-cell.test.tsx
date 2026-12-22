import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { hydrateServerRender } from '../../__tests__/helpers/hydrate.tsx'
import { getSlot } from '../../__tests__/helpers/slot-queries.ts'
import SelectACell from '../pages/modules/chart/heatmap/select-a-cell.tsx'

// The heatmap reports the raw key of an hour, such as `3`. The value line of
// the example gives it in the form of the axis. The hours show after hydration, so
// the example hydrates over its server markup.

describe('the Select a cell example of HeatmapChart', () => {
	it('names the hour of the selected cell, moves the selection, and clears it', () => {
		const { container } = hydrateServerRender(<SelectACell />)

		const plot = getSlot(container, 'chart-plot')

		// `Intl` puts a narrow no-break space before AM.
		const readValue = () => screen.getByText(/^Value:/).textContent.replace(/\s/g, ' ')

		const press = (key: string) => fireEvent.keyDown(plot, { key })

		press('ArrowRight')

		press('Enter')

		expect(readValue()).toBe('Value: Mon, 12 AM')

		press('ArrowRight')

		press('Enter')

		expect(readValue()).toBe('Value: Mon, 3 AM')

		press('Enter')

		expect(readValue()).toBe('Value: Empty')
	})
})
