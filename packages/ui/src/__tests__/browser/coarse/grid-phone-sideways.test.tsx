import { EllipsisVertical } from 'lucide-react'
import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { Button } from '../../../components/button'
import type { GridProps } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import { getSlot, present, renderUI } from '../../helpers'

type Row = { id: number; name: string; city: string }

const rows: Row[] = Array.from({ length: 12 }, (_, index) => ({
	id: index,
	name: `Name ${index}`,
	city: 'Oslo',
}))

/**
 * The rows of a phone fit the width of the screen, so they do not scroll
 * sideways. On a touch screen, the hit area of a button near the edge of a row
 * is wider than the space beside the button, and it must not add a scroll.
 */
describe('Grid phoneColumns: no sideways scroll on a touch screen', () => {
	beforeAll(() => page.viewport(390, 700))

	it.each<[string, string, Partial<GridProps<Row>>]>([
		['the table', 'table', {}],
		['the scroll region', 'grid-scroll', { maxHeight: '300px' }],
		[
			'the scroll region with a picture',
			'grid-scroll',
			{ maxHeight: '300px', phoneLead: () => 'A' },
		],
	])('gives no sideways scroll to %s', (_name, slot, props) => {
		const { container } = renderUI(
			<Grid<Row>
				columns={[
					{ id: 'name', title: 'Name', cell: (row) => row.name },
					{ id: 'city', title: 'City', cell: (row) => row.city },
					{
						id: 'do',
						className: 'max-sm:pe-0',
						actions: () => <Button variant="plain" prefix={<EllipsisVertical />} aria-label="Do" />,
					},
				]}
				rows={rows}
				getKey={(row) => row.id}
				phoneColumns={['name', 'city']}
				{...props}
			/>,
		)

		const scroller = getSlot(container, slot)

		const target = present(scroller.querySelector('td [data-slot="touch-target"]'), 'the hit area')

		// The hit area goes past the edge, so it is the clip that stops the scroll.
		expect(target.getBoundingClientRect().right).toBeGreaterThan(
			scroller.getBoundingClientRect().left + scroller.clientWidth,
		)

		scroller.scrollLeft = 50

		expect(scroller.scrollLeft).toBe(0)

		expect(scroller.scrollWidth).toBe(scroller.clientWidth)
	})
})
