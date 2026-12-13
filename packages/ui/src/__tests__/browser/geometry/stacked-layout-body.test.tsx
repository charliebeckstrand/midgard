import { describe, expect, it } from 'vitest'
import { StackedLayout } from '../../../layouts'
import { frames, getSlot, renderUI, screen } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'

/**
 * The body of a StackedLayout grows into the free height of the layout, and a
 * child that grows fills the body. A page then keeps a footer of its content
 * at the bottom of a short page.
 *
 * Rides the real browser because jsdom lays nothing out.
 */
describe('the body of a StackedLayout (real browser)', () => {
	it('lets a child that grows fill the free height of a short page', async () => {
		const { container } = renderUI(
			<StackedLayout className="min-h-[600px]" header={<div className="h-16">Header</div>}>
				<div data-testid="column" className="flex grow flex-col">
					<p>Short</p>
					<footer className="mt-auto h-10">Sources</footer>
				</div>
			</StackedLayout>,
		)

		await frames()

		const layout = getSlot(container, 'stacked-layout').getBoundingClientRect()

		const body = getSlot(container, 'body').getBoundingClientRect()

		const column = screen.getByTestId('column').getBoundingClientRect()

		expect(layout.height).toBeNear(600, HALF_PIXEL)

		expect(body.bottom).toBeNear(layout.bottom, HALF_PIXEL)

		expect(column.bottom).toBeNear(body.bottom, HALF_PIXEL)

		expect(screen.getByText('Sources').getBoundingClientRect().bottom).toBeNear(
			layout.bottom,
			HALF_PIXEL,
		)
	})
})
