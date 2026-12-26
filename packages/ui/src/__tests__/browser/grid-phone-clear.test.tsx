import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { Grid } from '../../modules/grid'
import { createGroup, createRule } from '../../modules/query'
import { getSlot, renderUI, screen, within } from '../helpers'

/**
 * On a phone, the filter menu holds "Clear filters". On a wide screen, the menu is
 * gone, so the button of the toolbar shows. Only a real browser applies the
 * breakpoint.
 */
function renderFiltered() {
	const field = { name: 'city', label: 'City', type: 'text' } as const

	const isOslo = createGroup('and', [{ ...createRule(field), operator: 'contains', value: 'Oslo' }])

	renderUI(
		<Grid
			tableProps={{ 'aria-label': 'Cities' }}
			columns={[
				{
					id: 'city',
					title: 'City',
					filterable: true,
					value: (row: { city: string }) => row.city,
					cell: (row: { city: string }) => row.city,
				},
			]}
			rows={[{ city: 'Oslo' }, { city: 'Rome' }]}
			getKey={(row) => row.city}
			phoneColumns={['city']}
			columnFilters={{ defaultValue: [{ id: 'city', value: isOslo }] }}
		/>,
	)

	return {
		menu: within(getSlot(document.body, 'grid-phone-menu')).getByLabelText('Filter City, active'),
		button: screen.getByText('Clear filters'),
	}
}

describe('Grid phoneColumns: "Clear filters" on a phone (real browser)', () => {
	beforeAll(() => page.viewport(390, 700))

	it('leaves it to the filter menu', () => {
		const { menu, button } = renderFiltered()

		expect(menu.checkVisibility()).toBe(true)

		expect(button.checkVisibility()).toBe(false)
	})
})

describe('Grid phoneColumns: "Clear filters" on a wide screen (real browser)', () => {
	beforeAll(() => page.viewport(1100, 700))

	it('shows it in the toolbar', () => {
		const { menu, button } = renderFiltered()

		expect(menu.checkVisibility()).toBe(false)

		expect(button.checkVisibility()).toBe(true)
	})
})
