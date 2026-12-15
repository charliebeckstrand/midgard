import { describe, expect, it } from 'vitest'
import { readScrollMargin } from '../../../utilities/scroll-margin'
import { present, renderUI, screen } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'

describe('readScrollMargin against a real scroller', () => {
	it('gives the padding, the content above, and the list border, at each scroll offset', () => {
		renderUI(
			<div>
				{/* The scroller starts below the top of the page. */}
				<div style={{ height: 50 }} />

				<div
					data-testid="scroller"
					style={{ height: 100, overflow: 'auto', border: '3px solid', padding: 8 }}
				>
					<div style={{ height: 20 }} />

					<div data-testid="list" style={{ height: 500, border: '2px solid' }} />
				</div>
			</div>,
		)

		const scroller = present(screen.getByTestId('scroller'), 'the scroller')

		const list = present(screen.getByTestId('list'), 'the list')

		expect(readScrollMargin(list, scroller)).toBeNear(8 + 20 + 2, HALF_PIXEL)

		scroller.scrollTop = 40

		expect(readScrollMargin(list, scroller)).toBeNear(8 + 20 + 2, HALF_PIXEL)
	})
})
