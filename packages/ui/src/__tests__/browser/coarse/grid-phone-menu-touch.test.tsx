import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { densitySteps } from '../../../core/density'
import { Grid } from '../../../modules/grid'
import { getSlot, renderUI } from '../../helpers'
import { overlappingHitAreas } from '../geometry/helpers/geometry-invariants'
import { holdRoot } from '../helpers/root-state'

/**
 * The sort button and the filter button of the phone toolbar on a touch screen.
 * A small density step gives small buttons, whose 44 px hit areas are wider than
 * the gap between them. The touch gap of the row keeps the two areas apart.
 */
describe('Grid phoneColumns: the hit areas of the menus on a touch screen', () => {
	beforeAll(() => page.viewport(390, 700))

	it.each(densitySteps)('keeps them apart at %s', (step) => {
		holdRoot(step)

		renderUI(
			<Grid
				tableProps={{ 'aria-label': 'Cities' }}
				columns={[
					{
						id: 'city',
						title: 'City',
						sortable: true,
						filterable: true,
						value: (row: { city: string }) => row.city,
						cell: (row: { city: string }) => row.city,
					},
				]}
				rows={[{ city: 'Oslo' }]}
				getKey={(row) => row.city}
				phoneColumns={['city']}
			/>,
		)

		const menu = getSlot(document.body, 'grid-phone-menu')

		expect(menu.querySelectorAll('[data-slot="touch-target"]')).toHaveLength(2)

		expect(overlappingHitAreas(menu)).toEqual([])
	})
})
